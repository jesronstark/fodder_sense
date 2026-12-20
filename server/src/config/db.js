'use strict';

const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');

let memoryServer = null;

/**
 * Connects to MongoDB. For a zero-setup local demo we can boot an in-memory
 * MongoDB (real mongod, ephemeral data) when USE_MEMORY_DB=true or when the
 * configured URI is unreachable in development and AUTO_MEMORY_FALLBACK=true.
 */
async function connectDB() {
  mongoose.set('strictQuery', true);

  if (env.useMemoryDb) {
    await startMemoryServer();
  } else {
    try {
      await mongoose.connect(env.mongoUri, {
        serverSelectionTimeoutMS: 4000,
        maxPoolSize: 20,
      });
    } catch (err) {
      const canFallback =
        !env.isProduction && env.autoMemoryFallback && !process.env.VITEST;
      if (!canFallback) {
        logger.error('MongoDB connection failed', { error: err.message });
        throw err;
      }
      logger.warn(
        `MongoDB not reachable at ${env.mongoUri}. Starting an ephemeral in-memory MongoDB for local development...`
      );
      await startMemoryServer();
    }
  }

  logger.info(`MongoDB connected (${mongoose.connection.name})`);

  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));

  return mongoose.connection;
}

async function startMemoryServer() {
  // Lazy require so production installs never need the dev dependency.
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create({
    instance: { dbName: 'fodder_sense' },
  });
  const uri = memoryServer.getUri('fodder_sense');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  logger.warn(
    'Using in-memory MongoDB (data is lost on restart). Set MONGODB_URI to MongoDB Atlas or a local mongod for persistence.'
  );
}

async function disconnectDB() {
  await mongoose.connection.close();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
