'use strict';

const { Device } = require('../models');
const automationService = require('../services/automationService');
const { getSettings } = require('../services/settingsService');
const { generateDeviceApiKey, hashApiKey } = require('../utils/crypto');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * POST /api/device/readings  (x-api-key)
 * The ESP32 pushes temperature, humidity and water level here.
 */
const submitReading = asyncHandler(async (req, res) => {
  const payload = { ...req.body, ipAddress: req.body.ipAddress || req.ip };
  const result = await automationService.ingestReading({
    device: req.device,
    payload,
    source: req.body.source || 'hardware',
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
 * The ESP32 long-polls this endpoint for pump commands and safety limits.
 */
const pollCommands = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  const device = await Device.findById(req.device._id);

  device.lastSeenAt = new Date();
  if (device.status === 'offline') device.status = 'online';
  await device.save();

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
  const device = await Device.findById(req.device._id);

  device.lastCommandAckAt = new Date();
  if (req.body.rssi !== undefined && req.body.rssi !== null) device.rssi = req.body.rssi;
  if (device.pendingCommand?.commandId === commandId) device.pendingCommand = null;
  await device.save();

  res.json({ success: true, message: `Command ${commandId} acknowledged` });
});

/** GET /api/device/status — authenticated dashboard view. */
const getDeviceStatus = asyncHandler(async (_req, res) => {
  const devices = await Device.find().sort({ createdAt: 1 });
  res.json({ success: true, data: { device: devices[0] || null, devices } });
});

/** POST /api/device/:deviceId/rotate-key — admin only, raw key returned once. */
const rotateApiKey = asyncHandler(async (req, res) => {
  const device = await Device.findOne({ deviceId: req.params.deviceId });
  if (!device) throw ApiError.notFound('Device not found');

  const rawKey = generateDeviceApiKey();
  device.apiKeyHash = hashApiKey(rawKey);
  device.apiKeyPrefix = rawKey.slice(0, 12);
  await device.save();

  res.json({
    success: true,
    data: { device, apiKey: rawKey },
    message: 'New API key generated. Save it now — it will not be shown again.',
  });
});

module.exports = { submitReading, pollCommands, acknowledgeCommand, getDeviceStatus, rotateApiKey };
