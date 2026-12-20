'use strict';

/**
 * Standalone sensor simulator.
 *
 * Talks to the REST API exactly like a real ESP32:
 *   POST /api/device/readings   (x-api-key)
 *   GET  /api/device/commands   (x-api-key)
 *   POST /api/device/commands/:id/ack
 *
 * Use it when Demo Mode is OFF (the built-in simulator runs automatically when
 * Demo Mode is ON). Start the API first, then:  npm run simulator
 */
const env = require('../src/config/env');

const API_URL = process.env.API_URL || `http://localhost:${env.port}/api`;
const API_KEY = process.env.DEVICE_API_KEY || env.defaultDeviceApiKey;
const INTERVAL = Number(process.env.SIMULATOR_INTERVAL_MS || env.simulatorIntervalMs);

const state = {
  temperature: 25.4,
  humidity: 68.2,
  waterLevel: 78,
  pumpUntil: 0,
  running: true,
};

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const jitter = (m) => (Math.random() - 0.5) * 2 * m;

async function request(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': API_KEY,
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`);
  return body;
}

async function ack(commandId) {
  try {
    await request(`/device/commands/${commandId}/ack`, {
      method: 'POST',
      body: JSON.stringify({ rssi: Math.round(-56 + jitter(4)) }),
    });
  } catch (err) {
    console.warn(`  ! ack failed: ${err.message}`);
  }
}

async function handleCommand(command) {
  if (!command) return;
  if (command.action === 'ON') {
    state.pumpUntil = Date.now() + Number(command.durationSeconds || 30) * 1000;
    console.log(`  → PUMP ON for ${command.durationSeconds}s (${command.reason})`);
  } else if (command.action === 'OFF') {
    state.pumpUntil = 0;
    console.log(`  → PUMP OFF (${command.reason})`);
  }
  await ack(command.commandId);
}

async function tick() {
  const pumping = Date.now() < state.pumpUntil;

  if (pumping) {
    state.humidity = clamp(state.humidity + 1.8 + jitter(0.4), 40, 96);
    state.temperature = clamp(state.temperature - 0.35 + jitter(0.15), 16, 40);
    state.waterLevel = clamp(state.waterLevel - 0.9 + jitter(0.1), 5, 100);
  } else {
    const hour = new Date().getHours();
    const targetTemp = hour >= 11 && hour <= 16 ? 28 : 24.5;
    const targetHum = hour >= 11 && hour <= 16 ? 62 : 70;
    state.temperature = clamp(state.temperature + (targetTemp - state.temperature) * 0.04 + jitter(0.35), 15, 40);
    state.humidity = clamp(state.humidity + (targetHum - state.humidity) * 0.04 + jitter(0.9), 35, 96);
    state.waterLevel = clamp(state.waterLevel - 0.03 + jitter(0.06), 8, 100);
  }

  const reading = {
    temperature: Number(state.temperature.toFixed(1)),
    humidity: Number(state.humidity.toFixed(1)),
    waterLevel: Number(state.waterLevel.toFixed(1)),
    waterLevelCm: Number(((state.waterLevel / 100) * 42).toFixed(1)),
    flowRateLpm: pumping ? 2.4 : 0,
    pumpOn: pumping,
    rssi: Math.round(-56 + jitter(4)),
    ipAddress: '192.168.1.77 (Node simulator)',
    firmwareVersion: 'sim-1.0.0',
    source: 'simulator',
    sensorStatus: { dht22: 'online', waterLevel: 'online', pumpRelay: 'online' },
  };

  const result = await request('/device/readings', {
    method: 'POST',
    body: JSON.stringify(reading),
  });

  await handleCommand(result.data?.command);

  const poll = await request('/device/commands');
  await handleCommand(poll.data?.command);

  console.log(
    `[${new Date().toLocaleTimeString()}] ${reading.temperature}°C  ${reading.humidity}%  tank ${reading.waterLevel}%  pump ${pumping ? 'ON ' : 'OFF'}`
  );
}

async function main() {
  console.log('Fodder Sense sensor simulator');
  console.log(`  API:   ${API_URL}`);
  console.log(`  Device key: ${API_KEY.slice(0, 12)}…`);
  console.log(`  Interval: ${INTERVAL}ms — press Ctrl+C to stop\n`);

  while (state.running) {
    try {
      await tick();
    } catch (err) {
      console.error(`  ! ${err.message} (retrying in 5s)`);
    }
    await new Promise((resolve) => setTimeout(resolve, INTERVAL));
  }
}

process.on('SIGINT', () => {
  console.log('\nStopping simulator...');
  state.running = false;
  process.exit(0);
});

main();
