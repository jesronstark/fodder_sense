'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { one } = require('../config/db');
const { serializeUser, isUuid } = require('../utils/serialize');
const { safeEqual } = require('../utils/crypto');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/** Requires a valid Bearer token and loads the active user onto req.user. */
const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw ApiError.unauthorized('Please sign in to continue');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (_err) {
    throw ApiError.unauthorized('Your session has expired. Please sign in again.');
  }

  if (!isUuid(payload.sub)) throw ApiError.unauthorized('Account not found or disabled');

  const row = await one('SELECT * FROM users WHERE id = $1', [payload.sub]);
  if (!row || !row.is_active) {
    throw ApiError.unauthorized('Account not found or disabled');
  }

  req.user = serializeUser(row);
  return next();
});

/** Role gate, e.g. authorize('admin'). */
function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden('Only an administrator can perform this action'));
    }
    return next();
  };
}

/**
 * Allows either an admin JWT or the shared CRON_SECRET (Vercel Cron sends it
 * as `Authorization: Bearer <CRON_SECRET>`).
 */
function requireCronOrAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (token && env.cronSecret && token.length === env.cronSecret.length && safeEqual(token, env.cronSecret)) {
    return next();
  }

  return requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (req.user?.role !== 'admin') {
      return next(ApiError.forbidden('Only an administrator can perform this action'));
    }
    return next();
  });
}

module.exports = { requireAuth, authorize, requireCronOrAdmin };
