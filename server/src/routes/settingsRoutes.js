'use strict';

const router = require('express').Router();
const controller = require('../controllers/settingsController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { settingsUpdateSchema } = require('../validators/schemas');

router.use(requireAuth);

router.get('/', controller.getSettingsHandler);
router.patch('/', validate({ body: settingsUpdateSchema }), controller.updateSettingsHandler);

module.exports = router;
