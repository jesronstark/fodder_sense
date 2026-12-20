'use strict';

/**
 * Application-level defaults for JSONB documents and settings objects.
 * Keeping these in JS (instead of only in the database) guarantees partial
 * stored documents always come back complete and in camelCase.
 */
const thresholds = () => ({
  minWaterLevel: 20,
  warningWaterLevel: 35,
  minTemp: 18,
  maxTemp: 32,
  highHumiditySkip: 85,
  highTempBoostTemp: 29,
  highTempBoostFactor: 1.5,
  maxPumpRunSeconds: 180,
  sensorOfflineTimeoutSeconds: 120,
});

const waterConfig = () => ({
  traditionalBaselineLitersPerDay: 50,
  pumpFlowRateLitersPerMinute: 2.4,
  defaultCycleDays: 8,
  tankHeightCm: 42,
});

const alerts = () => ({
  emailEnabled: false,
  emailTo: '',
});

const settings = () => ({
  farmName: 'Fodder Sense Indoor Farm',
  farmLocation: 'Coimbatore, Tamil Nadu',
  systemEnabled: true,
  pumpMode: 'auto',
  thresholds: thresholds(),
  waterConfig: waterConfig(),
  alerts: alerts(),
});

const emptyPumpState = () => ({
  isOn: false,
  startedAt: null,
  maxStopAt: null,
  triggerSource: '',
  mode: '',
  reason: '',
  plannedDurationSeconds: 0,
  logId: null,
});

const sensorMeta = () => ({
  status: 'offline',
  lastSeenAt: null,
  message: '',
});

const sensorStatus = () => ({
  dht22: 'online',
  waterLevel: 'online',
  pumpRelay: 'online',
});

module.exports = {
  thresholds,
  waterConfig,
  alerts,
  settings,
  emptyPumpState,
  sensorMeta,
  sensorStatus,
};
