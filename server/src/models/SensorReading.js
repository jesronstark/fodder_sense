'use strict';

const mongoose = require('mongoose');
const env = require('../config/env');
const { applyJsonOptions } = require('./plugins');

const sensorStatusSchema = new mongoose.Schema(
  {
    dht22: { type: String, enum: ['online', 'offline', 'faulty'], default: 'online' },
    waterLevel: { type: String, enum: ['online', 'offline', 'faulty'], default: 'online' },
    pumpRelay: { type: String, enum: ['online', 'offline', 'faulty'], default: 'online' },
  },
  { _id: false }
);

const sensorReadingSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    temperature: { type: Number, required: true, min: -40, max: 100 },
    humidity: { type: Number, required: true, min: 0, max: 100 },
    waterLevel: { type: Number, required: true, min: 0, max: 100 },
    waterLevelCm: { type: Number, default: null },
    flowRateLpm: { type: Number, default: 0 },
    pumpOn: { type: Boolean, default: false },
    sensorStatus: { type: sensorStatusSchema, default: () => ({}) },
    source: { type: String, enum: ['hardware', 'simulator', 'seed'], default: 'hardware' },
    recordedAt: { type: Date, required: true, default: Date.now, index: true },
  },
  { timestamps: true }
);

// Fast chart queries per device + newest-first listing.
sensorReadingSchema.index({ deviceId: 1, recordedAt: -1 });

// Retention: MongoDB TTL removes raw readings older than the configured window.
sensorReadingSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: Math.max(1, env.sensorReadingTtlDays) * 24 * 60 * 60, name: 'reading_ttl' }
);

applyJsonOptions(sensorReadingSchema);

module.exports = mongoose.model('SensorReading', sensorReadingSchema);
