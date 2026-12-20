'use strict';

/**
 * Applies supabase/schema.sql to DATABASE_URL and runs the optional first-boot
 * bootstrap (ADMIN_EMAIL/ADMIN_PASSWORD, BOOTSTRAP_DEVICE_ID/API_KEY).
 *
 * Usage (from repo root or server/):
 *   npm run db:push
 */

const env = require('../src/config/env');
const { checkConnection, closePool } = require('../src/config/db');
const { runBootstrap } = require('../src/bootstrap');
const logger = require('../src/utils/logger');

async function main() {
  const reachable = await checkConnection();
  if (!reachable) {
    throw new Error('Unable to reach Postgres at DATABASE_URL.');
  }

  await runBootstrap();
  logger.info('Database is ready (schema applied).', {
    database: env.databaseUrl.replace(/:\/\/[^@]*@/, '://***@'),
  });
}

main()
  .catch((err) => {
    logger.error('Database setup failed', { error: err.message });
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
