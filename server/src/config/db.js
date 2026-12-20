'use strict';

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const env = require('./env');
const logger = require('../utils/logger');

let pool = null;
let schemaPromise = null;

const SCHEMA_LOCK_ID = 7042119;

function createPool() {
  const instance = new Pool({
    connectionString: env.databaseUrl,
    ssl: env.dbSsl ? { rejectUnauthorized: false } : false,
    max: env.dbPoolMax,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
    allowExitOnIdle: true,
  });
  instance.on('error', (err) => {
    logger.warn('Postgres idle client error', { error: err.message });
  });
  return instance;
}

function getPool() {
  if (!pool) pool = createPool();
  return pool;
}

/** Run a parameterised SQL statement. Returns the full pg result. */
async function query(text, params = []) {
  return getPool().query(text, params);
}

/** First row or null. */
async function one(text, params = []) {
  const result = await query(text, params);
  return result.rows[0] || null;
}

/** All rows. */
async function many(text, params = []) {
  const result = await query(text, params);
  return result.rows;
}

/** Run `fn(client)` inside a BEGIN/COMMIT transaction. */
async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (_rollbackErr) {
      // Ignore rollback failures; the original error is more useful.
    }
    throw err;
  } finally {
    client.release();
  }
}

function findSchemaFile() {
  const candidates = [
    path.resolve(__dirname, '../../../supabase/schema.sql'),
    path.resolve(process.cwd(), 'supabase/schema.sql'),
    path.resolve(__dirname, '../../supabase/schema.sql'),
    path.resolve(__dirname, '../supabase/schema.sql'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

/**
 * Applies supabase/schema.sql when the tables do not exist yet.
 * Every statement in the schema is idempotent, and an advisory lock prevents
 * concurrent cold starts from racing each other.
 */
async function ensureSchema() {
  if (!env.dbAutoMigrate) return;
  if (schemaPromise) return schemaPromise;

  schemaPromise = (async () => {
    const existing = await one("select to_regclass('public.users') as reg");
    if (existing?.reg) return;

    const schemaFile = findSchemaFile();
    if (!schemaFile) {
      throw new Error(
        'Database schema is missing and supabase/schema.sql could not be found to create it.'
      );
    }
    const sql = fs.readFileSync(schemaFile, 'utf8');

    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [SCHEMA_LOCK_ID]);
      const check = await client.query("select to_regclass('public.users') as reg");
      if (!check.rows[0]?.reg) {
        await client.query(sql);
        logger.info('Applied Supabase/Postgres schema (supabase/schema.sql)');
      }
      await client.query('COMMIT');
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch (_rollbackErr) {
        // Ignore rollback failures.
      }
      throw err;
    } finally {
      client.release();
    }
  })().catch((err) => {
    schemaPromise = null;
    throw err;
  });

  return schemaPromise;
}

/** Lightweight connectivity probe for /api/health. */
async function checkConnection() {
  try {
    await query('select 1');
    return true;
  } catch (err) {
    logger.warn('Database health check failed', { error: err.message });
    return false;
  }
}

async function closePool() {
  const current = pool;
  pool = null;
  schemaPromise = null;
  if (current) await current.end();
}

module.exports = {
  getPool,
  query,
  one,
  many,
  withTransaction,
  ensureSchema,
  checkConnection,
  closePool,
  findSchemaFile,
};
