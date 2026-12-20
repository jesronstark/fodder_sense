'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const skip = () => env.isTest;

const standardOptions = {
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  handler: (_req, res) =>
    res.status(429).json({
      success: false,
      message: 'Too many requests. Please wait a moment and try again.',
      code: 'RATE_LIMITED',
    }),
};

/** Broad protection for every API route. */
const apiLimiter = rateLimit({
  ...standardOptions,
  windowMs: 15 * 60 * 1000,
  max: env.isProduction ? 600 : 3000,
});

/** Brute-force protection for login/registration. */
const authLimiter = rateLimit({
  ...standardOptions,
  windowMs: 15 * 60 * 1000,
  max: env.isProduction ? 20 : 500,
});

/** IoT devices poll frequently — allow a high but bounded rate. */
const deviceLimiter = rateLimit({
  ...standardOptions,
  windowMs: 60 * 1000,
  max: 240,
});

const contactLimiter = rateLimit({
  ...standardOptions,
  windowMs: 60 * 60 * 1000,
  max: 20,
});

module.exports = { apiLimiter, authLimiter, deviceLimiter, contactLimiter };
