'use strict';

const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const boolString = (defaultValue) =>
  z
    .enum(['true', 'false'])
    .default(defaultValue)
    .transform((v) => v === 'true');

const optionalEmail = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || /^\S+@\S+\.\S+$/.test(v), 'Enter a valid email address');

/**
 * Central, validated environment configuration.
 * Every secret comes from the environment — never hard-code credentials.
 */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5050),
  // Comma-separated list of extra browser origins allowed to call the API
  // cross-origin. Same-origin requests (the dashboard served by this API on
  // Vercel) never need to be listed.
  CLIENT_URL: z.string().default(''),

  // Supabase Postgres connection string (pooled / transaction pooler URL is
  // recommended for serverless). POSTGRES_URL is injected by the Vercel
  // Supabase integration and accepted as a fallback.
  DATABASE_URL: z.string().optional().default(''),
  POSTGRES_URL: z.string().optional().default(''),
  SUPABASE_DB_URL: z.string().optional().default(''),
  // 'true' | 'false' — leave empty to auto-detect (SSL for any non-local host).
  DB_SSL: z.enum(['true', 'false', '']).optional().default(''),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).optional(),
  DB_AUTO_MIGRATE: boolString('true'),

  JWT_SECRET: z.string().min(16).default('dev-only-fodder-sense-secret-change-me'),
  JWT_EXPIRES_IN: z.string().default('7d'),

  // First-boot bootstrap (only used while the users table is empty).
  ADMIN_NAME: z.string().trim().max(80).optional().default('Farm Admin'),
  ADMIN_EMAIL: optionalEmail,
  ADMIN_PASSWORD: z.string().optional().default(''),

  // Optional controller bootstrap (only used while the devices table is empty).
  BOOTSTRAP_DEVICE_ID: z.string().trim().max(60).optional().default(''),
  BOOTSTRAP_DEVICE_API_KEY: z.string().trim().min(12).max(200).optional(),

  // Optional shared secret for Vercel Cron / scheduled maintenance calls:
  //   Authorization: Bearer <CRON_SECRET>
  CRON_SECRET: z.string().optional().default(''),

  // Data retention used by the cleanup task (GET /api/cron).
  SENSOR_READING_TTL_DAYS: z.coerce.number().int().min(1).default(30),
  NOTIFICATION_TTL_DAYS: z.coerce.number().int().min(1).default(90),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: boolString('false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('Fodder Sense <alerts@foddersense.io>'),
  ALERT_EMAIL_TO: z.string().optional().default(''),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  // Fail fast with a readable message rather than crashing deep inside the app.
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const env = parsed.data;

const databaseUrl = (env.DATABASE_URL || env.POSTGRES_URL || env.SUPABASE_DB_URL || '').trim();
if (!databaseUrl) {
  console.error('Invalid environment configuration:');
  console.error(
    '   - DATABASE_URL is required. Use your Supabase Postgres connection string (Project Settings -> Database -> Connection string).'
  );
  process.exit(1);
}

const nodeEnv = env.NODE_ENV;
const isProduction = nodeEnv === 'production';

if (isProduction) {
  if (env.JWT_SECRET.includes('change-me') || env.JWT_SECRET.length < 32) {
    console.error('Invalid environment configuration:');
    console.error('   - JWT_SECRET must be a random string of at least 32 characters in production.');
    process.exit(1);
  }
}

if ((env.ADMIN_EMAIL && !env.ADMIN_PASSWORD) || (!env.ADMIN_EMAIL && env.ADMIN_PASSWORD)) {
  console.error('Invalid environment configuration:');
  console.error('   - Set both ADMIN_EMAIL and ADMIN_PASSWORD (or neither) for first-boot admin creation.');
  process.exit(1);
}
if (env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length < 8) {
  console.error('Invalid environment configuration:');
  console.error('   - ADMIN_PASSWORD must be at least 8 characters.');
  process.exit(1);
}

if ((env.BOOTSTRAP_DEVICE_ID && !env.BOOTSTRAP_DEVICE_API_KEY) || (!env.BOOTSTRAP_DEVICE_ID && env.BOOTSTRAP_DEVICE_API_KEY)) {
  console.error('Invalid environment configuration:');
  console.error('   - Set both BOOTSTRAP_DEVICE_ID and BOOTSTRAP_DEVICE_API_KEY (or neither).');
  process.exit(1);
}

let hostname = '';
try {
  hostname = new URL(databaseUrl).hostname;
} catch (_err) {
  console.error('Invalid environment configuration:');
  console.error('   - DATABASE_URL is not a valid postgres:// connection string.');
  process.exit(1);
}

const isLocalHost = /^(localhost|127\.0\.0\.1|::1|\[::1\])$/.test(hostname);
const dbSsl =
  env.DB_SSL === 'true' ? true : env.DB_SSL === 'false' ? false : !isLocalHost;

const dbPoolMax = env.DB_POOL_MAX || (isProduction ? 3 : 10);

module.exports = {
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: env.PORT,
  clientUrl: env.CLIENT_URL,
  corsOrigins: env.CLIENT_URL.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databaseUrl,
  dbSsl,
  dbPoolMax,
  dbAutoMigrate: env.DB_AUTO_MIGRATE,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN,
  adminName: env.ADMIN_NAME || 'Farm Admin',
  adminEmail: env.ADMIN_EMAIL,
  adminPassword: env.ADMIN_PASSWORD,
  bootstrapDeviceId: env.BOOTSTRAP_DEVICE_ID,
  bootstrapDeviceApiKey: env.BOOTSTRAP_DEVICE_API_KEY || '',
  cronSecret: env.CRON_SECRET,
  sensorReadingTtlDays: env.SENSOR_READING_TTL_DAYS,
  notificationTtlDays: env.NOTIFICATION_TTL_DAYS,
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
