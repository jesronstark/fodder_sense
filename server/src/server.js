'use strict';

const http = require('http');
const env = require('./config/env');
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const { initSocket } = require('./services/socketService');
const { startAutomationLoop, stopAutomationLoop } = require('./services/automationService');
const { startSimulatorLoop, stopSimulatorLoop } = require('./services/simulatorService');
const logger = require('./utils/logger');

async function bootstrap() {
  await connectDB();

  // Zero-setup first run: if the database is empty, seed realistic demo data.
  const { User } = require('./models');
  const userCount = await User.estimatedDocumentCount();
  if (userCount === 0) {
    logger.info('Empty database detected — seeding demo data...');
    const { seedDatabase } = require('../scripts/seed');
    await seedDatabase({ skipConnect: true, quiet: true });
  }

  const server = http.createServer(app);
  initSocket(server);

  startAutomationLoop();
  startSimulatorLoop();

  server.listen(env.port, '0.0.0.0', () => {
    logger.info(`Fodder Sense API listening on http://localhost:${env.port}`);
    logger.info(`Allowed client origin(s): ${env.corsOrigins.join(', ')}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received — shutting down gracefully`);
    stopAutomationLoop();
    stopSimulatorLoop();
    server.close(async () => {
      await disconnectDB();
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

bootstrap().catch((err) => {
  logger.error('Failed to start Fodder Sense API', { error: err.message, stack: err.stack });
  process.exit(1);
});
