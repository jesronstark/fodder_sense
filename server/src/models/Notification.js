'use strict';

const mongoose = require('mongoose');
const env = require('../config/env');
const { applyJsonOptions } = require('./plugins');

const notificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        'low_water',
        'high_temp',
        'low_temp',
        'sensor_failure',
        'pump_status',
        'schedule',
        'harvest',
        'system',
        'device',
        'contact',
      ],
      required: true,
      index: true,
    },
    severity: {
      type: String,
      enum: ['info', 'warning', 'critical'],
      default: 'info',
      index: true,
    },
    title: { type: String, required: true, maxlength: 140 },
    message: { type: String, required: true, maxlength: 800 },
    read: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ read: 1, createdAt: -1 });

// Housekeeping: prune very old alerts automatically.
notificationSchema.index(
  { createdAt: 1 },
  {
    expireAfterSeconds: Math.max(1, env.notificationTtlDays) * 24 * 60 * 60,
    name: 'notification_ttl',
  }
);

applyJsonOptions(notificationSchema);

module.exports = mongoose.model('Notification', notificationSchema);
