'use strict';

const router = require('express').Router();
const controller = require('../controllers/waterController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { waterQuerySchema, waterDailySchema } = require('../validators/schemas');

router.use(requireAuth);

router.get('/summary', controller.getSummary);
router.get('/daily', validate({ query: waterDailySchema }), controller.getDailyChart);
router.get('/records', validate({ query: waterQuerySchema }), controller.getHistory);
router.get('/export', validate({ query: waterQuerySchema }), controller.exportCsv);

module.exports = router;
