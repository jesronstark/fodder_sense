'use strict';

const router = require('express').Router();
const controller = require('../controllers/notificationsController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { notificationQuerySchema } = require('../validators/schemas');

router.use(requireAuth);

router.get('/', validate({ query: notificationQuerySchema }), controller.listNotifications);
router.patch('/read-all', controller.markAllAsRead);
router.patch('/:id/read', controller.markAsRead);
router.delete('/:id', controller.deleteOne);
router.delete('/', controller.clearAll);

module.exports = router;
