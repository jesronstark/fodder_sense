'use strict';

const crypto = require('crypto');

/** SHA-256 hash used to store device API keys (never store the raw key). */
function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(String(rawKey)).digest('hex');
}

function generateDeviceApiKey() {
  return `fs_live_${crypto.randomBytes(24).toString('hex')}`;
}

function generateCommandId() {
  return `cmd_${crypto.randomBytes(8).toString('hex')}`;
}

/** Constant-time comparison for hashed secrets. */
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = { hashApiKey, generateDeviceApiKey, generateCommandId, safeEqual };
