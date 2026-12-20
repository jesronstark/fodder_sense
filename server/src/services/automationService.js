'use strict';

const { Device, SensorReading, Schedule, PumpLog } = require('../models');
const { generateCommandId } = require('../utils/crypto');
const { toHHMM, toMinuteKey } = require('../utils/date');
const socketService = require('./socketService');
const notificationService = require('./notificationService');
const waterService = require('./waterService');
const { getSettings } = require('./settingsService');
const logger = require('../utils/logger');

let tickTimer = null;
let tickInProgress = false;

/**
 * Overall farm health: healthy | warning | critical, with human-readable reasons.
 */
function computeOverallStatus({ settings, latestReading, device }) {
  if (!settings.systemEnabled) {
    return { level: 'warning', label: 'Paused', reasons: ['System is switched OFF'] };
  }
  const reasons = [];
  let level = 'healthy';

  if (!device || device.status === 'offline') {
    level = 'critical';
    reasons.push('Controller device is offline');
  } else if (device.status === 'faulty') {
    level = 'critical';
    reasons.push('One or more sensors reported a fault');
  }

  if (latestReading) {
    const t = settings.thresholds || {};
    if (latestReading.waterLevel < (t.minWaterLevel ?? 20)) {
      level = 'critical';
      reasons.push(`Critical low water (${latestReading.waterLevel}%)`);
    } else if (latestReading.waterLevel < (t.warningWaterLevel ?? 35)) {
      if (level !== 'critical') level = 'warning';
      reasons.push(`Low water warning (${latestReading.waterLevel}%)`);
    }

    if (latestReading.temperature > (t.maxTemp ?? 32)) {
      if (level !== 'critical') level = 'warning';
      reasons.push(`High temperature (${latestReading.temperature}°C)`);
    } else if (latestReading.temperature < (t.minTemp ?? 18)) {
      if (level !== 'critical') level = 'warning';
      reasons.push(`Low temperature (${latestReading.temperature}°C)`);
    }

    if (
      latestReading.sensorStatus?.dht22 === 'faulty' ||
      latestReading.sensorStatus?.waterLevel === 'faulty'
    ) {
      level = 'critical';
      reasons.push('Sensor reading fault detected');
    }
  } else {
    if (level === 'healthy') level = 'warning';
    reasons.push('Waiting for first sensor reading');
  }

  const label =
    level === 'healthy' ? 'Healthy' : level === 'warning' ? 'Needs Attention' : 'Critical';

  return { level, label, reasons };
}

/**
 * Adaptive watering decision:
 *  - never run below the water safety minimum
 *  - skip when humidity is already high
 *  - extend runtime when it is hot
 *  - always respect the hard max runtime
 */
function evaluateAdaptiveRule({ schedule, settings, latestReading }) {
  const baseDuration = schedule.durationSeconds;
  const t = settings.thresholds || {};
  const maxRun = t.maxPumpRunSeconds ?? 180;

  if (!latestReading) {
    return {
      shouldRun: true,
      effectiveDuration: Math.min(baseDuration, maxRun),
      decision: 'normal',
      reason: `Schedule "${schedule.name}" ran for ${Math.min(baseDuration, maxRun)}s`,
    };
  }

  if (latestReading.waterLevel < (t.minWaterLevel ?? 20)) {
    return {
      shouldRun: false,
      effectiveDuration: 0,
      decision: 'skipped_low_water',
      reason: `Blocked: water level ${latestReading.waterLevel}% is below safety minimum (${t.minWaterLevel ?? 20}%)`,
    };
  }

  if (!schedule.adaptiveEnabled) {
    return {
      shouldRun: true,
      effectiveDuration: Math.min(baseDuration, maxRun),
      decision: 'normal',
      reason: `Fixed schedule "${schedule.name}" (${Math.min(baseDuration, maxRun)}s)`,
    };
  }

  if (latestReading.humidity >= (t.highHumiditySkip ?? 85)) {
    return {
      shouldRun: false,
      effectiveDuration: 0,
      decision: 'skipped_high_humidity',
      reason: `Skipped: humidity ${latestReading.humidity}% ≥ ${t.highHumiditySkip ?? 85}% threshold`,
    };
  }

  if (latestReading.temperature >= (t.highTempBoostTemp ?? 29)) {
    const boosted = Math.min(maxRun, Math.round(baseDuration * (t.highTempBoostFactor ?? 1.5)));
    return {
      shouldRun: true,
      effectiveDuration: boosted,
      decision: 'boosted_high_temp',
      reason: `Boosted ${baseDuration}s → ${boosted}s because temperature is ${latestReading.temperature}°C (≥ ${t.highTempBoostTemp ?? 29}°C)`,
    };
  }

  return {
    shouldRun: true,
    effectiveDuration: Math.min(baseDuration, maxRun),
    decision: 'normal',
    reason: `Schedule "${schedule.name}" ran adaptively for ${Math.min(baseDuration, maxRun)}s`,
  };
}

/**
 * Starts the pump after safety checks and queues an ON command for the ESP32.
 */
async function startPump({
  device = null,
  durationSeconds = 60,
  mode = 'manual',
  triggerSource = 'user',
  scheduleId = null,
  reason = 'Pump turned ON',
  user = null,
}) {
  const settings = await getSettings();
  const targetDevice = device || (await Device.primary());
  if (!targetDevice) throw new Error('No controller device registered');

  const latestReading = await SensorReading.findOne({ deviceId: targetDevice.deviceId })
    .sort({ recordedAt: -1 })
    .lean();
  const waterLevel = latestReading?.waterLevel ?? 100;
  const t = settings.thresholds || {};

  if (!settings.systemEnabled) {
    const err = new Error('System is currently OFF. Turn the system ON before running the pump.');
    err.statusCode = 400;
    err.code = 'SYSTEM_OFF';
    throw err;
  }

  if (waterLevel < (t.minWaterLevel ?? 20)) {
    await notificationService.createNotification({
      type: 'low_water',
      severity: 'critical',
      title: 'Pump Blocked — Low Water Level',
      message: `Pump could not start because tank water is at ${waterLevel}% (minimum safe level is ${t.minWaterLevel ?? 20}%). Refill tank immediately.`,
      metadata: { waterLevel, minWaterLevel: t.minWaterLevel ?? 20 },
      cooldownKey: 'pump_blocked_low_water',
      cooldownMs: 30 * 1000,
    });
    const err = new Error(
      `Safety lock: water level (${waterLevel}%) is below minimum (${t.minWaterLevel ?? 20}%).`
    );
    err.statusCode = 400;
    err.code = 'LOW_WATER_LOCK';
    throw err;
  }

  const safeDuration = Math.max(5, Math.min(t.maxPumpRunSeconds ?? 180, Math.round(durationSeconds)));
  const now = new Date();
  const maxStopAt = new Date(now.getTime() + safeDuration * 1000);

  const log = await PumpLog.create({
    deviceId: targetDevice.deviceId,
    action: 'ON',
    mode,
    triggerSource,
    scheduleId,
    durationSeconds: safeDuration,
    estimatedWaterLiters: 0,
    reason,
    triggeredBy: user?.id || null,
    triggeredByName: user?.name || (mode === 'auto' ? 'Auto Scheduler' : 'System'),
    waterLevelAtEvent: latestReading?.waterLevel ?? null,
    tempAtEvent: latestReading?.temperature ?? null,
    humidityAtEvent: latestReading?.humidity ?? null,
    startedAt: now,
  });

  const currentPumpState = {
    isOn: true,
    startedAt: now,
    maxStopAt,
    triggerSource,
    mode,
    reason,
    plannedDurationSeconds: safeDuration,
    logId: log._id,
  };

  const pendingCommand = {
    commandId: generateCommandId(),
    action: 'ON',
    durationSeconds: safeDuration,
    reason,
    issuedAt: now,
    issuedBy: user?.name || 'System',
  };

  const updatedDevice = await Device.findByIdAndUpdate(
    targetDevice._id,
    { $set: { currentPumpState, pendingCommand } },
    { new: true }
  );

  socketService.emit('pump:status', {
    deviceId: updatedDevice.deviceId,
    pumpState: updatedDevice.currentPumpState,
    log,
  });

  await notificationService.createNotification({
    type: 'pump_status',
    severity: 'info',
    title: 'Water Pump Turned ON',
    message: `${reason} (max run: ${safeDuration}s).`,
    metadata: { action: 'ON', mode, durationSeconds: safeDuration, triggerSource },
  });

  return { device: updatedDevice, log };
}

/**
 * Stops the pump, records actual runtime + estimated water, notifies clients.
 */
async function stopPump({
  device = null,
  mode = 'manual',
  triggerSource = 'user',
  reason = 'Pump turned OFF',
  user = null,
  severity = 'info',
  notifyType = 'pump_status',
}) {
  const settings = await getSettings();
  const targetDevice = device || (await Device.primary());
  if (!targetDevice) return null;

  const state = targetDevice.currentPumpState || {};
  const now = new Date();
  let actualSeconds = 0;
  if (state.isOn && state.startedAt) {
    actualSeconds = Math.max(
      1,
      Math.round((now.getTime() - new Date(state.startedAt).getTime()) / 1000)
    );
  }

  const flowRateLpm = settings.waterConfig?.pumpFlowRateLitersPerMinute || 2.4;
  const estimatedLiters = Number(((actualSeconds / 60) * flowRateLpm).toFixed(2));
  const latestReading = await SensorReading.findOne({ deviceId: targetDevice.deviceId })
    .sort({ recordedAt: -1 })
    .lean();

  if (state.logId) {
    await PumpLog.findByIdAndUpdate(state.logId, {
      $set: { durationSeconds: actualSeconds, estimatedWaterLiters: estimatedLiters, endedAt: now },
    });
  }

  const offLog = await PumpLog.create({
    deviceId: targetDevice.deviceId,
    action: 'OFF',
    mode,
    triggerSource,
    durationSeconds: actualSeconds,
    estimatedWaterLiters: estimatedLiters,
    reason,
    triggeredBy: user?.id || null,
    triggeredByName: user?.name || (mode === 'safety' ? 'Safety Watchdog' : 'System'),
    waterLevelAtEvent: latestReading?.waterLevel ?? null,
    tempAtEvent: latestReading?.temperature ?? null,
    humidityAtEvent: latestReading?.humidity ?? null,
    startedAt: now,
    endedAt: now,
  });

  if (estimatedLiters > 0) {
    await waterService.recordPumpWater({
      liters: estimatedLiters,
      durationSeconds: actualSeconds,
      temperature: latestReading?.temperature ?? null,
      humidity: latestReading?.humidity ?? null,
      source: settings.demoMode ? 'simulated' : 'measured',
      date: now,
    });
  }

  const updatedDevice = await Device.findByIdAndUpdate(
    targetDevice._id,
    {
      $set: {
        currentPumpState: {
          isOn: false,
          startedAt: null,
          maxStopAt: null,
          triggerSource,
          mode,
          reason,
          plannedDurationSeconds: 0,
          logId: null,
        },
        pendingCommand: {
          commandId: generateCommandId(),
          action: 'OFF',
          durationSeconds: 0,
          reason,
          issuedAt: now,
          issuedBy: user?.name || 'System',
        },
      },
    },
    { new: true }
  );

  socketService.emit('pump:status', {
    deviceId: updatedDevice.deviceId,
    pumpState: updatedDevice.currentPumpState,
    log: offLog,
  });

  await notificationService.createNotification({
    type: notifyType,
    severity,
    title:
      triggerSource === 'safety_low_water'
        ? 'Emergency Pump Cutoff — Low Water'
        : triggerSource === 'safety_max_runtime'
        ? 'Pump Auto-Stopped — Max Runtime Limit'
        : 'Water Pump Turned OFF',
    message: `${reason}${actualSeconds > 0 ? ` (ran ${actualSeconds}s, ~${estimatedLiters} L)` : ''}.`,
    metadata: { action: 'OFF', mode, actualSeconds, estimatedLiters, triggerSource },
  });

  return { device: updatedDevice, log: offLog };
}

/**
 * Single ingestion pipeline shared by the real ESP32 and the demo simulator.
 * Persists the reading, refreshes sensor health, raises alerts and broadcasts live.
 */
async function ingestReading({ device, payload, source = 'hardware' }) {
  const settings = await getSettings();
  const now = new Date();
  const t = settings.thresholds || {};

  const sensorStatus = {
    dht22: payload.sensorStatus?.dht22 || 'online',
    waterLevel: payload.sensorStatus?.waterLevel || 'online',
    pumpRelay: payload.sensorStatus?.pumpRelay || 'online',
  };
  const anyFault = Object.values(sensorStatus).includes('faulty');

  const reading = await SensorReading.create({
    deviceId: device.deviceId,
    temperature: Number(Number(payload.temperature).toFixed(1)),
    humidity: Number(Number(payload.humidity).toFixed(1)),
    waterLevel: Number(Number(payload.waterLevel).toFixed(1)),
    waterLevelCm: payload.waterLevelCm ?? null,
    flowRateLpm: Number(
      payload.flowRateLpm ||
        (device.currentPumpState?.isOn
          ? settings.waterConfig?.pumpFlowRateLitersPerMinute || 2.4
          : 0)
    ),
    pumpOn: payload.pumpOn ?? Boolean(device.currentPumpState?.isOn),
    sensorStatus,
    source,
    recordedAt: now,
  });

  const updatedDevice = await Device.findByIdAndUpdate(
    device._id,
    {
      $set: {
        status: anyFault ? 'faulty' : 'online',
        lastSeenAt: now,
        lastSource: source,
        rssi: payload.rssi ?? device.rssi ?? -58,
        ipAddress: payload.ipAddress || device.ipAddress || '',
        firmwareVersion: payload.firmwareVersion || device.firmwareVersion || '1.0.0',
        sensors: {
          dht22: {
            status: sensorStatus.dht22,
            lastSeenAt: now,
            message:
              sensorStatus.dht22 === 'faulty' ? 'DHT22 returned invalid checksum/NaN' : 'Reading normally',
          },
          waterLevel: {
            status: sensorStatus.waterLevel,
            lastSeenAt: now,
            message:
              sensorStatus.waterLevel === 'faulty'
                ? 'Ultrasonic echo timeout'
                : 'Reading normally',
          },
          pumpRelay: {
            status: sensorStatus.pumpRelay,
            lastSeenAt: now,
            message:
              sensorStatus.pumpRelay === 'faulty' ? 'Relay feedback mismatch' : 'Standby ready',
          },
        },
      },
    },
    { new: true }
  );

  // ---- Threshold alerts (with cooldowns to avoid spam) ----
  if (reading.waterLevel < (t.minWaterLevel ?? 20)) {
    await notificationService.createNotification({
      type: 'low_water',
      severity: 'critical',
      title: 'Critical Low Water Level',
      message: `Water tank is at ${reading.waterLevel}%, below safe minimum (${t.minWaterLevel ?? 20}%). Pump locked until refilled.`,
      metadata: { waterLevel: reading.waterLevel },
      cooldownKey: 'low_water_critical',
      cooldownMs: 2 * 60 * 1000,
    });
  } else if (reading.waterLevel < (t.warningWaterLevel ?? 35)) {
    await notificationService.createNotification({
      type: 'low_water',
      severity: 'warning',
      title: 'Water Tank Getting Low',
      message: `Tank level dropped to ${reading.waterLevel}%. Consider refilling soon.`,
      metadata: { waterLevel: reading.waterLevel },
      cooldownKey: 'low_water_warning',
      cooldownMs: 5 * 60 * 1000,
    });
  } else {
    notificationService.resetCooldown('low_water_critical');
    notificationService.resetCooldown('low_water_warning');
  }

  if (reading.temperature > (t.maxTemp ?? 32)) {
    await notificationService.createNotification({
      type: 'high_temp',
      severity: 'warning',
      title: 'High Temperature Alert',
      message: `Temperature reached ${reading.temperature}°C (max threshold ${t.maxTemp ?? 32}°C). Adaptive watering may extend misting.`,
      metadata: { temperature: reading.temperature },
      cooldownKey: 'high_temp',
      cooldownMs: 3 * 60 * 1000,
    });
  } else if (reading.temperature < (t.minTemp ?? 18)) {
    await notificationService.createNotification({
      type: 'low_temp',
      severity: 'warning',
      title: 'Low Temperature Alert',
      message: `Temperature dropped to ${reading.temperature}°C (min threshold ${t.minTemp ?? 18}°C).`,
      metadata: { temperature: reading.temperature },
      cooldownKey: 'low_temp',
      cooldownMs: 3 * 60 * 1000,
    });
  } else {
    notificationService.resetCooldown('high_temp');
    notificationService.resetCooldown('low_temp');
  }

  if (anyFault) {
    const faultyNames = Object.entries(sensorStatus)
      .filter(([, s]) => s === 'faulty')
      .map(([k]) => k)
      .join(', ');
    await notificationService.createNotification({
      type: 'sensor_failure',
      severity: 'critical',
      title: 'Sensor Fault Detected',
      message: `Device ${device.deviceId} reported faulty status on: ${faultyNames}.`,
      metadata: { sensorStatus },
      cooldownKey: `sensor_fault_${faultyNames}`,
      cooldownMs: 2 * 60 * 1000,
    });
  }

  // Immediate safety cutoff if the tank drops below minimum while pumping.
  if (updatedDevice.currentPumpState?.isOn && reading.waterLevel < (t.minWaterLevel ?? 20)) {
    await stopPump({
      device: updatedDevice,
      mode: 'safety',
      triggerSource: 'safety_low_water',
      reason: `Water level dropped to ${reading.waterLevel}% (below ${t.minWaterLevel ?? 20}% minimum)`,
      severity: 'critical',
      notifyType: 'low_water',
    });
  }

  const freshDevice = await Device.findOne({ deviceId: device.deviceId });
  const overallStatus = computeOverallStatus({ settings, latestReading: reading, device: freshDevice });

  socketService.emit('sensor:reading', { reading, device: freshDevice, overallStatus });

  return { reading, device: freshDevice, overallStatus };
}

/**
 * Watchdog loop (every 5s): offline detection, safety cutoffs and schedules.
 */
async function runAutomationTick() {
  if (tickInProgress) return;
  tickInProgress = true;

  try {
    const settings = await getSettings();
    const device = await Device.primary();
    if (!device) return;

    const latestReading = await SensorReading.findOne({ deviceId: device.deviceId })
      .sort({ recordedAt: -1 })
      .lean();
    const now = new Date();
    const t = settings.thresholds || {};

    // 1) Offline detection (demo mode provides its own heartbeat)
    if (device.lastSeenAt && !settings.demoMode) {
      const ageSec = (now.getTime() - new Date(device.lastSeenAt).getTime()) / 1000;
      if (ageSec > (t.sensorOfflineTimeoutSeconds ?? 120) && device.status !== 'offline') {
        await Device.findByIdAndUpdate(device._id, {
          $set: {
            status: 'offline',
            'sensors.dht22.status': 'offline',
            'sensors.waterLevel.status': 'offline',
            'sensors.pumpRelay.status': 'offline',
          },
        });
        await notificationService.createNotification({
          type: 'sensor_failure',
          severity: 'critical',
          title: 'IoT Controller Offline',
          message: `No telemetry received from ${device.deviceId} for ${Math.round(ageSec)} seconds.`,
          cooldownKey: 'device_offline',
          cooldownMs: 5 * 60 * 1000,
        });
        socketService.emit('device:status', await Device.primary());
      }
    }

    // 2) Safety checks on a running pump
    if (device.currentPumpState?.isOn) {
      const startedAtMs = new Date(device.currentPumpState.startedAt || now).getTime();
      const elapsedSec = (now.getTime() - startedAtMs) / 1000;
      const maxStopMs = device.currentPumpState.maxStopAt
        ? new Date(device.currentPumpState.maxStopAt).getTime()
        : startedAtMs + (t.maxPumpRunSeconds ?? 180) * 1000;

      if (!settings.systemEnabled) {
        await stopPump({
          device,
          mode: 'safety',
          triggerSource: 'system_off',
          reason: 'System was turned OFF',
          severity: 'info',
        });
        return;
      }

      if (latestReading && latestReading.waterLevel < (t.minWaterLevel ?? 20)) {
        await stopPump({
          device,
          mode: 'safety',
          triggerSource: 'safety_low_water',
          reason: `Safety cutoff: water level ${latestReading.waterLevel}% < ${t.minWaterLevel ?? 20}%`,
          severity: 'critical',
          notifyType: 'low_water',
        });
        return;
      }

      if (elapsedSec >= (t.maxPumpRunSeconds ?? 180)) {
        await stopPump({
          device,
          mode: 'safety',
          triggerSource: 'safety_max_runtime',
          reason: `Safety max runtime limit reached (${t.maxPumpRunSeconds ?? 180}s)`,
          severity: 'warning',
        });
        return;
      }

      if (now.getTime() >= maxStopMs) {
        await stopPump({
          device,
          mode: device.currentPumpState.mode || 'auto',
          triggerSource: device.currentPumpState.triggerSource || 'schedule',
          reason: 'Completed planned watering duration',
          severity: 'info',
        });
        return;
      }
    }

    // 3) Adaptive schedule execution
    if (settings.systemEnabled && settings.pumpMode === 'auto' && !device.currentPumpState?.isOn) {
      const currentHHMM = toHHMM(now);
      const currentDay = now.getDay();
      const minuteKey = toMinuteKey(now);

      const schedules = await Schedule.find({ enabled: true });
      for (const sch of schedules) {
        if (sch.time !== currentHHMM) continue;
        if (!sch.daysOfWeek.includes(currentDay)) continue;
        if (sch.lastRunKey === minuteKey) continue;

        const evaluation = evaluateAdaptiveRule({ schedule: sch, settings, latestReading });

        await Schedule.findByIdAndUpdate(sch._id, {
          $set: {
            lastRunAt: now,
            lastRunKey: minuteKey,
            lastOutcome: evaluation.reason,
          },
        });

        if (!evaluation.shouldRun) {
          await PumpLog.create({
            deviceId: device.deviceId,
            action: 'SKIPPED',
            mode: 'auto',
            triggerSource:
              evaluation.decision === 'skipped_low_water' ? 'safety_low_water' : 'adaptive',
            scheduleId: sch._id,
            durationSeconds: 0,
            estimatedWaterLiters: 0,
            reason: evaluation.reason,
            triggeredByName: 'Adaptive Engine',
            waterLevelAtEvent: latestReading?.waterLevel ?? null,
            tempAtEvent: latestReading?.temperature ?? null,
            humidityAtEvent: latestReading?.humidity ?? null,
            startedAt: now,
            endedAt: now,
          });

          await notificationService.createNotification({
            type: evaluation.decision === 'skipped_low_water' ? 'low_water' : 'schedule',
            severity: evaluation.decision === 'skipped_low_water' ? 'critical' : 'info',
            title:
              evaluation.decision === 'skipped_low_water'
                ? `Schedule "${sch.name}" Blocked`
                : `Schedule "${sch.name}" Adaptively Skipped`,
            message: evaluation.reason,
          });
          continue;
        }

        await startPump({
          device,
          durationSeconds: evaluation.effectiveDuration,
          mode: 'auto',
          triggerSource: evaluation.decision === 'boosted_high_temp' ? 'adaptive' : 'schedule',
          scheduleId: sch._id,
          reason: evaluation.reason,
        });
        break;
      }
    }
  } catch (err) {
    logger.error('Automation tick error', { error: err.message });
  } finally {
    tickInProgress = false;
  }
}

function startAutomationLoop() {
  if (tickTimer) return;
  tickTimer = setInterval(runAutomationTick, 5000);
  logger.info('Automation & safety watchdog started (5s interval)');
}

function stopAutomationLoop() {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

module.exports = {
  computeOverallStatus,
  evaluateAdaptiveRule,
  startPump,
  stopPump,
  ingestReading,
  runAutomationTick,
  startAutomationLoop,
  stopAutomationLoop,
};
