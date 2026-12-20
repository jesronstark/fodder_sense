'use strict';

const { SensorReading, Device, Tray, Notification } = require('../models');
const { computeGrowthInfo } = require('../utils/date');
const automationService = require('../services/automationService');
const simulatorService = require('../services/simulatorService');
const { getSettings } = require('../services/settingsService');
const notificationService = require('../services/notificationService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const RANGE_MS = {
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
};

/** Dashboard bootstrap payload — one request hydrates the whole shell. */
const getLatest = asyncHandler(async (_req, res) => {
  const [settings, device, trays, unreadCounts] = await Promise.all([
    getSettings(),
    Device.primary(),
    Tray.find().sort({ trayNumber: 1 }),
    notificationService.getCounts(),
  ]);

  const latest = device
    ? await SensorReading.findOne({ deviceId: device.deviceId }).sort({ recordedAt: -1 })
    : null;

  const overallStatus = automationService.computeOverallStatus({
    settings,
    latestReading: latest,
    device,
  });

  const enrichedTrays = trays.map((tray) => {
    const json = tray.toJSON();
    return {
      ...json,
      growth:
        tray.status === 'active'
          ? computeGrowthInfo(tray.sowingDate, tray.cycleDays)
          : computeGrowthInfo(null, tray.cycleDays),
    };
  });

  res.json({
    success: true,
    data: {
      latest,
      device,
      settings,
      overallStatus,
      trays: enrichedTrays,
      unreadNotifications: unreadCounts.unread,
      criticalNotifications: unreadCounts.critical,
      simulatorState: settings.demoMode ? simulatorService.getSimState() : null,
    },
  });
});

const getHistory = asyncHandler(async (req, res) => {
  const rangeKey = RANGE_MS[req.query.range] ? req.query.range : '24h';
  const since = new Date(Date.now() - RANGE_MS[rangeKey]);
  const limit = Math.min(600, Number(req.query.limit) || (rangeKey === '7d' ? 280 : 200));

  const query = { recordedAt: { $gte: since } };
  if (req.query.deviceId) query.deviceId = req.query.deviceId;

  const readings = await SensorReading.find(query).sort({ recordedAt: 1 }).limit(limit);

  let stats = {
    avgTemp: null,
    minTemp: null,
    maxTemp: null,
    avgHumidity: null,
    minWaterLevel: null,
    maxWaterLevel: null,
    count: readings.length,
  };

  if (readings.length > 0) {
    const temps = readings.map((r) => r.temperature);
    const hums = readings.map((r) => r.humidity);
    const waters = readings.map((r) => r.waterLevel);
    const avg = (arr) => Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1));
    stats = {
      avgTemp: avg(temps),
      minTemp: Math.min(...temps),
      maxTemp: Math.max(...temps),
      avgHumidity: avg(hums),
      minWaterLevel: Math.min(...waters),
      maxWaterLevel: Math.max(...waters),
      count: readings.length,
    };
  }

  res.json({ success: true, data: { range: rangeKey, readings, stats } });
});

const triggerDemoAction = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  if (!settings.demoMode) {
    throw ApiError.badRequest('Enable Demo Mode in Settings to run simulated sensor scenarios.');
  }
  const simState = await simulatorService.applyDemoAction(req.body.action);
  res.json({
    success: true,
    data: { simState },
    message: `Demo scenario "${req.body.action}" applied`,
  });
});

module.exports = { getLatest, getHistory, triggerDemoAction };
