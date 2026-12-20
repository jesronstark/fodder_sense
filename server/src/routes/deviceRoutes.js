'use strict';

const router = require('express').Router();
const controller = require('../controllers/deviceController');
const validate = require('../middleware/validate');
const { requireAuth, authorize } = require('../middleware/auth');
const { requireDevice } = require('../middleware/deviceAuth');
const { deviceLimiter } = require('../middleware/rateLimiters');
const { deviceReadingSchema, registerDeviceSchema } = require('../validators/schemas');

// ----- IoT device endpoints (API-key auth) -----
router.post(
  '/readings',
  deviceLimiter,
  requireDevice,
  validate({ body: deviceReadingSchema }),
  controller.submitReading
);
router.get('/commands', deviceLimiter, requireDevice, controller.pollCommands);
router.post('/commands/:commandId/ack', deviceLimiter, requireDevice, controller.acknowledgeCommand);

// ----- Dashboard endpoints (JWT auth) -----
router.get('/status', requireAuth, controller.getDeviceStatus);
router.post(
  '/register',
  requireAuth,
  authorize('admin'),
  validate({ body: registerDeviceSchema }),
  controller.registerDevice
);
router.post(
  '/:deviceId/rotate-key',
  requireAuth,
  authorize('admin'),
  controller.rotateApiKey
);

module.exports = router;
