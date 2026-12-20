'use strict';

const router = require('express').Router();
const controller = require('../controllers/sensorsController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { historyQuerySchema, demoActionSchema } = require('../validators/schemas');

router.use(requireAuth);

router.get('/latest', controller.getLatest);
router.get('/history', validate({ query: historyQuerySchema }), controller.getHistory);
router.post('/demo-action', validate({ body: demoActionSchema }), controller.triggerDemoAction);

module.exports = router;
