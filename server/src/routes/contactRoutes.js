'use strict';

const router = require('express').Router();
const controller = require('../controllers/contactController');
const validate = require('../middleware/validate');
const { requireAuth, authorize } = require('../middleware/auth');
const { contactLimiter } = require('../middleware/rateLimiters');
const { contactSchema } = require('../validators/schemas');

router.post('/', contactLimiter, validate({ body: contactSchema }), controller.submitContact);
router.get('/', requireAuth, authorize('admin'), controller.listContacts);
router.patch('/:id/read', requireAuth, authorize('admin'), controller.markContactRead);

module.exports = router;
