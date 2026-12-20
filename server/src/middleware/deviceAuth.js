'use strict';

const { Device } = require('../models');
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

  const device = await Device.findOne({ apiKeyHash: hashApiKey(apiKey) });
  if (!device) throw ApiError.unauthorized('Invalid device API key');

  req.device = device;
  return next();
});

module.exports = { requireDevice };
