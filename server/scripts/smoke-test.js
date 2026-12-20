'use strict';

/**
 * End-to-end API smoke test against a running server.
 *
 * Start the server first (fresh local/test database recommended — this script
 * creates a device, a reading, a pump run, a user and a few notifications):
 *   npm run smoke
 *
 * Required env (same values the server bootstrapped with):
 *   ADMIN_EMAIL, ADMIN_PASSWORD
 * Optional:
 *   API_URL (default http://localhost:$PORT/api)
 *   BOOTSTRAP_DEVICE_ID (asserted to exist when set)
 */
const env = require('../src/config/env');

const API_URL = process.env.API_URL || `http://127.0.0.1:${env.port}/api`;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || env.adminEmail;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || env.adminPassword;

let token = '';
let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, extra = '') {
  if (condition) {
    passed++;
    console.log(`  + ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  x ${name}${extra ? ` — ${extra}` : ''}`);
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
  console.log(`\nFodder Sense API smoke test -> ${API_URL}\n`);

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error(
      'Set ADMIN_EMAIL and ADMIN_PASSWORD (the same admin credentials configured on the server).'
    );
  }

  console.log('Health & auth');
  const health = await api('/health', { auth: false });
  check(
    'GET /health',
    health.status === 200 &&
      health.body.data?.status === 'ok' &&
      health.body.data?.database === 'connected'
  );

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

  const unauth = await api('/settings', { auth: false });
  check('protected route rejects missing token', unauth.status === 401);

  console.log('\nDevice registration & telemetry');
  const smokeDeviceId = `smoke-${Date.now()}`;
  const registered = await api('/device/register', {
    method: 'POST',
    body: { deviceId: smokeDeviceId, name: 'Smoke Test Controller' },
  });
  const smokeKey = registered.body.data?.apiKey;
  check(
    'POST /device/register returns API key once',
    registered.status === 201 &&
      Boolean(smokeKey) &&
      !JSON.stringify(registered.body.data?.device || {}).includes('apiKeyHash')
  );
  if (!smokeKey) throw new Error('Device registration failed — cannot continue');

  // IoT automation always targets the primary (oldest) device. When the
  // server was bootstrapped with BOOTSTRAP_DEVICE_*, that is the controller.
  let deviceId = smokeDeviceId;
  let deviceKey = smokeKey;
  if (env.bootstrapDeviceId && env.bootstrapDeviceApiKey) {
    deviceId = env.bootstrapDeviceId;
    deviceKey = env.bootstrapDeviceApiKey;
  }

  const statusBeforeReading = await api('/device/status');
  check('GET /device/status', statusBeforeReading.status === 200 && Boolean(statusBeforeReading.body.data?.device));
  check(
    'device API key hash never exposed',
    !JSON.stringify(statusBeforeReading.body).includes('apiKeyHash')
  );
  if (env.bootstrapDeviceId) {
    const ids = (statusBeforeReading.body.data?.devices || []).map((d) => d.deviceId);
    check('bootstrap device present', ids.includes(env.bootstrapDeviceId));
  }

  const reading = await api('/device/readings', {
    method: 'POST',
    auth: false,
    headers: { 'x-api-key': deviceKey },
    body: {
      temperature: 26.1,
      humidity: 70.2,
      waterLevel: 81.5,
      waterLevelCm: 34.2,
      firmwareVersion: '1.3.0',
    },
  });
  check(
    'POST /device/readings with API key',
    reading.status === 201 && Boolean(reading.body.data?.readingId)
  );

  const badKey = await api('/device/readings', {
    method: 'POST',
    auth: false,
    headers: { 'x-api-key': 'not-a-valid-key' },
    body: { temperature: 26, humidity: 70, waterLevel: 80 },
  });
  check('rejects invalid device key', badKey.status === 401);

  const commands = await api('/device/commands', {
    auth: false,
    headers: { 'x-api-key': deviceKey },
  });
  check(
    'GET /device/commands',
    commands.status === 200 &&
      Boolean(commands.body.data?.safety) &&
      commands.body.data?.deviceId === deviceId
  );

  console.log('\nDashboard & sensors');
  const latest = await api('/sensors/latest');
  check(
    'GET /sensors/latest',
    latest.status === 200 &&
      Boolean(latest.body.data?.latest) &&
      latest.body.data.latest.id === reading.body.data.readingId
  );
  check('latest payload has overall status', Boolean(latest.body.data?.overallStatus?.level));
  check('two tray slots present', latest.body.data?.trays?.length === 2);
  check('simulator state removed', !('simulatorState' in (latest.body.data || {})));

  for (const range of ['1h', '6h', '24h', '7d']) {
    const hist = await api(`/sensors/history?range=${range}&limit=50`);
    check(
      `GET /sensors/history?range=${range}`,
      hist.status === 200 && Array.isArray(hist.body.data?.readings) && hist.body.data.readings.length >= 1
    );
  }

  const demo = await api('/sensors/demo-action', {
    method: 'POST',
    body: { action: 'normalize' },
  });
  check('POST /sensors/demo-action removed (404)', demo.status === 404);

  console.log('\nTrays & growth');
  const trays = await api('/trays');
  check('GET /trays', trays.status === 200 && trays.body.data?.trays?.length === 2);
  const tray1 = trays.body.data.trays[0];
  check('growth info computed', typeof tray1.growth?.progressPercent === 'number');

  const trayUpdate = await api('/trays/1', {
    method: 'PATCH',
    body: { sowingDate: new Date().toISOString(), notes: 'Smoke test sowing' },
  });
  check(
    'PATCH /trays/1 (lazy row creation)',
    trayUpdate.status === 200 && Boolean(trayUpdate.body.data?.tray?.sowingDate)
  );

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
  check(
    'POST /trays/2/new-cycle',
    newCycle.status === 201 &&
      newCycle.body.data?.tray?.status === 'active' &&
      Boolean(newCycle.body.data?.tray?.growth?.expectedHarvestDate)
  );

  const harvest = await api('/trays/2/harvest', {
    method: 'POST',
    body: { yieldKg: 8.4, notes: 'Smoke test harvest', startNextCycle: true },
  });
  check(
    'POST /trays/2/harvest',
    harvest.status === 200 &&
      Boolean(harvest.body.data?.harvestedCycle) &&
      harvest.body.data?.tray?.status === 'active'
  );

  const cycles = await api('/trays/cycles?limit=30');
  check(
    'GET /trays/cycles',
    cycles.status === 200 && (cycles.body.data?.cycles?.length || 0) >= 1
  );

  console.log('\nAutomation, schedules & safety');
  const status = await api('/automation/status');
  check('GET /automation/status', status.status === 200 && Boolean(status.body.data?.thresholds));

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

  const statusWithSchedule = await api('/automation/status');
  check(
    'next schedule computed',
    Boolean(statusWithSchedule.body.data?.nextSchedule) ||
      (statusWithSchedule.body.data?.nextSchedule === null && new Date().getHours() === 23)
  );

  const scheduleUpdate = await api(`/schedules/${scheduleId}`, {
    method: 'PATCH',
    body: { enabled: false, name: 'Smoke Test Mist (edited)' },
  });
  check(
    'PATCH /schedules/:id',
    scheduleUpdate.status === 200 && scheduleUpdate.body.data?.schedule?.enabled === false
  );

  const scheduleDelete = await api(`/schedules/${scheduleId}`, { method: 'DELETE' });
  check('DELETE /schedules/:id', scheduleDelete.status === 200);

  const manualMode = await api('/automation/mode', {
    method: 'PATCH',
    body: { mode: 'manual' },
  });
  check(
    'PATCH /automation/mode',
    manualMode.status === 200 && manualMode.body.data?.settings?.pumpMode === 'manual'
  );

  const pumpOn = await api('/automation/pump', {
    method: 'POST',
    body: { action: 'ON', durationSeconds: 10 },
  });
  check(
    'POST /automation/pump ON',
    pumpOn.status === 200 && pumpOn.body.data?.pumpState?.isOn === true
  );

  const commandsWithOn = await api('/device/commands', {
    auth: false,
    headers: { 'x-api-key': deviceKey },
  });
  const pending = commandsWithOn.body.data?.command;
  check(
    'device poll returns queued ON command',
    commandsWithOn.status === 200 && pending?.action === 'ON' && Boolean(pending?.commandId)
  );
  if (pending?.commandId) {
    const ack = await api(`/device/commands/${pending.commandId}/ack`, {
      method: 'POST',
      auth: false,
      headers: { 'x-api-key': deviceKey },
      body: { rssi: -61 },
    });
    check('POST /device/commands/:id/ack', ack.status === 200);

    const commandsAfterAck = await api('/device/commands', {
      auth: false,
      headers: { 'x-api-key': deviceKey },
    });
    check('acked command is cleared', commandsAfterAck.status === 200 && commandsAfterAck.body.data?.command === null);
  }

  const pumpOff = await api('/automation/pump', {
    method: 'POST',
    body: { action: 'OFF' },
  });
  check(
    'POST /automation/pump OFF',
    pumpOff.status === 200 && pumpOff.body.data?.pumpState?.isOn === false
  );

  const logs = await api('/automation/logs?limit=10');
  check(
    'GET /automation/logs',
    logs.status === 200 && Array.isArray(logs.body.data?.data) && logs.body.data.data.length >= 2
  );

  const autoMode = await api('/automation/mode', { method: 'PATCH', body: { mode: 'auto' } });
  check('restore AUTO mode', autoMode.status === 200);

  const autoPumpBlocked = await api('/automation/pump', {
    method: 'POST',
    body: { action: 'ON', durationSeconds: 10 },
  });
  check('manual pump blocked in AUTO mode', autoPumpBlocked.status === 400);

  const systemOff = await api('/automation/system', {
    method: 'PATCH',
    body: { enabled: false },
  });
  check(
    'PATCH /automation/system OFF',
    systemOff.status === 200 && systemOff.body.data?.settings?.systemEnabled === false
  );
  const systemOn = await api('/automation/system', {
    method: 'PATCH',
    body: { enabled: true },
  });
  check(
    'PATCH /automation/system ON',
    systemOn.status === 200 && systemOn.body.data?.settings?.systemEnabled === true
  );

  console.log('\nWater analytics');
  const summary = await api('/water/summary');
  check(
    'GET /water/summary',
    summary.status === 200 && summary.body.data?.allTime?.litersUsed >= 0
  );
  const daily = await api('/water/daily?days=14');
  check('GET /water/daily', daily.status === 200 && daily.body.data?.days?.length === 14);
  const records = await api('/water/records?page=1&limit=5');
  check(
    'GET /water/records',
    records.status === 200 &&
      (records.body.data?.records?.length || 0) > 0 &&
      records.body.data?.records?.[0]?.savingsPercent !== undefined
  );
  const csv = await api('/water/export');
  check('GET /water/export CSV', csv.status === 200 && csv.text.startsWith('Date,'));

  console.log('\nNotifications & settings');
  const notifications = await api('/notifications?page=1&limit=10');
  check(
    'GET /notifications',
    notifications.status === 200 && Array.isArray(notifications.body.data?.data)
  );
  const firstUnread = notifications.body.data.data.find((n) => !n.read);
  if (firstUnread) {
    const read = await api(`/notifications/${firstUnread.id}/read`, { method: 'PATCH' });
    check('PATCH /notifications/:id/read', read.status === 200 && read.body.data?.notification?.read === true);
  }
  const readAll = await api('/notifications/read-all', { method: 'PATCH' });
  check(
    'PATCH /notifications/read-all',
    readAll.status === 200 && readAll.body.data?.counts?.unread === 0
  );

  const settings = await api('/settings');
  check(
    'GET /settings',
    settings.status === 200 &&
      Boolean(settings.body.data?.settings?.thresholds) &&
      !('demoMode' in (settings.body.data?.settings || {}))
  );
  const badSettings = await api('/settings', {
    method: 'PATCH',
    body: { thresholds: { minWaterLevel: 80, warningWaterLevel: 50 } },
  });
  check('settings rejects invalid water thresholds', badSettings.status === 400);

  const goodSettings = await api('/settings', {
    method: 'PATCH',
    body: { farmName: 'Fodder Sense Indoor Farm', waterConfig: { traditionalBaselineLitersPerDay: 48 } },
  });
  check(
    'PATCH /settings',
    goodSettings.status === 200 &&
      goodSettings.body.data?.settings?.waterConfig?.traditionalBaselineLitersPerDay === 48
  );
  await api('/settings', { method: 'PATCH', body: { waterConfig: { traditionalBaselineLitersPerDay: 50 } } });

  console.log('\nCron maintenance');
  const cron = await api('/cron');
  check(
    'GET /cron (admin/CRON_SECRET)',
    cron.status === 200 &&
      typeof cron.body.data?.prunedReadings === 'number' &&
      typeof cron.body.data?.prunedNotifications === 'number'
  );
  const cronUnauth = await api('/cron', { auth: false });
  check('GET /cron rejects unauthenticated call', cronUnauth.status === 401);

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

  const contactList = await api('/contact');
  check(
    'GET /contact (admin)',
    contactList.status === 200 && (contactList.body.data?.messages?.length || 0) >= 1
  );
  const contactId = contact.body.data?.contact?.id || contactList.body.data?.messages?.[0]?.id;
  if (contactId) {
    const contactRead = await api(`/contact/${contactId}/read`, { method: 'PATCH' });
    check('PATCH /contact/:id/read', contactRead.status === 200 && contactRead.body.data?.contact?.read === true);
  }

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
  check('GET /auth/users', users.status === 200 && users.body.data?.users?.length >= 2);
  if (userId) {
    const disable = await api(`/auth/users/${userId}`, {
      method: 'PATCH',
      body: { isActive: false },
    });
    check('PATCH /auth/users/:id', disable.status === 200 && disable.body.data?.user?.isActive === false);
  }

  console.log('\nDevice key rotation');
  const rotate = await api(`/device/${encodeURIComponent(smokeDeviceId)}/rotate-key`, { method: 'POST' });
  const rotatedKey = rotate.body.data?.apiKey;
  check('POST /device/:deviceId/rotate-key', rotate.status === 200 && Boolean(rotatedKey));
  if (rotatedKey) {
    const oldKey = await api('/device/commands', {
      auth: false,
      headers: { 'x-api-key': smokeKey },
    });
    check('old device key rejected after rotation', oldKey.status === 401);
    const newKey = await api('/device/commands', {
      auth: false,
      headers: { 'x-api-key': rotatedKey },
    });
    check('new device key accepted', newKey.status === 200);
  }

  const notFound = await api('/does-not-exist');
  check('unknown route returns 404 JSON', notFound.status === 404 && notFound.body.success === false);

  console.log('\n───────────────');
  console.log(`Passed: ${passed}   Failed: ${failed}`);
  if (failed) {
    console.log('Failures:');
    for (const f of failures) console.log(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log('All smoke tests passed');
  }
}

main().catch((err) => {
  console.error('\nSmoke test crashed:', err.message);
  process.exit(1);
});
