'use strict';

const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

/** 404 for unknown API routes. */
function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Central error handler. Every response follows:
 * { success: false, message, code?, details?, stack? (development only) }
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Something went wrong';
  let code = err.code || null;
  let details = err.details || null;

  if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Please check the highlighted fields and try again.';
    code = 'VALIDATION_ERROR';
    details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((e) => e.message)
      .join(' ');
    code = 'VALIDATION_ERROR';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for ${err.path}`;
    code = 'INVALID_ID';
  } else if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `That ${field} is already in use.`;
    code = 'DUPLICATE_KEY';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Your session is invalid or has expired. Please sign in again.';
    code = 'UNAUTHORIZED';
  }

  if (statusCode >= 500) {
    logger.error('Unhandled API error', {
      method: req.method,
      url: req.originalUrl,
      error: err.message,
      stack: err.stack,
    });
    if (!message || message === 'Something went wrong') message = 'Server error. Please try again.';
  }

  const body = { success: false, message, code, details };
  if (process.env.NODE_ENV !== 'production' && statusCode >= 500) body.stack = err.stack;

  res.status(statusCode).json(body);
}

module.exports = { errorHandler, notFoundHandler };
