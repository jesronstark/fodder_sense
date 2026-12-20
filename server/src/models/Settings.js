'use strict';

const mongoose = require('mongoose');
const { applyJsonOptions } = require('./plugins');

const thresholdsSchema = new mongoose.Schema(
  {
    minWaterLevel: { type: Number, default: 20, min: 0, max: 100 },
    warningWaterLevel: { type: Number, default: 35, min: 0, max: 100 },
    minTemp: { type: Number, default: 18, min: -10, max: 60 },
    maxTemp: { type: Number, default: 32, min: -10, max: 60 },
    highHumiditySkip: { type: Number, default: 85, min: 0, max: 100 },
    highTempBoostTemp: { type: Number, default: 29, min: 0, max: 60 },
    highTempBoostFactor: { type: Number, default: 1.5, min: 1, max: 4 },
    maxPumpRunSeconds: { type: Number, default: 180, min: 5, max: 1800 },
    sensorOfflineTimeoutSeconds: { type: Number, default: 120, min: 15, max: 3600 },
  },
  { _id: false }
);

const waterConfigSchema = new mongoose.Schema(
  {
    traditionalBaselineLitersPerDay: { type: Number, default: 50, min: 1, max: 1000 },
    pumpFlowRateLitersPerMinute: { type: Number, default: 2.4, min: 0.1, max: 50 },
    defaultCycleDays: { type: Number, default: 8, min: 4, max: 20 },
    tankHeightCm: { type: Number, default: 42, min: 5, max: 300 },
  },
  { _id: false }
);

const alertsSchema = new mongoose.Schema(
  {
    emailEnabled: { type: Boolean, default: false },
    emailTo: { type: String, default: '' },
  },
  { _id: false }
);

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    farmName: { type: String, default: 'Fodder Sense Indoor Farm', maxlength: 100 },
    farmLocation: { type: String, default: 'Coimbatore, Tamil Nadu', maxlength: 120 },
    systemEnabled: { type: Boolean, default: true },
    pumpMode: { type: String, enum: ['auto', 'manual'], default: 'auto' },
    demoMode: { type: Boolean, default: true },
    thresholds: { type: thresholdsSchema, default: () => ({}) },
    waterConfig: { type: waterConfigSchema, default: () => ({}) },
    alerts: { type: alertsSchema, default: () => ({}) },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

applyJsonOptions(settingsSchema);

module.exports = mongoose.model('Settings', settingsSchema);
