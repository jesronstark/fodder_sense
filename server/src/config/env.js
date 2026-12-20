'use strict';

const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Central, validated environment configuration.
 * Every secret comes from the environment — never hard-code credentials.
 */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/fodder_sense'),

  JWT_SECRET: z.string().min(16).default('dev-only-fodder-sense-secret-change-me'),
  JWT_EXPIRES_IN: z.string().default('7d'),

  DEFAULT_DEVICE_ID: z.string().default('ESP32-FODDER-01'),
  DEFAULT_DEVICE_API_KEY: z.string().min(12).default('fs_dev_change_this_device_key_123'),

  SEED_ADMIN_EMAIL: z.string().email().default('admin@foddersense.io'),
  SEED_ADMIN_PASSWORD: z.string().min(6).default('Admin@12345'),
  SEED_FARMER_EMAIL: z.string().email().default('farmer@foddersense.io'),
  SEED_FARMER_PASSWORD: z.string().min(6).default('Farmer@12345'),

  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(1000).default(5000),
  SENSOR_READING_TTL_DAYS: z.coerce.number().int().min(1).default(30),
  NOTIFICATION_TTL_DAYS: z.coerce.number().int().min(1).default(90),

  // Zero-setup local demo: boots an in-memory MongoDB when no local server is reachable.
  USE_MEMORY_DB: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  AUTO_MEMORY_FALLBACK: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('Fodder Sense <alerts@foddersense.io>'),
  ALERT_EMAIL_TO: z.string().optional().default(''),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  // Fail fast with a readable message rather than crashing deep inside the app.
  console.error('❌ Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`   • ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const env = parsed.data;

if (env.NODE_ENV === 'production') {
  if (env.JWT_SECRET.includes('change-me') || env.JWT_SECRET.length < 32) {
    console.warn('⚠️  JWT_SECRET is weak. Set a 32+ character random value in production.');
  }
  if (env.DEFAULT_DEVICE_API_KEY.includes('change_this')) {
    console.warn('⚠️  DEFAULT_DEVICE_API_KEY is the default demo key. Rotate it in production.');
  }
}

module.exports = {
  nodeEnv: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  port: env.PORT,
  clientUrl: env.CLIENT_URL,
  corsOrigins: env.CLIENT_URL.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  mongoUri: env.MONGODB_URI,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN,
  defaultDeviceId: env.DEFAULT_DEVICE_ID,
  defaultDeviceApiKey: env.DEFAULT_DEVICE_API_KEY,
  seedAdminEmail: env.SEED_ADMIN_EMAIL,
  seedAdminPassword: env.SEED_ADMIN_PASSWORD,
  seedFarmerEmail: env.SEED_FARMER_EMAIL,
  seedFarmerPassword: env.SEED_FARMER_PASSWORD,
  simulatorIntervalMs: env.SIMULATOR_INTERVAL_MS,
  sensorReadingTtlDays: env.SENSOR_READING_TTL_DAYS,
  notificationTtlDays: env.NOTIFICATION_TTL_DAYS,
  useMemoryDb: env.USE_MEMORY_DB,
  autoMemoryFallback: env.AUTO_MEMORY_FALLBACK,
  smtp: {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.SMTP_FROM,
    to: env.ALERT_EMAIL_TO,
  },
};
