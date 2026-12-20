'use strict';

/**
 * Local / self-hosted HTTP server.
 *
 * Production runs the same Express app as a Vercel serverless function
 * (see api/index.js). There are no background intervals, no Socket.io server
 * and no seed data here: automation runs on device heartbeats and an optional
 * cron endpoint.
 */

const http = require('http');
const env = require('./config/env');
const app = require('./app');
const { ensureReady } = require('./bootstrap');
const { checkConnection, closePool } = require('./config/db');
const logger = require('./utils/logger');

async function start() {
  const reachable = await checkConnection();
  if (!reachable) {
    throw new Error(
      'Unable to reach Postgres at DATABASE_URL. Check the connection string and that the database is running.'
    );
  }

  await ensureReady();

  const server = http.createServer(app);
  server.listen(env.port, '0.0.0.0', () => {
    logger.info(`Fodder Sense API listening on http://localhost:${env.port}`);
    logger.info(`Environment: ${env.nodeEnv}`);
    if (env.corsOrigins.length) {
      logger.info(`Allowed client origin(s): ${env.corsOrigins.join(', ')}`);
    }
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received — shutting down gracefully`);
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', { error: String(reason) });
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { error: err.message, stack: err.stack });
    shutdown('uncaughtException');
  });

  return server;
}

start().catch((err) => {
  logger.error('Failed to start Fodder Sense API', { error: err.message, stack: err.stack });
  process.exit(1);
});
