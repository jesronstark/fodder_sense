'use strict';

const { one, many, query } = require('../config/db');
const { generateCommandId } = require('../utils/crypto');
const { toHHMM, toMinuteKey } = require('../utils/date');
const {
  camelizeRow,
  normalizeDevice,
  serializeReading,
  serializePumpLog,
} = require('../utils/serialize');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const notificationService = require('./notificationService');
const waterService = require('./waterService');
const { getSettings } = require('./settingsService');

/**
 * Serverless-friendly automation core.
 *
 * There is no background timer in production: the same logic runs on every
 * controller heartbeat (GET /api/device/commands), on every ingested reading
 * and on demand through GET /api/cron. Schedule claims are atomic
 * (last_run_key is guarded in SQL) so overlapping invocations never double-run
 * a watering schedule.
 */

async function getPrimaryDevice() {
  const row = await one('SELECT * FROM devices ORDER BY created_at ASC LIMIT 1');
  return normalizeDevice(row);
}

async function getLatestReading(deviceId) {
  const row = await one(
    'SELECT * FROM sensor_readings WHERE device_id = $1 ORDER BY recorded_at DESC LIMIT 1',
    [deviceId]
  );
  return row ? serializeReading(row) : null;
}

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
      reasons.push(`High temperature (${latestReading.temperature}\u00b0C)`);
    } else if (latestReading.temperature < (t.minTemp ?? 18)) {
      if (level !== 'critical') level = 'warning';
      reasons.push(`Low temperature (${latestReading.temperature}\u00b0C)`);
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
      reason: `Skipped: humidity ${latestReading.humidity}% \u2265 ${t.highHumiditySkip ?? 85}% threshold`,
    };
  }

  if (latestReading.temperature >= (t.highTempBoostTemp ?? 29)) {
    const boosted = Math.min(maxRun, Math.round(baseDuration * (t.highTempBoostFactor ?? 1.5)));
    return {
      shouldRun: true,
      effectiveDuration: boosted,
      decision: 'boosted_high_temp',
      reason: `Boosted ${baseDuration}s \u2192 ${boosted}s because temperature is ${latestReading.temperature}\u00b0C (\u2265 ${t.highTempBoostTemp ?? 29}\u00b0C)`,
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
  const targetDevice = device || (await getPrimaryDevice());
  if (!targetDevice) {
    throw new ApiError(400, 'No controller device registered', 'NO_DEVICE');
  }

  const latestReading = await getLatestReading(targetDevice.deviceId);
  const waterLevel = latestReading?.waterLevel ?? 100;
  const t = settings.thresholds || {};

  if (!settings.systemEnabled) {
    throw new ApiError(
      400,
      'System is currently OFF. Turn the system ON before running the pump.',
      'SYSTEM_OFF'
    );
  }

  if (waterLevel < (t.minWaterLevel ?? 20)) {
    await notificationService.createNotification({
      type: 'low_water',
      severity: 'critical',
      title: 'Pump Blocked \u2014 Low Water Level',
      message: `Pump could not start because tank water is at ${waterLevel}% (minimum safe level is ${t.minWaterLevel ?? 20}%). Refill tank immediately.`,
      metadata: { waterLevel, minWaterLevel: t.minWaterLevel ?? 20 },
      cooldownKey: 'pump_blocked_low_water',
      cooldownMs: 30 * 1000,
    });
    throw new ApiError(
      400,
      `Safety lock: water level (${waterLevel}%) is below minimum (${t.minWaterLevel ?? 20}%).`,
      'LOW_WATER_LOCK'
    );
  }

  const safeDuration = Math.max(
    5,
    Math.min(t.maxPumpRunSeconds ?? 180, Math.round(durationSeconds))
  );
  const now = new Date();
  const maxStopAt = new Date(now.getTime() + safeDuration * 1000);

  const logRow = await one(
    `INSERT INTO pump_logs
       (device_id, action, mode, trigger_source, schedule_id, duration_seconds,
        estimated_water_liters, reason, triggered_by, triggered_by_name,
        water_level_at_event, temp_at_event, humidity_at_event, started_at)
     VALUES ($1, 'ON', $2, $3, $4, $5, 0, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      targetDevice.deviceId,
      mode,
      triggerSource,
      scheduleId,
      safeDuration,
      reason,
      user?.id || null,
      user?.name || (mode === 'auto' ? 'Auto Scheduler' : 'System'),
      latestReading?.waterLevel ?? null,
      latestReading?.temperature ?? null,
      latestReading?.humidity ?? null,
      now,
    ]
  );
  const log = serializePumpLog(logRow);

  const currentPumpState = {
    isOn: true,
    startedAt: now,
    maxStopAt,
    triggerSource,
    mode,
    reason,
    plannedDurationSeconds: safeDuration,
    logId: log.id,
  };

  const pendingCommand = {
    commandId: generateCommandId(),
    action: 'ON',
    durationSeconds: safeDuration,
    reason,
    issuedAt: now,
    issuedBy: user?.name || 'System',
  };

  const updatedRow = await one(
    `UPDATE devices
        SET current_pump_state = $2, pending_command = $3
      WHERE id = $1
      RETURNING *`,
    [targetDevice.id, currentPumpState, pendingCommand]
  );
  const updatedDevice = normalizeDevice(updatedRow);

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
 * Stops the pump, records actual runtime + estimated water, raises a notification.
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
  const targetDevice = device || (await getPrimaryDevice());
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
  const latestReading = await getLatestReading(targetDevice.deviceId);

  if (state.logId) {
    await query(
      `UPDATE pump_logs
          SET duration_seconds = $2, estimated_water_liters = $3, ended_at = $4
        WHERE id = $1`,
      [state.logId, actualSeconds, estimatedLiters, now]
    );
  }

  const offLogRow = await one(
    `INSERT INTO pump_logs
       (device_id, action, mode, trigger_source, duration_seconds, estimated_water_liters,
        reason, triggered_by, triggered_by_name, water_level_at_event, temp_at_event,
        humidity_at_event, started_at, ended_at)
     VALUES ($1, 'OFF', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING *`,
    [
      targetDevice.deviceId,
      mode,
      triggerSource,
      actualSeconds,
      estimatedLiters,
      reason,
      user?.id || null,
      user?.name || (mode === 'safety' ? 'Safety Watchdog' : 'System'),
      latestReading?.waterLevel ?? null,
      latestReading?.temperature ?? null,
      latestReading?.humidity ?? null,
      now,
      now,
    ]
  );
  const offLog = serializePumpLog(offLogRow);

  if (estimatedLiters > 0) {
    await waterService.recordPumpWater({
      liters: estimatedLiters,
      durationSeconds: actualSeconds,
      temperature: latestReading?.temperature ?? null,
      humidity: latestReading?.humidity ?? null,
      source: 'measured',
      date: now,
    });
  }

  const offPumpState = {
    isOn: false,
    startedAt: null,
    maxStopAt: null,
    triggerSource,
    mode,
    reason,
    plannedDurationSeconds: 0,
    logId: null,
  };
  const pendingCommand = {
    commandId: generateCommandId(),
    action: 'OFF',
    durationSeconds: 0,
    reason,
    issuedAt: now,
    issuedBy: user?.name || 'System',
  };

  const updatedRow = await one(
    `UPDATE devices
        SET current_pump_state = $2, pending_command = $3
      WHERE id = $1
      RETURNING *`,
    [targetDevice.id, offPumpState, pendingCommand]
  );
  const updatedDevice = normalizeDevice(updatedRow);

  await notificationService.createNotification({
    type: notifyType,
    severity,
    title:
      triggerSource === 'safety_low_water'
        ? 'Emergency Pump Cutoff \u2014 Low Water'
        : triggerSource === 'safety_max_runtime'
          ? 'Pump Auto-Stopped \u2014 Max Runtime Limit'
          : 'Water Pump Turned OFF',
    message: `${reason}${actualSeconds > 0 ? ` (ran ${actualSeconds}s, ~${estimatedLiters} L)` : ''}.`,
    metadata: { action: 'OFF', mode, actualSeconds, estimatedLiters, triggerSource },
  });

  return { device: updatedDevice, log: offLog };
}

/**
 * Single ingestion pipeline for the ESP32:
 * persists the reading, refreshes sensor health, raises alerts and applies
 * the immediate low-water safety cutoff.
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

  const readingRow = await one(
    `INSERT INTO sensor_readings
       (device_id, temperature, humidity, water_level, water_level_cm, flow_rate_lpm,
        pump_on, sensor_status, source, recorded_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      device.deviceId,
      Number(Number(payload.temperature).toFixed(1)),
      Number(Number(payload.humidity).toFixed(1)),
      Number(Number(payload.waterLevel).toFixed(1)),
      payload.waterLevelCm ?? null,
      Number(
        payload.flowRateLpm ||
          (device.currentPumpState?.isOn
            ? settings.waterConfig?.pumpFlowRateLitersPerMinute || 2.4
            : 0)
      ),
      payload.pumpOn ?? Boolean(device.currentPumpState?.isOn),
      sensorStatus,
      source,
      now,
    ]
  );
  const reading = serializeReading(readingRow);

  const sensors = {
    dht22: {
      status: sensorStatus.dht22,
      lastSeenAt: now,
      message: sensorStatus.dht22 === 'faulty' ? 'DHT22 returned invalid checksum/NaN' : 'Reading normally',
    },
    waterLevel: {
      status: sensorStatus.waterLevel,
      lastSeenAt: now,
      message: sensorStatus.waterLevel === 'faulty' ? 'Ultrasonic echo timeout' : 'Reading normally',
    },
    pumpRelay: {
      status: sensorStatus.pumpRelay,
      lastSeenAt: now,
      message: sensorStatus.pumpRelay === 'faulty' ? 'Relay feedback mismatch' : 'Standby ready',
    },
  };

  const updatedRow = await one(
    `UPDATE devices
        SET status = $2,
            last_seen_at = $3,
            last_source = $4,
            rssi = $5,
            ip_address = $6,
            firmware_version = $7,
            sensors = $8
      WHERE id = $1
      RETURNING *`,
    [
      device.id,
      anyFault ? 'faulty' : 'online',
      now,
      source,
      payload.rssi ?? device.rssi ?? -58,
      payload.ipAddress || device.ipAddress || '',
      payload.firmwareVersion || device.firmwareVersion || '1.0.0',
      sensors,
    ]
  );
  const updatedDevice = normalizeDevice(updatedRow);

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
      message: `Temperature reached ${reading.temperature}\u00b0C (max threshold ${t.maxTemp ?? 32}\u00b0C). Adaptive watering may extend misting.`,
      metadata: { temperature: reading.temperature },
      cooldownKey: 'high_temp',
      cooldownMs: 3 * 60 * 1000,
    });
  } else if (reading.temperature < (t.minTemp ?? 18)) {
    await notificationService.createNotification({
      type: 'low_temp',
      severity: 'warning',
      title: 'Low Temperature Alert',
      message: `Temperature dropped to ${reading.temperature}\u00b0C (min threshold ${t.minTemp ?? 18}\u00b0C).`,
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
      .filter(([, status]) => status === 'faulty')
      .map(([key]) => key)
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

  const freshRow = await one('SELECT * FROM devices WHERE id = $1', [device.id]);
  const freshDevice = normalizeDevice(freshRow) || updatedDevice;
  const overallStatus = computeOverallStatus({ settings, latestReading: reading, device: freshDevice });

  return { reading, device: freshDevice, overallStatus };
}

/**
 * Safety + schedule evaluation tick. Called from controller heartbeats
 * (GET /api/device/commands), new readings and GET /api/cron.
 */
async function runAutomationTick() {
  const actions = [];

  try {
    const settings = await getSettings();
    const device = await getPrimaryDevice();
    if (!device) return { actions };

    const latestReading = await getLatestReading(device.deviceId);
    const now = new Date();
    const t = settings.thresholds || {};

    // 1) Offline detection
    if (device.lastSeenAt) {
      const ageSec = (now.getTime() - new Date(device.lastSeenAt).getTime()) / 1000;
      if (ageSec > (t.sensorOfflineTimeoutSeconds ?? 120) && device.status !== 'offline') {
        const offlineSensors = {
          dht22: { ...device.sensors.dht22, status: 'offline' },
          waterLevel: { ...device.sensors.waterLevel, status: 'offline' },
          pumpRelay: { ...device.sensors.pumpRelay, status: 'offline' },
        };
        await query(
          "UPDATE devices SET status = 'offline', sensors = $2 WHERE id = $1 AND status <> 'offline'",
          [device.id, offlineSensors]
        );
        await notificationService.createNotification({
          type: 'sensor_failure',
          severity: 'critical',
          title: 'IoT Controller Offline',
          message: `No telemetry received from ${device.deviceId} for ${Math.round(ageSec)} seconds.`,
          cooldownKey: 'device_offline',
          cooldownMs: 5 * 60 * 1000,
        });
        actions.push('device_offline');
        return { actions };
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
        actions.push('pump_stopped_system_off');
        return { actions };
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
        actions.push('pump_stopped_low_water');
        return { actions };
      }

      if (elapsedSec >= (t.maxPumpRunSeconds ?? 180)) {
        await stopPump({
          device,
          mode: 'safety',
          triggerSource: 'safety_max_runtime',
          reason: `Safety max runtime limit reached (${t.maxPumpRunSeconds ?? 180}s)`,
          severity: 'warning',
        });
        actions.push('pump_stopped_max_runtime');
        return { actions };
      }

      if (now.getTime() >= maxStopMs) {
        await stopPump({
          device,
          mode: device.currentPumpState.mode || 'auto',
          triggerSource: device.currentPumpState.triggerSource || 'schedule',
          reason: 'Completed planned watering duration',
          severity: 'info',
        });
        actions.push('pump_stopped_planned');
        return { actions };
      }
    }

    // 3) Adaptive schedule execution (only in auto mode when the pump is idle)
    if (settings.systemEnabled && settings.pumpMode === 'auto' && !device.currentPumpState?.isOn) {
      const currentHHMM = toHHMM(now);
      const currentDay = now.getDay();
      const minuteKey = toMinuteKey(now);

      const schedules = (await many('SELECT * FROM schedules WHERE enabled = true ORDER BY time ASC')).map(
        camelizeRow
      );

      for (const schedule of schedules) {
        if (schedule.time !== currentHHMM) continue;
        if (!Array.isArray(schedule.daysOfWeek) || !schedule.daysOfWeek.includes(currentDay)) continue;
        if (schedule.lastRunKey === minuteKey) continue;

        const evaluation = evaluateAdaptiveRule({ schedule, settings, latestReading });

        // Atomically claim this minute so concurrent invocations cannot double-run it.
        const claim = await one(
          `UPDATE schedules
              SET last_run_at = $2, last_run_key = $3, last_outcome = $4
            WHERE id = $1 AND last_run_key IS DISTINCT FROM $3
            RETURNING id`,
          [schedule.id, now, minuteKey, evaluation.reason]
        );
        if (!claim) continue;

        if (!evaluation.shouldRun) {
          await query(
            `INSERT INTO pump_logs
               (device_id, action, mode, trigger_source, schedule_id, duration_seconds,
                estimated_water_liters, reason, triggered_by_name, water_level_at_event,
                temp_at_event, humidity_at_event, started_at, ended_at)
             VALUES ($1, 'SKIPPED', 'auto', $2, $3, 0, 0, $4, 'Adaptive Engine', $5, $6, $7, $8, $8)`,
            [
              device.deviceId,
              evaluation.decision === 'skipped_low_water' ? 'safety_low_water' : 'adaptive',
              schedule.id,
              evaluation.reason,
              latestReading?.waterLevel ?? null,
              latestReading?.temperature ?? null,
              latestReading?.humidity ?? null,
              now,
            ]
          );

          await notificationService.createNotification({
            type: evaluation.decision === 'skipped_low_water' ? 'low_water' : 'schedule',
            severity: evaluation.decision === 'skipped_low_water' ? 'critical' : 'info',
            title:
              evaluation.decision === 'skipped_low_water'
                ? `Schedule "${schedule.name}" Blocked`
                : `Schedule "${schedule.name}" Adaptively Skipped`,
            message: evaluation.reason,
          });
          actions.push(`schedule_skipped:${schedule.id}`);
          continue;
        }

        await startPump({
          device,
          durationSeconds: evaluation.effectiveDuration,
          mode: 'auto',
          triggerSource: evaluation.decision === 'boosted_high_temp' ? 'adaptive' : 'schedule',
          scheduleId: schedule.id,
          reason: evaluation.reason,
        });
        actions.push(`pump_started:${schedule.id}`);
        break;
      }
    }
  } catch (err) {
    logger.error('Automation tick error', { error: err.message });
  }

  return { actions };
}

module.exports = {
  computeOverallStatus,
  evaluateAdaptiveRule,
  startPump,
  stopPump,
  ingestReading,
  runAutomationTick,
  getPrimaryDevice,
  getLatestReading,
};
