'use strict';

const { z } = require('zod');

const objectId = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    'Invalid identifier'
  )
  .describe('UUID');

const email = z.string().trim().email('Enter a valid email address').max(120);
const password = z.string().min(8, 'Password must be at least 8 characters').max(128);
const isoDate = z.coerce.date();

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

// ---------- Auth ----------
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password,
  role: z.enum(['admin', 'farmer']).default('farmer'),
  phone: z.string().trim().max(30).optional().default(''),
  preferredLanguage: z.enum(['en', 'ta']).optional().default('en'),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  preferredLanguage: z.enum(['en', 'ta']).optional(),
  avatarUrl: z.string().trim().url().max(500).or(z.literal('')).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: password,
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum(['admin', 'farmer']).optional(),
  phone: z.string().trim().max(30).optional(),
  isActive: z.boolean().optional(),
  preferredLanguage: z.enum(['en', 'ta']).optional(),
});

// ---------- Sensors ----------
const historyQuerySchema = z.object({
  range: z.enum(['1h', '6h', '24h', '7d']).default('24h'),
  limit: z.coerce.number().int().min(1).max(600).optional(),
  deviceId: z.string().trim().max(60).optional(),
});

// ---------- Trays ----------
const trayUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  seedType: z.string().trim().min(2).max(60).optional(),
  seedWeightKg: z.coerce.number().min(0.1).max(25).optional(),
  sowingDate: isoDate.optional(),
  cycleDays: z.coerce.number().int().min(4).max(20).optional(),
  notes: z.string().trim().max(500).optional(),
});

const newCycleSchema = z.object({
  seedType: z.string().trim().min(2).max(60).default('Maize (Corn)'),
  seedWeightKg: z.coerce.number().min(0.1).max(25).default(1.5),
  cycleDays: z.coerce.number().int().min(4).max(20).default(8),
  sowingDate: isoDate.optional(),
  notes: z.string().trim().max(500).optional().default(''),
});

const harvestSchema = z.object({
  yieldKg: z.coerce.number().min(0).max(100).nullable().optional(),
  notes: z.string().trim().max(500).optional().default(''),
  startNextCycle: z.boolean().optional().default(false),
});

const cycleQuerySchema = z.object({
  trayNumber: z.coerce.number().int().min(1).max(2).optional(),
  status: z.enum(['active', 'harvested', 'cancelled']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});

// ---------- Automation ----------
const pumpActionSchema = z.object({
  action: z.enum(['ON', 'OFF']),
  durationSeconds: z.coerce.number().int().min(5).max(1800).default(60),
  reason: z.string().trim().max(200).optional(),
});

const modeSchema = z.object({ mode: z.enum(['auto', 'manual']) });
const systemSchema = z.object({ enabled: z.boolean() });

const scheduleBase = {
  name: z.string().trim().min(2, 'Give this schedule a name').max(80),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM (24-hour)'),
  durationSeconds: z.coerce.number().int().min(5).max(600),
  daysOfWeek: z.array(z.coerce.number().int().min(0).max(6)).min(1, 'Select at least one day'),
  enabled: z.boolean().optional().default(true),
  adaptiveEnabled: z.boolean().optional().default(true),
  notes: z.string().trim().max(300).optional().default(''),
};

const scheduleCreateSchema = z.object(scheduleBase);
const scheduleUpdateSchema = z.object(scheduleBase).partial();

// ---------- Settings ----------
const thresholdsSchema = z
  .object({
    minWaterLevel: z.coerce.number().min(0).max(100),
    warningWaterLevel: z.coerce.number().min(0).max(100),
    minTemp: z.coerce.number().min(-10).max(60),
    maxTemp: z.coerce.number().min(-10).max(60),
    highHumiditySkip: z.coerce.number().min(0).max(100),
    highTempBoostTemp: z.coerce.number().min(0).max(60),
    highTempBoostFactor: z.coerce.number().min(1).max(4),
    maxPumpRunSeconds: z.coerce.number().int().min(5).max(1800),
    sensorOfflineTimeoutSeconds: z.coerce.number().int().min(15).max(3600),
  })
  .partial();

const waterConfigSchema = z
  .object({
    traditionalBaselineLitersPerDay: z.coerce.number().min(1).max(1000),
    pumpFlowRateLitersPerMinute: z.coerce.number().min(0.1).max(50),
    defaultCycleDays: z.coerce.number().int().min(4).max(20),
    tankHeightCm: z.coerce.number().min(5).max(300),
  })
  .partial();

const settingsUpdateSchema = z.object({
  farmName: z.string().trim().min(2).max(100).optional(),
  farmLocation: z.string().trim().max(120).optional(),
  systemEnabled: z.boolean().optional(),
  pumpMode: z.enum(['auto', 'manual']).optional(),
  thresholds: thresholdsSchema.optional(),
  waterConfig: waterConfigSchema.optional(),
  alerts: z
    .object({
      emailEnabled: z.boolean(),
      emailTo: z.string().trim().email().or(z.literal('')),
    })
    .partial()
    .optional(),
});

// ---------- Water ----------
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const waterQuerySchema = z.object({
  startDate: dateKey.optional(),
  endDate: dateKey.optional(),
  search: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

const waterDailySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(14),
});

// ---------- Notifications ----------
const notificationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  type: z
    .enum([
      'low_water',
      'high_temp',
      'low_temp',
      'sensor_failure',
      'pump_status',
      'schedule',
      'harvest',
      'system',
      'device',
      'contact',
    ])
    .optional(),
  severity: z.enum(['info', 'warning', 'critical']).optional(),
  unreadOnly: z.enum(['true', 'false']).optional(),
});

// ---------- Contact ----------
const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  subject: z.string().trim().min(3, 'Please add a subject').max(140),
  message: z.string().trim().min(10, 'Please write at least 10 characters').max(2000),
});

// ---------- Device ----------
const deviceReadingSchema = z.object({
  temperature: z.coerce.number().min(-40).max(100),
  humidity: z.coerce.number().min(0).max(100),
  waterLevel: z.coerce.number().min(0).max(100),
  waterLevelCm: z.coerce.number().min(0).max(500).nullable().optional(),
  flowRateLpm: z.coerce.number().min(0).max(100).optional().default(0),
  pumpOn: z.coerce.boolean().optional(),
  sensorStatus: z
    .object({
      dht22: z.enum(['online', 'offline', 'faulty']).optional(),
      waterLevel: z.enum(['online', 'offline', 'faulty']).optional(),
      pumpRelay: z.enum(['online', 'offline', 'faulty']).optional(),
    })
    .optional(),
  rssi: z.coerce.number().min(-120).max(0).optional(),
  ipAddress: z.string().trim().max(60).optional(),
  firmwareVersion: z.string().trim().max(30).optional(),
});

const registerDeviceSchema = z.object({
  deviceId: z
    .string()
    .trim()
    .min(3, 'Device ID must be at least 3 characters')
    .max(60)
    .regex(/^[A-Za-z0-9._-]+$/, 'Use letters, numbers, dots, dashes or underscores only'),
  name: z.string().trim().min(2).max(100).optional(),
  type: z.string().trim().max(30).optional(),
  apiKey: z
    .string()
    .trim()
    .min(12, 'API key must be at least 12 characters')
    .max(200)
    .optional(),
  firmwareVersion: z.string().trim().max(30).optional(),
});

module.exports = {
  objectId,
  pagination,
  loginSchema,
  registerSchema,
  updateProfileSchema,
  changePasswordSchema,
  updateUserSchema,
  historyQuerySchema,
  trayUpdateSchema,
  newCycleSchema,
  harvestSchema,
  cycleQuerySchema,
  pumpActionSchema,
  modeSchema,
  systemSchema,
  scheduleCreateSchema,
  scheduleUpdateSchema,
  settingsUpdateSchema,
  waterQuerySchema,
  waterDailySchema,
  notificationQuerySchema,
  contactSchema,
  deviceReadingSchema,
  registerDeviceSchema,
};
