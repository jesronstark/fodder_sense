'use strict';

const nodemailer = require('nodemailer');
const env = require('../config/env');
const logger = require('../utils/logger');

let transporter = null;

function isConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function getTransporter() {
  if (!isConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: { user: env.smtp.user, pass: env.smtp.pass },
    });
  }
  return transporter;
}

/**
 * Optional email alert hook. Configure SMTP_* and ALERT_EMAIL_TO in .env to enable.
 * Failures are logged, never thrown — alerts must not break sensor ingestion.
 */
async function sendAlertEmail({ subject, text }) {
  const to = env.smtp.to;
  if (!isConfigured() || !to) return false;
  try {
    const info = await getTransporter().sendMail({
      from: env.smtp.from,
      to,
      subject: `[Fodder Sense] ${subject}`,
      text,
    });
    logger.info('Alert email sent', { messageId: info.messageId });
    return true;
  } catch (err) {
    logger.warn('Alert email failed', { error: err.message });
    return false;
  }
}

module.exports = { isConfigured, sendAlertEmail };
