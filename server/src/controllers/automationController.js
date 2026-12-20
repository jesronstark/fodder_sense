'use strict';

const { one, many } = require('../config/db');
const automationService = require('../services/automationService');
const notificationService = require('../services/notificationService');
const { getSettings, updateSettings } = require('../services/settingsService');
const { camelizeRow, normalizeDevice, serializePumpLog } = require('../utils/serialize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/** Finds the soonest upcoming run among enabled schedules (next 7 days). */
function findNextSchedule(schedules) {
  const enabled = schedules.filter((s) => s.enabled);
  if (!enabled.length) return null;

  const now = new Date();
  let best = null;
  let bestDiff = Infinity;

  for (const s of enabled) {
    const [hh, mm] = s.time.split(':').map(Number);
    for (let offset = 0; offset <= 7; offset++) {
      const candidate = new Date(now);
      candidate.setDate(now.getDate() + offset);
      candidate.setHours(hh, mm, 0, 0);
      if (candidate.getTime() <= now.getTime()) continue;
      if (!s.daysOfWeek.includes(candidate.getDay())) continue;
      const diff = candidate.getTime() - now.getTime();
      if (diff < bestDiff) {
        bestDiff = diff;
        best = {
          id: s.id,
          name: s.name,
          time: s.time,
          durationSeconds: s.durationSeconds,
          nextRunAt: candidate,
        };
      }
      break;
    }
  }
  return best;
}

const getStatus = asyncHandler(async (_req, res) => {
  const [settings, device] = await Promise.all([
    getSettings(),
    automationService.getPrimaryDevice(),
  ]);
  const [scheduleRows, latestReading] = await Promise.all([
    many('SELECT * FROM schedules ORDER BY time ASC, created_at ASC'),
    device ? automationService.getLatestReading(device.deviceId) : Promise.resolve(null),
  ]);
  const schedules = scheduleRows.map(camelizeRow);
  const t = settings.thresholds || {};

  const thresholdState = {
    waterSafe: latestReading ? latestReading.waterLevel >= t.minWaterLevel : true,
    waterWarning: latestReading
      ? latestReading.waterLevel >= t.minWaterLevel && latestReading.waterLevel < t.warningWaterLevel
      : false,
    highHumiditySkipActive: latestReading ? latestReading.humidity >= t.highHumiditySkip : false,
    highTempBoostActive: latestReading ? latestReading.temperature >= t.highTempBoostTemp : false,
    tempOutOfRange: latestReading
      ? latestReading.temperature > t.maxTemp || latestReading.temperature < t.minTemp
      : false,
  };

  res.json({
    success: true,
    data: {
      systemEnabled: settings.systemEnabled,
      pumpMode: settings.pumpMode,
      pumpState: device?.currentPumpState || { isOn: false },
      thresholds: t,
      thresholdState,
      latestReading,
      nextSchedule: findNextSchedule(schedules),
      deviceStatus: device?.status || 'offline',
    },
  });
});

const toggleSystem = asyncHandler(async (req, res) => {
  const { enabled } = req.body;
  const settings = await updateSettings({ systemEnabled: enabled }, req.user.id);

  if (!enabled) {
    const device = await automationService.getPrimaryDevice();
    if (device?.currentPumpState?.isOn) {
      await automationService.stopPump({
        device,
        mode: 'safety',
        triggerSource: 'system_off',
        reason: `System turned OFF by ${req.user.name}`,
        user: req.user,
      });
    }
  }

  await notificationService.createNotification({
    type: 'system',
    severity: enabled ? 'info' : 'warning',
    title: enabled ? 'System Turned ON' : 'System Turned OFF',
    message: `${req.user.name} switched the hydroponic system ${enabled ? 'ON' : 'OFF'}.`,
  });

  res.json({
    success: true,
    data: { settings },
    message: `System switched ${enabled ? 'ON' : 'OFF'}`,
  });
});

const setMode = asyncHandler(async (req, res) => {
  const { mode } = req.body;
  const settings = await updateSettings({ pumpMode: mode }, req.user.id);

  await notificationService.createNotification({
    type: 'system',
    severity: 'info',
    title: `Pump Mode: ${mode === 'auto' ? 'Automatic' : 'Manual'}`,
    message: `${req.user.name} switched pump control to ${mode.toUpperCase()} mode.`,
  });

  res.json({
    success: true,
    data: { settings },
    message: `Switched to ${mode === 'auto' ? 'Automatic' : 'Manual'} mode`,
  });
});

const controlPumpManual = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  if (settings.pumpMode === 'auto') {
    throw new ApiError(
      400,
      'Manual pump button is disabled in Automatic mode. Switch to Manual mode first.',
      'AUTO_MODE_ACTIVE'
    );
  }

  const { action, durationSeconds, reason } = req.body;
  if (action === 'ON') {
    const result = await automationService.startPump({
      durationSeconds,
      mode: 'manual',
      triggerSource: 'user',
      reason: reason || `Manual ON by ${req.user.name}`,
      user: req.user,
    });
    return res.json({
      success: true,
      data: { pumpState: result.device.currentPumpState, log: result.log },
      message: `Pump turned ON (${result.log.durationSeconds}s safety limit)`,
    });
  }

  const result = await automationService.stopPump({
    mode: 'manual',
    triggerSource: 'user',
    reason: reason || `Manual OFF by ${req.user.name}`,
    user: req.user,
  });

  return res.json({
    success: true,
    data: { pumpState: result?.device.currentPumpState, log: result?.log },
    message: 'Pump turned OFF',
  });
});

const getLogs = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

  const conditions = [];
  const params = [];
  if (req.query.action) {
    params.push(String(req.query.action));
    conditions.push(`action = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [totalRow, rows] = await Promise.all([
    one(`SELECT count(*)::int AS total FROM pump_logs ${where}`, params),
    many(
      `SELECT * FROM pump_logs ${where} ORDER BY started_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit]
    ),
  ]);
  const total = totalRow?.total || 0;

  res.json({
    success: true,
    data: {
      data: rows.map(serializePumpLog),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

module.exports = { getStatus, toggleSystem, setMode, controlPumpManual, getLogs };
