'use strict';

const router = require('express').Router();
const controller = require('../controllers/sensorsController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { historyQuerySchema } = require('../validators/schemas');

router.use(requireAuth);

router.get('/latest', controller.getLatest);
router.get('/history', validate({ query: historyQuerySchema }), controller.getHistory);

module.exports = router;
