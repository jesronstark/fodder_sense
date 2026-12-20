'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, email: user.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !user.isActive) throw ApiError.unauthorized('Invalid email or password');

  const matches = await user.comparePassword(password);
  if (!matches) throw ApiError.unauthorized('Invalid email or password');

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  res.json({
    success: true,
    data: { token: signToken(user), user },
  });
});

/** Admin-only: create farmer/admin accounts. */
const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, preferredLanguage } = req.body;
  const existing = await User.findOne({ email });
  if (existing) throw ApiError.conflict('An account with this email already exists');

  const bcrypt = require('bcryptjs');
  const passwordHash = await bcrypt.hash(password, 10);
  const created = await User.create({
    name,
    email,
    passwordHash,
    role,
    phone,
    preferredLanguage,
  });

  res.status(201).json({
    success: true,
    data: { user: created },
    message: `${role === 'admin' ? 'Admin' : 'Farmer'} account created successfully`,
  });
});

const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

const updateProfile = asyncHandler(async (req, res) => {
  const allowed = ['name', 'phone', 'preferredLanguage', 'avatarUrl'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) req.user[key] = req.body[key];
  }
  await req.user.save();
  res.json({ success: true, data: { user: req.user }, message: 'Profile updated' });
});

const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash');
  const matches = await user.comparePassword(req.body.currentPassword);
  if (!matches) throw ApiError.badRequest('Current password is incorrect');

  const bcrypt = require('bcryptjs');
  user.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
  await user.save({ validateBeforeSave: false });

  res.json({ success: true, message: 'Password updated successfully' });
});

const listUsers = asyncHandler(async (_req, res) => {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ success: true, data: { users } });
});

const updateUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (id === req.user._id.toString() && req.body.isActive === false) {
    throw ApiError.badRequest('You cannot disable your own admin account');
  }

  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');

  const allowed = ['name', 'role', 'phone', 'isActive', 'preferredLanguage'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) user[key] = req.body[key];
  }
  await user.save();

  res.json({ success: true, data: { user }, message: 'User updated' });
});

module.exports = {
  login,
  register,
  me,
  updateProfile,
  changePassword,
  listUsers,
  updateUser,
};
