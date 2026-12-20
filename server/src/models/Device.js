'use strict';

const mongoose = require('mongoose');
const env = require('../config/env');
const { applyJsonOptions } = require('./plugins');

const sensorMetaSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['online', 'offline', 'faulty'], default: 'offline' },
    lastSeenAt: { type: Date, default: null },
    message: { type: String, default: '' },
  },
  { _id: false }
);

const sensorsSchema = new mongoose.Schema(
  {
    dht22: { type: sensorMetaSchema, default: () => ({}) },
    waterLevel: { type: sensorMetaSchema, default: () => ({}) },
    pumpRelay: { type: sensorMetaSchema, default: () => ({}) },
  },
  { _id: false }
);

const pumpStateSchema = new mongoose.Schema(
  {
    isOn: { type: Boolean, default: false },
    startedAt: { type: Date, default: null },
    maxStopAt: { type: Date, default: null },
    triggerSource: { type: String, default: '' },
    mode: { type: String, default: '' },
    reason: { type: String, default: '' },
    plannedDurationSeconds: { type: Number, default: 0 },
    logId: { type: mongoose.Schema.Types.ObjectId, ref: 'PumpLog', default: null },
  },
  { _id: false }
);

const commandSchema = new mongoose.Schema(
  {
    commandId: { type: String, required: true },
    action: { type: String, enum: ['ON', 'OFF'], required: true },
    durationSeconds: { type: Number, default: 0 },
    reason: { type: String, default: '' },
    issuedAt: { type: Date, default: Date.now },
    issuedBy: { type: String, default: 'System' },
  },
  { _id: false }
);

const deviceSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, unique: true, index: true },
    name: { type: String, default: 'Hydroponic Rack Controller', maxlength: 100 },
    type: { type: String, default: 'ESP32' },
    apiKeyHash: { type: String, required: true, index: true, select: false },
    apiKeyPrefix: { type: String, default: '' },
    status: { type: String, enum: ['online', 'offline', 'faulty'], default: 'offline' },
    lastSeenAt: { type: Date, default: null },
    firmwareVersion: { type: String, default: '1.0.0' },
    ipAddress: { type: String, default: '' },
    rssi: { type: Number, default: null },
    sensors: { type: sensorsSchema, default: () => ({}) },
    currentPumpState: { type: pumpStateSchema, default: () => ({}) },
    pendingCommand: { type: commandSchema, default: null },
    lastCommandAckAt: { type: Date, default: null },
    lastSource: { type: String, default: '' },
  },
  { timestamps: true }
);

applyJsonOptions(deviceSchema);

// Helpful in health checks / admin UI
deviceSchema.statics.primary = function primary() {
  return this.findOne({ deviceId: env.defaultDeviceId });
};

module.exports = mongoose.model('Device', deviceSchema);
