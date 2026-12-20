'use strict';

/**
 * Seeds a realistic demo farm: users, device, trays + cycle history, schedules,
 * 7 days of sensor readings, 30 days of water analytics, pump logs and alerts.
 *
 * Usage:
 *   npm run seed          (idempotent — fills missing collections)
 *   npm run seed:fresh    (wipes all collections first)
 */
const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const models = require('../src/models');
const { hashApiKey } = require('../src/utils/crypto');
const { addDays, toDateKey } = require('../src/utils/date');
const logger = require('../src/utils/logger');

const {
  User,
  Device,
  Settings,
  Tray,
  GrowthCycle,
  Schedule,
  SensorReading,
  WaterUsage,
  PumpLog,
  Notification,
  ContactMessage,
} = models;

async function seedDatabase({ skipConnect = false, fresh = false, quiet = false } = {}) {
  if (!skipConnect) await connectDB();

  if (fresh) {
    await Promise.all(Object.values(models).map((model) => model.deleteMany({})));
    if (!quiet) logger.info('Cleared all collections (fresh seed)');
  }

  const now = new Date();

  // 1) Accounts
  let admin = await User.findOne({ email: env.seedAdminEmail });
  if (!admin) {
    admin = await User.create({
      name: 'Dr. Kavitha Rajan',
      email: env.seedAdminEmail,
      passwordHash: await bcrypt.hash(env.seedAdminPassword, 10),
      role: 'admin',
      phone: '+91 98765 43210',
      preferredLanguage: 'en',
    });
    if (!quiet) logger.info('Seeded admin account', { email: admin.email });
  }

  let farmer = await User.findOne({ email: env.seedFarmerEmail });
  if (!farmer) {
    farmer = await User.create({
      name: 'Murugan Selvam',
      email: env.seedFarmerEmail,
      passwordHash: await bcrypt.hash(env.seedFarmerPassword, 10),
      role: 'farmer',
      phone: '+91 98421 11223',
      preferredLanguage: 'en',
    });
    if (!quiet) logger.info('Seeded farmer account', { email: farmer.email });
  }

  // 2) Settings singleton
  let settings = await Settings.findOne({ key: 'global' });
  if (!settings) {
    settings = await Settings.create({
      key: 'global',
      farmName: 'Fodder Sense Indoor Farm',
      farmLocation: 'Coimbatore, Tamil Nadu',
      systemEnabled: true,
      pumpMode: 'auto',
      demoMode: true,
      updatedBy: admin._id,
    });
    if (!quiet) logger.info('Seeded farm settings');
  }

  // 3) ESP32 controller
  let device = await Device.findOne({ deviceId: env.defaultDeviceId });
  if (!device) {
    const rawKey = env.defaultDeviceApiKey;
    device = await Device.create({
      deviceId: env.defaultDeviceId,
      name: 'Hydroponic Rack Controller #1',
      type: 'ESP32',
      apiKeyHash: hashApiKey(rawKey),
      apiKeyPrefix: rawKey.slice(0, 12),
      status: 'online',
      lastSeenAt: now,
      firmwareVersion: '1.2.0-sim',
      ipAddress: '192.168.1.42',
      rssi: -56,
      sensors: {
        dht22: { status: 'online', lastSeenAt: now, message: 'Reading normally' },
        waterLevel: { status: 'online', lastSeenAt: now, message: 'Reading normally' },
        pumpRelay: { status: 'online', lastSeenAt: now, message: 'Standby ready' },
      },
      lastSource: 'simulator',
    });
    if (!quiet) logger.info('Seeded primary IoT device', { deviceId: device.deviceId });
  }

  // 4) Trays + growth cycle history
  const trayCount = await Tray.countDocuments();
  if (trayCount === 0) {
    const tray1 = await Tray.create({
      trayNumber: 1,
      name: 'Tray 1 — North Rack',
      seedType: 'Maize (Corn)',
      seedWeightKg: 1.5,
      sowingDate: addDays(now, -5),
      cycleDays: 8,
      status: 'active',
      notes: 'Dense white roots forming evenly; lush green shoots.',
    });

    await GrowthCycle.create([
      {
        trayNumber: 1,
        trayId: tray1._id,
        cycleNumber: 1,
        seedType: 'Maize (Corn)',
        seedWeightKg: 1.5,
        cycleDays: 8,
        sowingDate: addDays(now, -23),
        expectedHarvestDate: addDays(now, -15),
        actualHarvestDate: addDays(now, -15),
        status: 'harvested',
        yieldKg: 9.4,
        waterUsedLiters: 25.2,
        notes: 'Strong yield, clean root mat.',
        startedBy: farmer._id,
        harvestedBy: farmer._id,
      },
      {
        trayNumber: 1,
        trayId: tray1._id,
        cycleNumber: 2,
        seedType: 'Barley',
        seedWeightKg: 1.5,
        cycleDays: 7,
        sowingDate: addDays(now, -14),
        expectedHarvestDate: addDays(now, -7),
        actualHarvestDate: addDays(now, -7),
        status: 'harvested',
        yieldKg: 8.8,
        waterUsedLiters: 21.6,
        notes: 'Slightly lower temp improved moisture retention.',
        startedBy: farmer._id,
        harvestedBy: farmer._id,
      },
    ]);

    const active1 = await GrowthCycle.create({
      trayNumber: 1,
      trayId: tray1._id,
      cycleNumber: 3,
      seedType: 'Maize (Corn)',
      seedWeightKg: 1.5,
      cycleDays: 8,
      sowingDate: addDays(now, -5),
      expectedHarvestDate: addDays(now, 3),
      status: 'active',
      waterUsedLiters: 16.4,
      notes: 'Currently in Growing stage.',
      startedBy: farmer._id,
    });
    tray1.currentCycleId = active1._id;
    await tray1.save();

    const tray2 = await Tray.create({
      trayNumber: 2,
      name: 'Tray 2 — South Rack',
      seedType: 'Barley',
      seedWeightKg: 1.25,
      sowingDate: addDays(now, -2),
      cycleDays: 7,
      status: 'active',
      notes: 'Staggered 3 days behind Tray 1 for continuous daily fodder.',
    });

    await GrowthCycle.create([
      {
        trayNumber: 2,
        trayId: tray2._id,
        cycleNumber: 1,
        seedType: 'Barley',
        seedWeightKg: 1.25,
        cycleDays: 7,
        sowingDate: addDays(now, -18),
        expectedHarvestDate: addDays(now, -11),
        actualHarvestDate: addDays(now, -11),
        status: 'harvested',
        yieldKg: 7.9,
        waterUsedLiters: 19.4,
        notes: 'Healthy germination rate (~96%).',
        startedBy: farmer._id,
        harvestedBy: farmer._id,
      },
      {
        trayNumber: 2,
        trayId: tray2._id,
        cycleNumber: 2,
        seedType: 'Maize (Corn)',
        seedWeightKg: 1.25,
        cycleDays: 8,
        sowingDate: addDays(now, -10),
        expectedHarvestDate: addDays(now, -2),
        actualHarvestDate: addDays(now, -2),
        status: 'harvested',
        yieldKg: 8.2,
        waterUsedLiters: 22.8,
        notes: 'Harvested right on Day 8.',
        startedBy: farmer._id,
        harvestedBy: farmer._id,
      },
    ]);

    const active2 = await GrowthCycle.create({
      trayNumber: 2,
      trayId: tray2._id,
      cycleNumber: 3,
      seedType: 'Barley',
      seedWeightKg: 1.25,
      cycleDays: 7,
      sowingDate: addDays(now, -2),
      expectedHarvestDate: addDays(now, 5),
      status: 'active',
      waterUsedLiters: 6.1,
      notes: 'Early sprouting visible.',
      startedBy: farmer._id,
    });
    tray2.currentCycleId = active2._id;
    await tray2.save();

    if (!quiet) logger.info('Seeded 2 trays with growth cycle history');
  }

  // 5) Watering schedules
  if ((await Schedule.countDocuments()) === 0) {
    await Schedule.create([
      {
        name: 'Morning Mist Cycle',
        time: '06:30',
        durationSeconds: 45,
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        enabled: true,
        adaptiveEnabled: true,
        notes: 'Gentle morning misting to boost root hydration.',
        createdBy: admin._id,
      },
      {
        name: 'Midday Cool Spray',
        time: '12:30',
        durationSeconds: 60,
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        enabled: true,
        adaptiveEnabled: true,
        notes: 'Adaptive boost activates if ambient temp exceeds 29°C.',
        createdBy: admin._id,
      },
      {
        name: 'Afternoon Hydration',
        time: '16:30',
        durationSeconds: 45,
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        enabled: true,
        adaptiveEnabled: true,
        notes: 'Skips automatically if humidity ≥ 85%.',
        createdBy: farmer._id,
      },
      {
        name: 'Evening Light Mist',
        time: '20:30',
        durationSeconds: 30,
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        enabled: true,
        adaptiveEnabled: true,
        notes: 'Light overnight moisture maintenance.',
        createdBy: farmer._id,
      },
    ]);
    if (!quiet) logger.info('Seeded 4 watering schedules');
  }

  // 6) Seven days of historical sensor readings
  if ((await SensorReading.countDocuments()) === 0) {
    const readings = [];
    const totalPoints = 224;
    const spanMs = 7 * 24 * 60 * 60 * 1000;
    const stepMs = spanMs / totalPoints;
    let water = 88;
    for (let i = 0; i <= totalPoints; i++) {
      const ts = new Date(now.getTime() - spanMs + i * stepMs);
      const hour = ts.getHours() + ts.getMinutes() / 60;
      const diurnal = Math.sin(((hour - 9) / 24) * Math.PI * 2);
      const temperature = Number((25.5 + diurnal * 3.6 + (Math.random() - 0.5) * 0.9).toFixed(1));
      const humidity = Number(
        Math.max(48, Math.min(89, 69 - diurnal * 11 + (Math.random() - 0.5) * 4)).toFixed(1)
      );
      water -= 0.16 + Math.random() * 0.08;
      if (water < 42) water = 92;
      const waterLevel = Number(water.toFixed(1));
      readings.push({
        deviceId: device.deviceId,
        temperature,
        humidity,
        waterLevel,
        waterLevelCm: Number(((waterLevel / 100) * 42).toFixed(1)),
        flowRateLpm: i % 16 === 0 ? 2.4 : 0,
        pumpOn: i % 16 === 0,
        sensorStatus: { dht22: 'online', waterLevel: 'online', pumpRelay: 'online' },
        source: 'seed',
        recordedAt: ts,
      });
    }
    await SensorReading.insertMany(readings);
    if (!quiet) logger.info(`Seeded ${readings.length} historical sensor readings`);
  }

  // 7) Thirty days of water usage analytics
  if ((await WaterUsage.countDocuments()) === 0) {
    const baseline = settings.waterConfig?.traditionalBaselineLitersPerDay || 50;
    const rows = [];
    for (let i = 29; i >= 0; i--) {
      const dayDate = addDays(now, -i);
      const runs = i === 0 ? 2 : 3 + Math.floor(Math.random() * 2);
      const pumpSec = i === 0 ? 95 : 140 + Math.floor(Math.random() * 90);
      const litersUsed = Number(((pumpSec / 60) * 2.4 + (i === 0 ? 0 : Math.random() * 0.9)).toFixed(2));
      rows.push({
        date: toDateKey(dayDate),
        litersUsed,
        baselineLiters: baseline,
        pumpRunCount: runs,
        totalPumpSeconds: pumpSec,
        avgTemp: Number((24.2 + Math.random() * 4.2).toFixed(1)),
        avgHumidity: Number((63 + Math.random() * 14).toFixed(1)),
        source: 'seed',
      });
    }
    await WaterUsage.insertMany(rows);
    if (!quiet) logger.info('Seeded 30 days of water usage analytics');
  }

  // 8) Pump activity logs
  if ((await PumpLog.countDocuments()) === 0) {
    const sampleLogs = [
      {
        action: 'OFF',
        mode: 'auto',
        triggerSource: 'schedule',
        durationSeconds: 45,
        estimatedWaterLiters: 1.8,
        reason: 'Completed "Morning Mist Cycle"',
        triggeredByName: 'Auto Scheduler',
        waterLevelAtEvent: 76.8,
        tempAtEvent: 23.4,
        humidityAtEvent: 73.2,
        minutesAgo: 90,
      },
      {
        action: 'ON',
        mode: 'auto',
        triggerSource: 'schedule',
        durationSeconds: 45,
        estimatedWaterLiters: 0,
        reason: 'Schedule "Morning Mist Cycle" ran adaptively for 45s',
        triggeredByName: 'Auto Scheduler',
        waterLevelAtEvent: 77.6,
        tempAtEvent: 23.6,
        humidityAtEvent: 71.5,
        minutesAgo: 91,
      },
      {
        action: 'SKIPPED',
        mode: 'auto',
        triggerSource: 'adaptive',
        durationSeconds: 0,
        estimatedWaterLiters: 0,
        reason: 'Skipped: humidity 86.2% ≥ 85% threshold',
        triggeredByName: 'Adaptive Engine',
        waterLevelAtEvent: 78.1,
        tempAtEvent: 22.1,
        humidityAtEvent: 86.2,
        minutesAgo: 320,
      },
      {
        action: 'ON',
        mode: 'auto',
        triggerSource: 'adaptive',
        durationSeconds: 90,
        estimatedWaterLiters: 3.6,
        reason: 'Boosted 60s → 90s because temperature is 29.8°C (≥ 29°C)',
        triggeredByName: 'Adaptive Engine',
        waterLevelAtEvent: 80.5,
        tempAtEvent: 29.8,
        humidityAtEvent: 58.4,
        minutesAgo: 780,
      },
      {
        action: 'OFF',
        mode: 'manual',
        triggerSource: 'user',
        durationSeconds: 30,
        estimatedWaterLiters: 1.2,
        reason: 'Manual rinse check by Murugan Selvam',
        triggeredBy: farmer._id,
        triggeredByName: farmer.name,
        waterLevelAtEvent: 83.2,
        tempAtEvent: 25.1,
        humidityAtEvent: 66.0,
        minutesAgo: 1440,
      },
    ];

    await PumpLog.create(
      sampleLogs.map((l) => {
        const ts = new Date(now.getTime() - l.minutesAgo * 60 * 1000);
        return {
          deviceId: device.deviceId,
          action: l.action,
          mode: l.mode,
          triggerSource: l.triggerSource,
          durationSeconds: l.durationSeconds,
          estimatedWaterLiters: l.estimatedWaterLiters,
          reason: l.reason,
          triggeredBy: l.triggeredBy || null,
          triggeredByName: l.triggeredByName,
          waterLevelAtEvent: l.waterLevelAtEvent,
          tempAtEvent: l.tempAtEvent,
          humidityAtEvent: l.humidityAtEvent,
          startedAt: ts,
          endedAt: ts,
        };
      })
    );
    if (!quiet) logger.info('Seeded sample pump logs');
  }

  // 9) Alerts / notifications
  if ((await Notification.countDocuments()) === 0) {
    await Notification.create([
      {
        type: 'schedule',
        severity: 'info',
        title: 'Adaptive Watering Skipped Overnight',
        message:
          'Evening misting was skipped because ambient humidity stayed at 86.2%, saving ~1.8 L of water.',
        read: false,
      },
      {
        type: 'harvest',
        severity: 'info',
        title: 'Tray 1 Approaching Harvest',
        message: 'Maize fodder in Tray 1 is on Day 6 of 8. Estimated harvest in ~3 days.',
        read: false,
      },
      {
        type: 'high_temp',
        severity: 'warning',
        title: 'Afternoon Temperature Boost Triggered',
        message:
          'Peak temperature hit 29.8°C yesterday. Adaptive mode extended midday misting from 60s to 90s.',
        read: false,
      },
      {
        type: 'pump_status',
        severity: 'info',
        title: 'Morning Mist Completed',
        message:
          'Water pump ran for 45 seconds (~1.8 L delivered) with tank level healthy at 76.8%.',
        read: true,
        readAt: now,
      },
      {
        type: 'system',
        severity: 'info',
        title: 'Demo Mode Active',
        message:
          'Simulated ESP32 telemetry is running. Disable Demo Mode in Settings when connecting your physical controller.',
        read: true,
        readAt: now,
      },
    ]);
    if (!quiet) logger.info('Seeded sample notifications');
  }

  if (!quiet) {
    logger.info('Database seed complete!', {
      adminEmail: env.seedAdminEmail,
      farmerEmail: env.seedFarmerEmail,
      deviceId: device.deviceId,
      deviceApiKeyHint: `${env.defaultDeviceApiKey.slice(0, 12)}… (see .env)`,
    });
  }

  if (!skipConnect) {
    await disconnectDB();
  }

  return { admin, farmer, settings, device };
}

if (require.main === module) {
  const fresh = process.argv.includes('--fresh');
  seedDatabase({ fresh })
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error('Seed failed', { error: err.message, stack: err.stack });
      process.exit(1);
    });
}

module.exports = { seedDatabase };
