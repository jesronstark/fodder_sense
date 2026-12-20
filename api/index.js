'use strict';

/**
 * Vercel serverless entry point.
 * vercel.json rewrites every request to this function; the Express app then
 * serves /api/* and the built React dashboard from client/dist.
 */
module.exports = require('../server/src/app');
