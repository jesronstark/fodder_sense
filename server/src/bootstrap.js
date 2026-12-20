'use strict';

const bcrypt = require('bcryptjs');
const env = require('./config/env');
const { ensureSchema, one } = require('./config/db');
const { hashApiKey } = require('./utils/crypto');
const ApiError = require('./utils/ApiError');
const logger = require('./utils/logger');

let readyPromise = null;

/**
 * Creates the first admin account from ADMIN_EMAIL / ADMIN_PASSWORD, but only
 * while the users table is completely empty. Nothing is created when the env
 * vars are omitted or any user already exists.
 */
async function bootstrapAdmin() {
  if (!env.adminEmail || !env.adminPassword) return null;

  const countRow = await one('SELECT count(*)::int AS count FROM users');
  if ((countRow?.count || 0) > 0) return null;

  const passwordHash = await bcrypt.hash(env.adminPassword, 10);
  const row = await one(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email`,
    [env.adminName, env.adminEmail.trim().toLowerCase(), passwordHash]
  );
  if (row) {
    logger.info('Bootstrapped first admin account from ADMIN_EMAIL', { email: row.email });
  }
  return row;
}

/**
 * Registers the first controller from BOOTSTRAP_DEVICE_ID /
 * BOOTSTRAP_DEVICE_API_KEY only while the devices table is empty.
 */
async function bootstrapDevice() {
  if (!env.bootstrapDeviceId || !env.bootstrapDeviceApiKey) return null;

  const countRow = await one('SELECT count(*)::int AS count FROM devices');
  if ((countRow?.count || 0) > 0) return null;

  const rawKey = env.bootstrapDeviceApiKey;
  const row = await one(
    `INSERT INTO devices
       (device_id, name, type, api_key_hash, api_key_prefix, firmware_version)
     VALUES ($1, 'Hydroponic Rack Controller', 'ESP32', $2, $3, '1.0.0')
     ON CONFLICT (device_id) DO NOTHING
     RETURNING device_id`,
    [
      env.bootstrapDeviceId.trim(),
      hashApiKey(rawKey),
      rawKey.slice(0, 12),
    ]
  );
  if (row) {
    logger.info('Bootstrapped controller device from BOOTSTRAP_DEVICE_ID', {
      deviceId: row.device_id,
    });
  }
  return row;
}

async function runBootstrap() {
  await ensureSchema();
  await bootstrapAdmin();
  await bootstrapDevice();
}

/** Memoised per serverless instance; resets automatically on failure. */
function ensureReady() {
  if (!readyPromise) {
    readyPromise = runBootstrap().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

/**
 * Express middleware: every API route except /api/health waits for the schema
 * and first-boot bootstrap. Keeps cold starts cheap by memoising the promise.
 */
function ensureReadyMiddleware() {
  return (req, _res, next) => {
    if (req.path === '/health' || req.path === '/') return next();
    ensureReady().then(
      () => next(),
      (err) => {
        logger.error('Database bootstrap failed', { error: err.message });
        next(
          new ApiError(
            503,
            'Database is not ready. Check DATABASE_URL and try again.',
            'DATABASE_UNAVAILABLE'
          )
        );
      }
    );
  };
}

module.exports = {
  ensureReady,
  ensureReadyMiddleware,
  bootstrapAdmin,
  bootstrapDevice,
  runBootstrap,
};
