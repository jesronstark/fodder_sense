'use strict';

const env = require('../config/env');
const waterService = require('../services/waterService');
const notificationService = require('../services/notificationService');
const automationService = require('../services/automationService');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Scheduled serverless maintenance (Vercel Cron or admin):
 *  - prunes raw sensor readings and alerts older than the retention windows
 *  - runs one automation tick (offline detection, safety cutoffs, due schedules)
 */
const runMaintenance = asyncHandler(async (_req, res) => {
  const prunedReadings = await waterService.pruneOldReadings(env.sensorReadingTtlDays);
  const prunedNotifications = await notificationService.pruneOld(env.notificationTtlDays);
  const automation = await automationService.runAutomationTick();

  res.json({
    success: true,
    data: {
      prunedReadings,
      prunedNotifications,
      actions: automation.actions,
      retentionDays: {
        sensorReadings: env.sensorReadingTtlDays,
        notifications: env.notificationTtlDays,
      },
      timestamp: new Date().toISOString(),
    },
  });
});

module.exports = { runMaintenance };
