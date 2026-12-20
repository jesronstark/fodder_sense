'use strict';

const mongoose = require('mongoose');
const { applyJsonOptions } = require('./plugins');

const traySchema = new mongoose.Schema(
  {
    trayNumber: { type: Number, required: true, unique: true, enum: [1, 2] },
    name: { type: String, default: 'Fodder Tray', maxlength: 80 },
    seedType: { type: String, default: 'Maize (Corn)', maxlength: 60 },
    seedWeightKg: { type: Number, default: 1.5, min: 0.1, max: 25 },
    sowingDate: { type: Date, default: null },
    cycleDays: { type: Number, default: 8, min: 4, max: 20 },
    status: {
      type: String,
      enum: ['active', 'harvested', 'empty'],
      default: 'empty',
      index: true,
    },
    currentCycleId: { type: mongoose.Schema.Types.ObjectId, ref: 'GrowthCycle', default: null },
    notes: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

applyJsonOptions(traySchema);

module.exports = mongoose.model('Tray', traySchema);
