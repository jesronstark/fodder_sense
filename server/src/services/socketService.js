'use strict';

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const logger = require('../utils/logger');

let io = null;

// In development, any localhost port is accepted (Vite picks the next free port
// when 5173 is busy). Production only trusts the configured CLIENT_URL origins.
const LOCALHOST_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (env.corsOrigins.includes(origin)) return true;
  return !env.isProduction && LOCALHOST_ORIGIN.test(origin);
}

/**
 * Attaches Socket.io to the HTTP server. Only authenticated users may connect;
 * the JWT is passed in the handshake auth payload.
 */
function initSocket(server) {
  io = new Server(server, {
    cors: {
      origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
      credentials: true,
    },
    pingTimeout: 30000,
  });

  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace('Bearer ', '');
      if (!token) return next(new Error('Authentication required'));
      const payload = jwt.verify(token, env.jwtSecret);
      socket.user = { id: payload.sub, role: payload.role, email: payload.email };
      return next();
    } catch (_err) {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join('farm');
    logger.debug('Socket connected', { userId: socket.user?.id });
    socket.emit('socket:ready', { connectedAt: new Date().toISOString() });
    socket.on('disconnect', () => logger.debug('Socket disconnected', { userId: socket.user?.id }));
  });

  return io;
}

/** Broadcast to every authenticated dashboard client. */
function emit(event, payload) {
  if (!io) return;
  io.to('farm').emit(event, payload);
}

function getIO() {
  return io;
}

module.exports = { initSocket, emit, getIO };
