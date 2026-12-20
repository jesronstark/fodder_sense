'use strict';

const router = require('express').Router();
const controller = require('../controllers/cronController');
const { requireCronOrAdmin } = require('../middleware/auth');

// Accepts either the shared CRON_SECRET as a Bearer token (Vercel Cron sends
// `Authorization: Bearer $CRON_SECRET`) or an admin session token.
router.get('/', requireCronOrAdmin, controller.runMaintenance);
router.post('/', requireCronOrAdmin, controller.runMaintenance);
router.get('/cleanup', requireCronOrAdmin, controller.runMaintenance);
router.post('/cleanup', requireCronOrAdmin, controller.runMaintenance);

module.exports = router;
