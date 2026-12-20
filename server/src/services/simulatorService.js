'use strict';

const env = require('../config/env');
const { Device } = require('../models');
const { ingestReading } = require('./automationService');
const logger = require('../utils/logger');

let simTimer = null;

const state = {
  temperature: 25.4,
  humidity: 68.2,
  waterLevel: 76.0,
  faultOverride: false,
  scenarioLabel: 'normal',
};

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
const jitter = (magnitude) => (Math.random() - 0.5) * 2 * magnitude;

/**
 * Generates one realistic sensor sample and pushes it through the exact same
 * ingestion pipeline a real ESP32 uses.
 */
async function runSimTick() {
  try {
    const { getSettings } = require('./settingsService');
    const settings = await getSettings();
    if (!settings.demoMode) return;

    const device = await Device.primary();
    if (!device) return;

    const isPumpOn = Boolean(device.currentPumpState?.isOn);

    if (isPumpOn) {
      state.humidity = clamp(state.humidity + 1.8 + jitter(0.4), 40, 96);
      state.temperature = clamp(state.temperature - 0.35 + jitter(0.15), 16, 40);
      state.waterLevel = clamp(state.waterLevel - 0.9 + jitter(0.1), 5, 100);
    } else {
      const hour = new Date().getHours();
      const targetTemp = hour >= 11 && hour <= 16 ? 28.0 : 24.5;
      const targetHum = hour >= 11 && hour <= 16 ? 62 : 70;
      state.temperature = clamp(
        state.temperature + (targetTemp - state.temperature) * 0.04 + jitter(0.35),
        15,
        40
      );
      state.humidity = clamp(
        state.humidity + (targetHum - state.humidity) * 0.04 + jitter(0.9),
        35,
        96
      );
      state.waterLevel = clamp(state.waterLevel - 0.03 + jitter(0.06), 8, 100);
    }

    const tankHeightCm = settings.waterConfig?.tankHeightCm || 42;
    const waterLevelCm = Number(((state.waterLevel / 100) * tankHeightCm).toFixed(1));

    await ingestReading({
      device,
      source: 'simulator',
      payload: {
        temperature: Number(state.temperature.toFixed(1)),
        humidity: Number(state.humidity.toFixed(1)),
        waterLevel: Number(state.waterLevel.toFixed(1)),
        waterLevelCm,
        flowRateLpm: isPumpOn
          ? settings.waterConfig?.pumpFlowRateLitersPerMinute || 2.4
          : 0,
        pumpOn: isPumpOn,
        rssi: Math.round(-56 + jitter(4)),
        ipAddress: '192.168.1.42 (Demo)',
        firmwareVersion: '1.2.0-sim',
        sensorStatus: {
          dht22: state.faultOverride ? 'faulty' : 'online',
          waterLevel: 'online',
          pumpRelay: 'online',
        },
      },
    });
  } catch (err) {
    logger.error('Simulator tick failed', { error: err.message });
  }
}

/** Demo scenario buttons on the Live Sensors page. */
async function applyDemoAction(action) {
  switch (action) {
    case 'refill':
      state.waterLevel = 92.0;
      state.scenarioLabel = 'normal';
      break;
    case 'hot_spike':
      state.temperature = 34.8;
      state.humidity = 48.0;
      state.scenarioLabel = 'hot_spike';
      break;
    case 'low_water':
      state.waterLevel = 14.0;
      state.scenarioLabel = 'low_water';
      break;
    case 'high_humidity':
      state.humidity = 90.5;
      state.scenarioLabel = 'high_humidity';
      break;
    case 'sensor_fault':
      state.faultOverride = true;
      state.scenarioLabel = 'sensor_fault';
      break;
    case 'normalize':
    default:
      state.temperature = 25.2;
      state.humidity = 68.0;
      state.waterLevel = 78.0;
      state.faultOverride = false;
      state.scenarioLabel = 'normal';
      break;
  }
  await runSimTick();
  return getSimState();
}

function getSimState() {
  return { ...state };
}

function startSimulatorLoop() {
  if (simTimer) return;
  simTimer = setInterval(runSimTick, env.simulatorIntervalMs);
  setTimeout(runSimTick, 1500);
  logger.info(`Demo sensor simulator armed (${env.simulatorIntervalMs}ms interval)`);
}

function stopSimulatorLoop() {
  if (simTimer) {
    clearInterval(simTimer);
    simTimer = null;
  }
}

module.exports = {
  startSimulatorLoop,
  stopSimulatorLoop,
  runSimTick,
  applyDemoAction,
  getSimState,
};
