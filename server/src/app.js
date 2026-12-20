'use strict';

const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { checkConnection } = require('./config/db');
const { ensureReadyMiddleware } = require('./bootstrap');
const routes = require('./routes');
const { apiLimiter } = require('./middleware/rateLimiters');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // The same Express app also serves the built React dashboard in
    // production, so CSP must be explicit instead of helmet's API-only default.
    contentSecurityPolicy: env.isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'"],
            frameSrc: ["'self'"],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
          },
        }
      : false,
  })
);

const configuredOrigins = new Set(env.corsOrigins);

/**
 * CORS:
 *  - requests without an Origin header (IoT devices, curl, same-origin GET) pass
 *  - origins explicitly listed in CLIENT_URL pass
 *  - the dashboard's own origin (same host as this deployment) passes
 *  - localhost origins pass outside production for local dev
 */
app.use((req, res, next) => {
  const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const vercelHost = String(process.env.VERCEL_URL || '').trim().toLowerCase();

  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (configuredOrigins.has(origin)) return callback(null, true);
      try {
        const originHost = new URL(origin).host.toLowerCase();
        if (requestHost && originHost === requestHost) return callback(null, true);
        if (vercelHost && originHost === vercelHost) return callback(null, true);
      } catch (_err) {
        return callback(null, false);
      }
      if (
        !env.isProduction &&
        /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })(req, res, next);
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

if (!env.isTest) {
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
}

app.get('/api/health', async (_req, res) => {
  const dbOk = await checkConnection();
  res.status(dbOk ? 200 : 503).json({
    success: true,
    data: {
      status: dbOk ? 'ok' : 'degraded',
      service: 'fodder-sense-api',
      database: dbOk ? 'connected' : 'disconnected',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

app.get('/api', (_req, res) => {
  res.json({
    success: true,
    message: 'Fodder Sense API',
    version: '1.0.0',
    docs: 'See docs/API.md and postman/Fodder-Sense.postman_collection.json',
  });
});

// Every API route (except health) ensures the Supabase/Postgres schema exists
// and applies first-boot bootstrap (env-based admin/device, when empty).
app.use('/api', ensureReadyMiddleware(), apiLimiter, routes);

// Single-service deployment: serve the built React app from the same function.
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(
    express.static(clientDist, {
      index: false,
      maxAge: env.isProduction ? '1h' : 0,
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
