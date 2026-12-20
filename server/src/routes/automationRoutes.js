'use strict';

const router = require('express').Router();
const controller = require('../controllers/automationController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { pumpActionSchema, modeSchema, systemSchema } = require('../validators/schemas');

router.use(requireAuth);

router.get('/status', controller.getStatus);
router.get('/logs', controller.getLogs);
router.patch('/system', validate({ body: systemSchema }), controller.toggleSystem);
router.patch('/mode', validate({ body: modeSchema }), controller.setMode);
router.post('/pump', validate({ body: pumpActionSchema }), controller.controlPumpManual);

module.exports = router;
