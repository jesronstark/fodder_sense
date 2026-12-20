'use strict';

const { Device } = require('../models');
const { getSettings, updateSettings } = require('../services/settingsService');
const automationService = require('../services/automationService');
const waterService = require('../services/waterService');
const socketService = require('../services/socketService');
const emailService = require('../services/emailService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const getSettingsHandler = asyncHandler(async (_req, res) => {
  const settings = await getSettings();
  res.json({
    success: true,
    data: { settings, emailConfigured: emailService.isConfigured() },
  });
});

const updateSettingsHandler = asyncHandler(async (req, res) => {
  const previous = await getSettings();
  const body = req.body;

  // Merge nested objects instead of replacing them, so partial updates are safe.
  const mergedThresholds = { ...previous.thresholds.toObject(), ...(body.thresholds || {}) };
  const mergedWaterConfig = { ...previous.waterConfig.toObject(), ...(body.waterConfig || {}) };
  const mergedAlerts = { ...previous.alerts.toObject(), ...(body.alerts || {}) };

  if (mergedThresholds.minWaterLevel >= mergedThresholds.warningWaterLevel) {
    throw ApiError.badRequest('Minimum water level must be lower than the warning level');
  }
  if (mergedThresholds.minTemp >= mergedThresholds.maxTemp) {
    throw ApiError.badRequest('Minimum temperature must be lower than the maximum temperature');
  }
  if (mergedWaterConfig.traditionalBaselineLitersPerDay < 1) {
    throw ApiError.badRequest('Traditional baseline must be at least 1 litre per day');
  }

  const patch = {
    ...(body.farmName !== undefined ? { farmName: body.farmName } : {}),
    ...(body.farmLocation !== undefined ? { farmLocation: body.farmLocation } : {}),
    ...(body.systemEnabled !== undefined ? { systemEnabled: body.systemEnabled } : {}),
    ...(body.pumpMode !== undefined ? { pumpMode: body.pumpMode } : {}),
    ...(body.demoMode !== undefined ? { demoMode: body.demoMode } : {}),
    thresholds: mergedThresholds,
    waterConfig: mergedWaterConfig,
    alerts: mergedAlerts,
  };

  const updated = await updateSettings(patch, req.user._id);

  // Turning the master switch off must never leave the pump running.
  if (body.systemEnabled === false && previous.systemEnabled) {
    const device = await Device.primary();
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

  // Keep historical savings consistent when the baseline changes.
  const newBaseline = mergedWaterConfig.traditionalBaselineLitersPerDay;
  if (
    body.waterConfig?.traditionalBaselineLitersPerDay !== undefined &&
    newBaseline !== previous.waterConfig.traditionalBaselineLitersPerDay
  ) {
    await waterService.recalculateBaselines(newBaseline);
    socketService.emit('water:updated', { recalculated: true, baselineLiters: newBaseline });
  }

  socketService.emit('settings:updated', updated);
  res.json({
    success: true,
    data: { settings: updated, emailConfigured: emailService.isConfigured() },
    message: 'Settings saved',
  });
});

module.exports = { getSettingsHandler, updateSettingsHandler };
