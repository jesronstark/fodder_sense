'use strict';

const { one } = require('../config/db');
const { normalizeDevice } = require('../utils/serialize');
const { hashApiKey } = require('../utils/crypto');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Authenticates an IoT device via the x-api-key header.
 * Keys are stored as SHA-256 hashes, never in plain text.
 */
const requireDevice = asyncHandler(async (req, _res, next) => {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey) throw ApiError.unauthorized('Missing x-api-key header');

  const row = await one('SELECT * FROM devices WHERE api_key_hash = $1', [
    hashApiKey(String(apiKey)),
  ]);
  if (!row) throw ApiError.unauthorized('Invalid device API key');

  req.device = normalizeDevice(row);
  return next();
});

module.exports = { requireDevice };
