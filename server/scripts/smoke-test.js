'use strict';

/**
 * End-to-end API smoke test.
 * Start the server first, then run: npm run smoke
 * Overrides: API_URL, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD
 */
const env = require('../src/config/env');

const API_URL = process.env.API_URL || `http://localhost:${env.port}/api`;
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || env.seedAdminEmail;
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || env.seedAdminPassword;
const DEVICE_KEY = process.env.DEVICE_API_KEY || env.defaultDeviceApiKey;

let token = '';
let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, extra = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ''}`);
  }
}

async function api(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch (_e) {
    json = { raw: text };
  }
  return { status: res.status, body: json, text };
}

async function main() {
  console.log(`\nFodder Sense API smoke test → ${API_URL}\n`);

  console.log('Health & auth');
  const health = await api('/health', { auth: false });
  check('GET /health', health.status === 200 && health.body.data?.status === 'ok');

  const badLogin = await api('/auth/login', {
    method: 'POST',
    auth: false,
    body: { email: ADMIN_EMAIL, password: 'wrong-password' },
  });
  check('rejects invalid password', badLogin.status === 401);

  const login = await api('/auth/login', {
    method: 'POST',
    auth: false,
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  token = login.body.data?.token;
  check('POST /auth/login', login.status === 200 && Boolean(token));
  if (!token) throw new Error('Login failed — cannot continue');

  const me = await api('/auth/me');
  check('GET /auth/me', me.status === 200 && me.body.data?.user?.email === ADMIN_EMAIL);
  check('password hash never exposed', !JSON.stringify(me.body).includes('passwordHash'));

  console.log('\nDashboard & sensors');
  const latest = await api('/sensors/latest');
  check('GET /sensors/latest', latest.status === 200 && latest.body.data?.latest);
  check('latest payload has overall status', Boolean(latest.body.data?.overallStatus?.level));
  check('two trays present', latest.body.data?.trays?.length === 2);

  for (const range of ['1h', '6h', '24h', '7d']) {
    const hist = await api(`/sensors/history?range=${range}&limit=50`);
    check(`GET /sensors/history?range=${range}`, hist.status === 200 && Array.isArray(hist.body.data?.readings));
  }

  const demo = await api('/sensors/demo-action', { method: 'POST', body: { action: 'normalize' } });
  check('POST /sensors/demo-action', demo.status === 200);

  console.log('\nTrays & growth');
  const trays = await api('/trays');
  check('GET /trays', trays.status === 200 && trays.body.data?.trays?.length === 2);
  const tray1 = trays.body.data.trays[0];
  check('growth info computed', typeof tray1.growth?.progressPercent === 'number');
  check('expected harvest date present', Boolean(tray1.growth?.expectedHarvestDate));

  const cycles = await api('/trays/cycles?limit=30');
  check('GET /trays/cycles', cycles.status === 200 && cycles.body.data?.cycles?.length >= 4);

  const tray2 = trays.body.data.trays[1];
  const newCycle = await api('/trays/2/new-cycle', {
    method: 'POST',
    body: {
      seedType: 'Barley',
      seedWeightKg: 1.25,
      cycleDays: 7,
      sowingDate: new Date().toISOString(),
      notes: 'Smoke test cycle',
    },
  });
  check('POST /trays/2/new-cycle', newCycle.status === 201 && newCycle.body.data?.tray?.status === 'active');

  const harvest = await api('/trays/2/harvest', {
    method: 'POST',
    body: { yieldKg: 8.4, notes: 'Smoke test harvest', startNextCycle: true },
  });
  check('POST /trays/2/harvest', harvest.status === 200 && Boolean(harvest.body.data?.harvestedCycle));
  check('harvest restarted cycle', harvest.body.data?.tray?.status === 'active');
  void tray2;

  console.log('\nAutomation, schedules & safety');
  const status = await api('/automation/status');
  check('GET /automation/status', status.status === 200 && Boolean(status.body.data?.thresholds));
  check('next schedule computed', Boolean(status.body.data?.nextSchedule));

  const scheduleCreate = await api('/schedules', {
    method: 'POST',
    body: {
      name: 'Smoke Test Mist',
      time: '23:59',
      durationSeconds: 30,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      enabled: true,
      adaptiveEnabled: true,
      notes: 'temporary',
    },
  });
  const scheduleId = scheduleCreate.body.data?.schedule?.id;
  check('POST /schedules', scheduleCreate.status === 201 && Boolean(scheduleId));

  const scheduleUpdate = await api(`/schedules/${scheduleId}`, {
    method: 'PATCH',
    body: { enabled: false, name: 'Smoke Test Mist (edited)' },
  });
  check('PATCH /schedules/:id', scheduleUpdate.status === 200 && scheduleUpdate.body.data?.schedule?.enabled === false);

  const scheduleDelete = await api(`/schedules/${scheduleId}`, { method: 'DELETE' });
  check('DELETE /schedules/:id', scheduleDelete.status === 200);

  const manualMode = await api('/automation/mode', { method: 'PATCH', body: { mode: 'manual' } });
  check('PATCH /automation/mode', manualMode.status === 200 && manualMode.body.data?.settings?.pumpMode === 'manual');

  const pumpOn = await api('/automation/pump', {
    method: 'POST',
    body: { action: 'ON', durationSeconds: 10 },
  });
  check('POST /automation/pump ON', pumpOn.status === 200 && pumpOn.body.data?.pumpState?.isOn === true);

  const pumpOff = await api('/automation/pump', {
    method: 'POST',
    body: { action: 'OFF' },
  });
  check('POST /automation/pump OFF', pumpOff.status === 200 && pumpOff.body.data?.pumpState?.isOn === false);

  const logs = await api('/automation/logs?limit=10');
  check('GET /automation/logs', logs.status === 200 && Array.isArray(logs.body.data?.data));

  const autoMode = await api('/automation/mode', { method: 'PATCH', body: { mode: 'auto' } });
  check('restore AUTO mode', autoMode.status === 200);

  const autoPumpBlocked = await api('/automation/pump', {
    method: 'POST',
    body: { action: 'ON', durationSeconds: 10 },
  });
  check('manual pump blocked in AUTO mode', autoPumpBlocked.status === 400);

  console.log('\nWater analytics');
  const summary = await api('/water/summary');
  check('GET /water/summary', summary.status === 200 && summary.body.data?.allTime?.litersUsed >= 0);
  const daily = await api('/water/daily?days=14');
  check('GET /water/daily', daily.status === 200 && daily.body.data?.days?.length === 14);
  const records = await api('/water/records?page=1&limit=5');
  check('GET /water/records', records.status === 200 && records.body.data?.records?.length > 0);
  check('records include savings virtual', records.body.data?.records?.[0]?.savingsPercent !== undefined);
  const csv = await api('/water/export');
  check('GET /water/export CSV', csv.status === 200 && csv.text.startsWith('Date,'));

  console.log('\nNotifications & settings');
  const notifications = await api('/notifications?page=1&limit=10');
  check('GET /notifications', notifications.status === 200 && Array.isArray(notifications.body.data?.data));
  const firstUnread = notifications.body.data.data.find((n) => !n.read);
  if (firstUnread) {
    const read = await api(`/notifications/${firstUnread.id}/read`, { method: 'PATCH' });
    check('PATCH /notifications/:id/read', read.status === 200 && read.body.data?.notification?.read === true);
  }
  const readAll = await api('/notifications/read-all', { method: 'PATCH' });
  check('PATCH /notifications/read-all', readAll.status === 200 && readAll.body.data?.counts?.unread === 0);

  const settings = await api('/settings');
  check('GET /settings', settings.status === 200 && Boolean(settings.body.data?.settings?.thresholds));
  const badSettings = await api('/settings', {
    method: 'PATCH',
    body: { thresholds: { minWaterLevel: 80, warningWaterLevel: 50 } },
  });
  check('settings rejects invalid water thresholds', badSettings.status === 400);

  const goodSettings = await api('/settings', {
    method: 'PATCH',
    body: { farmName: 'Fodder Sense Indoor Farm', waterConfig: { traditionalBaselineLitersPerDay: 48 } },
  });
  check('PATCH /settings', goodSettings.status === 200 && goodSettings.body.data?.settings?.waterConfig?.traditionalBaselineLitersPerDay === 48);
  // restore baseline
  await api('/settings', { method: 'PATCH', body: { waterConfig: { traditionalBaselineLitersPerDay: 50 } } });

  console.log('\nDevice (IoT) endpoints');
  const reading = await api('/device/readings', {
    method: 'POST',
    auth: false,
    headers: { 'x-api-key': DEVICE_KEY },
    body: {
      temperature: 26.1,
      humidity: 70.2,
      waterLevel: 81.5,
      waterLevelCm: 34.2,
      source: 'simulator',
    },
  });
  check('POST /device/readings with API key', reading.status === 201);
  const badKey = await api('/device/readings', {
    method: 'POST',
    auth: false,
    headers: { 'x-api-key': 'not-a-valid-key' },
    body: { temperature: 26, humidity: 70, waterLevel: 80 },
  });
  check('rejects invalid device key', badKey.status === 401);

  const commands = await api('/device/commands', {
    auth: false,
    headers: { 'x-api-key': DEVICE_KEY },
  });
  check('GET /device/commands', commands.status === 200 && Boolean(commands.body.data?.safety));

  const deviceStatus = await api('/device/status');
  check('GET /device/status', deviceStatus.status === 200 && deviceStatus.body.data?.device);
  check('device API key hash never exposed', !JSON.stringify(deviceStatus.body).includes('apiKeyHash'));

  console.log('\nContact form & user admin');
  const contact = await api('/contact', {
    method: 'POST',
    auth: false,
    body: {
      name: 'Smoke Tester',
      email: 'smoke@example.com',
      subject: 'Automated test message',
      message: 'This is an automated smoke test of the contact form.',
    },
  });
  check('POST /contact', contact.status === 201);

  const testEmail = `smoke.${Date.now()}@foddersense.io`;
  const createUser = await api('/auth/register', {
    method: 'POST',
    body: {
      name: 'Smoke Test Farmer',
      email: testEmail,
      password: 'SmokeTest@123',
      role: 'farmer',
      phone: '+91 90000 00000',
    },
  });
  check('POST /auth/register (admin)', createUser.status === 201);
  const userId = createUser.body.data?.user?.id;
  const users = await api('/auth/users');
  check('GET /auth/users', users.status === 200 && users.body.data?.users?.length >= 3);
  if (userId) {
    const disable = await api(`/auth/users/${userId}`, { method: 'PATCH', body: { isActive: false } });
    check('PATCH /auth/users/:id', disable.status === 200 && disable.body.data?.user?.isActive === false);
  }

  const notFound = await api('/does-not-exist');
  check('unknown route returns 404 JSON', notFound.status === 404 && notFound.body.success === false);

  console.log(`\n───────────────`);
  console.log(`Passed: ${passed}   Failed: ${failed}`);
  if (failed) {
    console.log('Failures:');
    for (const f of failures) console.log(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log('All smoke tests passed ✅');
  }
}

main().catch((err) => {
  console.error('\nSmoke test crashed:', err.message);
  process.exit(1);
});
