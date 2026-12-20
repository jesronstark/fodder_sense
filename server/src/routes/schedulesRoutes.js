'use strict';

const router = require('express').Router();
const controller = require('../controllers/schedulesController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { scheduleCreateSchema, scheduleUpdateSchema } = require('../validators/schemas');

router.use(requireAuth);

router.get('/', controller.listSchedules);
router.post('/', validate({ body: scheduleCreateSchema }), controller.createSchedule);
router.patch('/:id', validate({ body: scheduleUpdateSchema }), controller.updateSchedule);
router.delete('/:id', controller.deleteSchedule);

module.exports = router;
