'use strict';

const mongoose = require('mongoose');
const { applyJsonOptions } = require('./plugins');

const growthCycleSchema = new mongoose.Schema(
  {
    trayNumber: { type: Number, required: true, enum: [1, 2], index: true },
    trayId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tray', default: null },
    cycleNumber: { type: Number, required: true, min: 1 },
    seedType: { type: String, default: 'Maize (Corn)' },
    seedWeightKg: { type: Number, default: 1.5 },
    cycleDays: { type: Number, default: 8, min: 4, max: 20 },
    sowingDate: { type: Date, required: true },
    expectedHarvestDate: { type: Date, required: true },
    actualHarvestDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['active', 'harvested', 'cancelled'],
      default: 'active',
      index: true,
    },
    yieldKg: { type: Number, default: null },
    waterUsedLiters: { type: Number, default: 0 },
    notes: { type: String, default: '', maxlength: 500 },
    startedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    harvestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

growthCycleSchema.index({ trayNumber: 1, cycleNumber: 1 }, { unique: true });
growthCycleSchema.index({ sowingDate: -1 });

applyJsonOptions(growthCycleSchema);

module.exports = mongoose.model('GrowthCycle', growthCycleSchema);
