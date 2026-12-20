'use strict';

const router = require('express').Router();

router.use('/auth', require('./authRoutes'));
router.use('/sensors', require('./sensorsRoutes'));
router.use('/trays', require('./traysRoutes'));
router.use('/automation', require('./automationRoutes'));
router.use('/schedules', require('./schedulesRoutes'));
router.use('/water', require('./waterRoutes'));
router.use('/notifications', require('./notificationsRoutes'));
router.use('/settings', require('./settingsRoutes'));
router.use('/device', require('./deviceRoutes'));
router.use('/contact', require('./contactRoutes'));
router.use('/cron', require('./cronRoutes'));

module.exports = router;
