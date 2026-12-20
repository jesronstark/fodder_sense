'use strict';

const { many } = require('../config/db');
const automationService = require('../services/automationService');
const { getSettings } = require('../services/settingsService');
const notificationService = require('../services/notificationService');
const { buildTraySlots, serializeReading } = require('../utils/serialize');
const asyncHandler = require('../utils/asyncHandler');

const RANGE_MS = {
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
};

/** Dashboard bootstrap payload — one request hydrates the whole shell. */
const getLatest = asyncHandler(async (_req, res) => {
  const [settings, device, trayRows, unreadCounts] = await Promise.all([
    getSettings(),
    automationService.getPrimaryDevice(),
    many('SELECT * FROM trays ORDER BY tray_number ASC'),
    notificationService.getCounts(),
  ]);

  const [latest, cycles] = await Promise.all([
    device ? automationService.getLatestReading(device.deviceId) : Promise.resolve(null),
    trayRows.length
      ? many(
          'SELECT * FROM growth_cycles WHERE id = ANY($1::uuid[])',
          [trayRows.map((row) => row.current_cycle_id).filter(Boolean)]
        )
      : Promise.resolve([]),
  ]);

  const overallStatus = automationService.computeOverallStatus({
    settings,
    latestReading: latest,
    device,
  });

  const trays = buildTraySlots(
    trayRows,
    cycles,
    settings.waterConfig?.defaultCycleDays || 8
  );

  res.json({
    success: true,
    data: {
      latest,
      device,
      settings,
      overallStatus,
      trays,
      unreadNotifications: unreadCounts.unread,
      criticalNotifications: unreadCounts.critical,
    },
  });
});

const getHistory = asyncHandler(async (req, res) => {
  const rangeKey = RANGE_MS[req.query.range] ? req.query.range : '24h';
  const since = new Date(Date.now() - RANGE_MS[rangeKey]);
  const limit = Math.min(
    600,
    Number(req.query.limit) || (rangeKey === '7d' ? 280 : 200)
  );

  const conditions = ['recorded_at >= $1'];
  const params = [since];
  if (req.query.deviceId) {
    params.push(req.query.deviceId);
    conditions.push(`device_id = $${params.length}`);
  }
  params.push(limit);

  const rows = await many(
    `SELECT * FROM sensor_readings
      WHERE ${conditions.join(' AND ')}
      ORDER BY recorded_at ASC
      LIMIT $${params.length}`,
    params
  );
  const readings = rows.map(serializeReading);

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

module.exports = { getLatest, getHistory };
