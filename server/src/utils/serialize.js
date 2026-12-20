'use strict';

const defaults = require('../config/defaults');
const { computeGrowthInfo } = require('./date');

/** snake_case column -> camelCase API key */
function toCamel(key) {
  return key.replace(/_([a-z0-9])/g, (_match, char) => char.toUpperCase());
}

/** Convert a flat Postgres row's column names to the camelCase API shape. */
function camelizeRow(row) {
  if (!row) return row;
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    out[toCamel(key)] = value;
  }
  return out;
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

function serializeUser(row) {
  if (!row) return null;
  const user = camelizeRow(row);
  delete user.passwordHash;
  return user;
}

function normalizeDevice(row) {
  if (!row) return null;
  const device = camelizeRow(row);
  delete device.apiKeyHash;

  const sensors = device.sensors || {};
  device.sensors = {
    dht22: { ...defaults.sensorMeta(), ...(sensors.dht22 || {}) },
    waterLevel: { ...defaults.sensorMeta(), ...(sensors.waterLevel || {}) },
    pumpRelay: { ...defaults.sensorMeta(), ...(sensors.pumpRelay || {}) },
  };
  device.currentPumpState = {
    ...defaults.emptyPumpState(),
    ...(device.currentPumpState || {}),
  };
  if (!device.pendingCommand || !device.pendingCommand.action) {
    device.pendingCommand = null;
  }
  return device;
}

function normalizeSettings(row) {
  if (!row) return null;
  const settings = camelizeRow(row);
  settings.thresholds = { ...defaults.thresholds(), ...(settings.thresholds || {}) };
  settings.waterConfig = { ...defaults.waterConfig(), ...(settings.waterConfig || {}) };
  settings.alerts = { ...defaults.alerts(), ...(settings.alerts || {}) };
  return settings;
}

function serializeReading(row) {
  return camelizeRow(row);
}

function serializePumpLog(row) {
  return camelizeRow(row);
}

/** Adds the computed savings virtuals the API has always exposed. */
function serializeWaterUsage(row) {
  if (!row) return null;
  const usage = camelizeRow(row);
  const used = Number(usage.litersUsed || 0);
  const baseline = Number(usage.baselineLiters || 0);
  usage.litersUsed = used;
  usage.baselineLiters = baseline;
  usage.litersSaved = round(Math.max(0, baseline - used), 2);
  usage.savingsPercent = baseline > 0 ? round(((baseline - used) / baseline) * 100, 1) : 0;
  return usage;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Tray row + computed growth info + its active cycle (if loaded). */
function serializeTray(row, activeCycle = null) {
  if (!row) return null;
  const tray = camelizeRow(row);
  tray.growth =
    tray.status === 'active'
      ? computeGrowthInfo(tray.sowingDate, tray.cycleDays)
      : computeGrowthInfo(null, tray.cycleDays);
  tray.activeCycle = activeCycle ? camelizeRow(activeCycle) : null;
  return tray;
}

/** Unpersisted placeholder for a fixed physical tray slot (no rows are seeded). */
function virtualTray(trayNumber, cycleDays = 8) {
  return {
    id: null,
    trayNumber,
    name: `Fodder Tray ${trayNumber}`,
    seedType: 'Maize (Corn)',
    seedWeightKg: 1.5,
    sowingDate: null,
    cycleDays,
    status: 'empty',
    currentCycleId: null,
    notes: '',
    growth: computeGrowthInfo(null, cycleDays),
    activeCycle: null,
  };
}

/** Always returns the two physical tray slots (1 and 2), persisted or not. */
function buildTraySlots(rows = [], cycles = [], defaultCycleDays = 8) {
  const byNumber = new Map(rows.map((row) => [Number(row.tray_number), row]));
  const cycleById = new Map(cycles.map((cycle) => [String(cycle.id), cycle]));
  return [1, 2].map((trayNumber) => {
    const row = byNumber.get(trayNumber);
    if (!row) return virtualTray(trayNumber, defaultCycleDays);
    const cycle = row.current_cycle_id ? cycleById.get(String(row.current_cycle_id)) : null;
    return serializeTray(row, cycle);
  });
}

module.exports = {
  toCamel,
  camelizeRow,
  round,
  serializeUser,
  normalizeDevice,
  normalizeSettings,
  serializeReading,
  serializePumpLog,
  serializeWaterUsage,
  serializeTray,
  virtualTray,
  buildTraySlots,
  isUuid,
};
