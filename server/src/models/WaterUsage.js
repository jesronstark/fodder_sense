'use strict';

const mongoose = require('mongoose');
const { applyJsonOptions } = require('./plugins');

/**
 * One document per calendar day (date = YYYY-MM-DD). Aggregating here keeps the
 * analytics queries fast while raw sensor readings stay in their own collection.
 */
const waterUsageSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, unique: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    litersUsed: { type: Number, default: 0, min: 0 },
    baselineLiters: { type: Number, default: 50, min: 0 },
    pumpRunCount: { type: Number, default: 0, min: 0 },
    totalPumpSeconds: { type: Number, default: 0, min: 0 },
    avgTemp: { type: Number, default: null },
    avgHumidity: { type: Number, default: null },
    source: { type: String, enum: ['measured', 'simulated', 'seed'], default: 'measured' },
  },
  { timestamps: true }
);

applyJsonOptions(waterUsageSchema);

// Convenience virtuals used by the analytics table and CSV export.
waterUsageSchema.virtual('litersSaved').get(function getSaved() {
  return Number(Math.max(0, this.baselineLiters - this.litersUsed).toFixed(2));
});
waterUsageSchema.virtual('savingsPercent').get(function getPct() {
  if (!this.baselineLiters) return 0;
  return Number((((this.baselineLiters - this.litersUsed) / this.baselineLiters) * 100).toFixed(1));
});

module.exports = mongoose.model('WaterUsage', waterUsageSchema);
