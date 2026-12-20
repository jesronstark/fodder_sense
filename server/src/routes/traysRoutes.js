'use strict';

const router = require('express').Router();
const controller = require('../controllers/traysController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const {
  trayUpdateSchema,
  newCycleSchema,
  harvestSchema,
  cycleQuerySchema,
} = require('../validators/schemas');

router.use(requireAuth);

router.get('/', controller.getTrays);
router.get('/cycles', validate({ query: cycleQuerySchema }), controller.getCyclesHistory);
router.patch('/:trayNumber', validate({ body: trayUpdateSchema }), controller.updateTray);
router.post('/:trayNumber/new-cycle', validate({ body: newCycleSchema }), controller.startNewCycle);
router.post('/:trayNumber/harvest', validate({ body: harvestSchema }), controller.markHarvested);

module.exports = router;
