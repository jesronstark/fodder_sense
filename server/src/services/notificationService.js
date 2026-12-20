'use strict';

const { Notification } = require('../models');
const socketService = require('./socketService');
const emailService = require('./emailService');
const logger = require('../utils/logger');

/** In-memory cooldowns prevent alert storms from high-frequency sensor ticks. */
const cooldowns = new Map();

async function getCounts() {
  const [total, unread, critical] = await Promise.all([
    Notification.countDocuments(),
    Notification.countDocuments({ read: false }),
    Notification.countDocuments({ read: false, severity: 'critical' }),
  ]);
  return { total, unread, critical };
}

/**
 * Creates an alert, broadcasts it live and (optionally) sends an email.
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

  const notification = await Notification.create({
    type,
    severity,
    title,
    message,
    metadata,
  });

  const counts = await getCounts();
  socketService.emit('notification:new', { notification, counts });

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

module.exports = { createNotification, getCounts, resetCooldown };
