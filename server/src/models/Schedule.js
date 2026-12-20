'use strict';

const mongoose = require('mongoose');
const { applyJsonOptions } = require('./plugins');

const scheduleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    time: {
      type: String,
      required: true,
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM (24-hour)'],
    },
    durationSeconds: { type: Number, default: 45, min: 5, max: 600 },
    daysOfWeek: {
      type: [{ type: Number, min: 0, max: 6 }],
      default: [0, 1, 2, 3, 4, 5, 6],
      validate: {
        validator: (v) => Array.isArray(v) && v.length > 0,
        message: 'Select at least one day',
      },
    },
    enabled: { type: Boolean, default: true, index: true },
    adaptiveEnabled: { type: Boolean, default: true },
    lastRunAt: { type: Date, default: null },
    lastRunKey: { type: String, default: '' },
    lastOutcome: { type: String, default: '' },
    notes: { type: String, default: '', maxlength: 300 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

applyJsonOptions(scheduleSchema);

module.exports = mongoose.model('Schedule', scheduleSchema);
