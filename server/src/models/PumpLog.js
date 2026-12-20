'use strict';

const mongoose = require('mongoose');
const { applyJsonOptions } = require('./plugins');

const pumpLogSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    action: { type: String, enum: ['ON', 'OFF', 'SKIPPED'], required: true, index: true },
    mode: { type: String, enum: ['auto', 'manual', 'safety'], default: 'auto' },
    triggerSource: {
      type: String,
      enum: ['schedule', 'adaptive', 'user', 'safety_low_water', 'safety_max_runtime', 'system_off'],
      default: 'user',
    },
    scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule', default: null },
    durationSeconds: { type: Number, default: 0 },
    estimatedWaterLiters: { type: Number, default: 0 },
    reason: { type: String, default: '', maxlength: 500 },
    triggeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    triggeredByName: { type: String, default: 'System' },
    waterLevelAtEvent: { type: Number, default: null },
    tempAtEvent: { type: Number, default: null },
    humidityAtEvent: { type: Number, default: null },
    startedAt: { type: Date, default: Date.now, index: true },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

pumpLogSchema.index({ startedAt: -1 });

applyJsonOptions(pumpLogSchema);

module.exports = mongoose.model('PumpLog', pumpLogSchema);
