'use strict';

const { one, many } = require('../config/db');
const automationService = require('../services/automationService');
const { getSettings } = require('../services/settingsService');
const { generateDeviceApiKey, hashApiKey } = require('../utils/crypto');
const { normalizeDevice } = require('../utils/serialize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const logger = require('../utils/logger');

/**
 * POST /api/device/readings  (x-api-key)
 * The ESP32 pushes temperature, humidity and water level here.
 */
const submitReading = asyncHandler(async (req, res) => {
  const payload = { ...req.body, ipAddress: req.body.ipAddress || req.ip };
  const result = await automationService.ingestReading({
    device: req.device,
    payload,
    source: 'hardware',
  });

  const settings = await getSettings();
  const pending = result.device.pendingCommand;

  res.status(201).json({
    success: true,
    data: {
      readingId: result.reading.id,
      recordedAt: result.reading.recordedAt,
      overallStatus: result.overallStatus.level,
      systemEnabled: settings.systemEnabled,
      command: pending?.action ? pending : null,
    },
  });
});

/**
 * GET /api/device/commands  (x-api-key)
 * The ESP32 polls this endpoint for pump commands and safety limits. Each poll
 * doubles as the automation heartbeat: offline detection, pump safety cutoffs
 * and due watering schedules are evaluated before the command is returned.
 */
const pollCommands = asyncHandler(async (req, res) => {
  try {
    await automationService.runAutomationTick();
  } catch (err) {
    logger.warn('Automation tick during command poll failed', { error: err.message });
  }

  const updated = await one(
    `UPDATE devices
        SET last_seen_at = $2,
            status = CASE WHEN status = 'offline' THEN 'online' ELSE status END
      WHERE id = $1
      RETURNING *`,
    [req.device.id, new Date()]
  );
  const device = normalizeDevice(updated) || req.device;
  const settings = await getSettings();

  const cmd = device.pendingCommand?.action ? device.pendingCommand : null;

  res.json({
    success: true,
    data: {
      deviceId: device.deviceId,
      systemEnabled: settings.systemEnabled,
      pumpMode: settings.pumpMode,
      command: cmd,
      safety: {
        minWaterLevel: settings.thresholds.minWaterLevel,
        maxPumpRunSeconds: settings.thresholds.maxPumpRunSeconds,
      },
      serverTime: new Date().toISOString(),
    },
  });
});

/**
 * POST /api/device/commands/:commandId/ack  (x-api-key)
 */
const acknowledgeCommand = asyncHandler(async (req, res) => {
  const { commandId } = req.params;
  const current = req.device;
  const matches = current.pendingCommand?.commandId === commandId;
  const rssi =
    req.body.rssi !== undefined && req.body.rssi !== null ? Number(req.body.rssi) : null;

  await one(
    `UPDATE devices
        SET last_command_ack_at = now(),
            rssi = COALESCE($2, rssi),
            pending_command = $3
      WHERE id = $1
      RETURNING id`,
    [current.id, Number.isFinite(rssi) ? rssi : null, matches ? null : current.pendingCommand]
  );

  res.json({ success: true, message: `Command ${commandId} acknowledged` });
});

/** GET /api/device/status — authenticated dashboard view. */
const getDeviceStatus = asyncHandler(async (_req, res) => {
  const rows = await many('SELECT * FROM devices ORDER BY created_at ASC');
  const devices = rows.map(normalizeDevice);
  res.json({ success: true, data: { device: devices[0] || null, devices } });
});

/**
 * POST /api/device/register — admin only. Registers a controller and returns
 * its API key once; only the SHA-256 hash is stored.
 */
const registerDevice = asyncHandler(async (req, res) => {
  const { deviceId, name, type, apiKey, firmwareVersion } = req.body;

  const existing = await one('SELECT id FROM devices WHERE device_id = $1', [deviceId]);
  if (existing) throw ApiError.conflict(`Device ${deviceId} is already registered`);

  const rawKey = apiKey || generateDeviceApiKey();
  const row = await one(
    `INSERT INTO devices
       (device_id, name, type, api_key_hash, api_key_prefix, firmware_version)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      deviceId,
      name || 'Hydroponic Rack Controller',
      type || 'ESP32',
      hashApiKey(rawKey),
      rawKey.slice(0, 12),
      firmwareVersion || '1.0.0',
    ]
  );

  res.status(201).json({
    success: true,
    data: { device: normalizeDevice(row), apiKey: rawKey },
    message: 'Device registered. Save the API key now \u2014 it will not be shown again.',
  });
});

/** POST /api/device/:deviceId/rotate-key — admin only, raw key returned once. */
const rotateApiKey = asyncHandler(async (req, res) => {
  const existing = await one('SELECT * FROM devices WHERE device_id = $1', [
    req.params.deviceId,
  ]);
  if (!existing) throw ApiError.notFound('Device not found');

  const rawKey = generateDeviceApiKey();
  const row = await one(
    `UPDATE devices
        SET api_key_hash = $2, api_key_prefix = $3
      WHERE id = $1
      RETURNING *`,
    [existing.id, hashApiKey(rawKey), rawKey.slice(0, 12)]
  );

  res.json({
    success: true,
    data: { device: normalizeDevice(row), apiKey: rawKey },
    message: 'New API key generated. Save it now \u2014 it will not be shown again.',
  });
});

module.exports = {
  submitReading,
  pollCommands,
  acknowledgeCommand,
  getDeviceStatus,
  registerDevice,
  rotateApiKey,
};
