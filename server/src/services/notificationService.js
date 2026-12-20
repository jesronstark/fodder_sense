'use strict';

const { one, query } = require('../config/db');
const { camelizeRow } = require('../utils/serialize');
const emailService = require('./emailService');
const logger = require('../utils/logger');

/**
 * In-memory cooldowns prevent alert storms from high-frequency sensor
 * ingestion. They are best-effort per serverless instance; the database
 * remains the source of truth for alerts.
 */
const cooldowns = new Map();

async function getCounts() {
  const row = await one(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE NOT read)::int AS unread,
            count(*) FILTER (WHERE NOT read AND severity = 'critical')::int AS critical
       FROM notifications`
  );
  return {
    total: row?.total || 0,
    unread: row?.unread || 0,
    critical: row?.critical || 0,
  };
}

/**
 * Creates an alert and (optionally) sends an email for warning/critical ones.
 * Returns null when suppressed by a cooldown.
 */
async function createNotification({
  type,
  severity = 'info',
  title,
  message,
  metadata = {},
  cooldownKey = null,
  cooldownMs = 0,
  email = true,
}) {
  if (cooldownKey && cooldownMs > 0) {
    const last = cooldowns.get(cooldownKey) || 0;
    if (Date.now() - last < cooldownMs) return null;
    cooldowns.set(cooldownKey, Date.now());
  }

  const row = await one(
    `INSERT INTO notifications (type, severity, title, message, metadata)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [type, severity, title, message, metadata]
  );
  const notification = camelizeRow(row);

  if (email && severity !== 'info') {
    emailService
      .sendAlertEmail({ subject: title, text: message })
      .catch((err) => logger.warn('Email alert error', { error: err.message }));
  }

  return notification;
}

function resetCooldown(key) {
  cooldowns.delete(key);
}

function resetAllCooldowns() {
  cooldowns.clear();
}

/** Deletes alerts older than the retention window. Returns rows removed. */
async function pruneOld(days) {
  const result = await query(
    `DELETE FROM notifications WHERE created_at < now() - ($1::int * interval '1 day')`,
    [days]
  );
  return result.rowCount || 0;
}

module.exports = { createNotification, getCounts, resetCooldown, resetAllCooldowns, pruneOld };
