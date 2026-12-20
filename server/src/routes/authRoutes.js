'use strict';

const router = require('express').Router();
const controller = require('../controllers/authController');
const validate = require('../middleware/validate');
const { requireAuth, authorize } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiters');
const {
  loginSchema,
  registerSchema,
  updateProfileSchema,
  changePasswordSchema,
  updateUserSchema,
} = require('../validators/schemas');

router.post('/login', authLimiter, validate({ body: loginSchema }), controller.login);
router.post(
  '/register',
  authLimiter,
  requireAuth,
  authorize('admin'),
  validate({ body: registerSchema }),
  controller.register
);

router.get('/me', requireAuth, controller.me);
router.patch('/profile', requireAuth, validate({ body: updateProfileSchema }), controller.updateProfile);
router.post(
  '/change-password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  controller.changePassword
);

router.get('/users', requireAuth, authorize('admin'), controller.listUsers);
router.patch(
  '/users/:id',
  requireAuth,
  authorize('admin'),
  validate({ body: updateUserSchema }),
  controller.updateUser
);

module.exports = router;
