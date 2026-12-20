'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { one, many } = require('../config/db');
const { serializeUser, isUuid } = require('../utils/serialize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const row = await one('SELECT * FROM users WHERE email = $1', [String(email).trim().toLowerCase()]);
  if (!row || !row.is_active) throw ApiError.unauthorized('Invalid email or password');

  const matches = await bcrypt.compare(password, row.password_hash);
  if (!matches) throw ApiError.unauthorized('Invalid email or password');

  const updated = await one(
    'UPDATE users SET last_login_at = now() WHERE id = $1 RETURNING *',
    [row.id]
  );
  const user = serializeUser(updated);

  res.json({
    success: true,
    data: { token: signToken(user), user },
  });
});

/** Admin-only: create farmer/admin accounts. */
const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, preferredLanguage } = req.body;
  const normalizedEmail = String(email).trim().toLowerCase();

  const existing = await one('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing) throw ApiError.conflict('An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, 10);
  const row = await one(
    `INSERT INTO users (name, email, password_hash, role, phone, preferred_language)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [name, normalizedEmail, passwordHash, role, phone || '', preferredLanguage || 'en']
  );

  res.status(201).json({
    success: true,
    data: { user: serializeUser(row) },
    message: `${role === 'admin' ? 'Admin' : 'Farmer'} account created successfully`,
  });
});

const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

const updateProfile = asyncHandler(async (req, res) => {
  const current = req.user;
  const pick = (key) => (req.body[key] !== undefined ? req.body[key] : current[key]);

  const row = await one(
    `UPDATE users
        SET name = $2, phone = $3, preferred_language = $4, avatar_url = $5
      WHERE id = $1
      RETURNING *`,
    [current.id, pick('name'), pick('phone'), pick('preferredLanguage'), pick('avatarUrl')]
  );
  if (!row) throw ApiError.notFound('User not found');

  res.json({ success: true, data: { user: serializeUser(row) }, message: 'Profile updated' });
});

const changePassword = asyncHandler(async (req, res) => {
  const row = await one('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!row) throw ApiError.notFound('User not found');

  const matches = await bcrypt.compare(req.body.currentPassword, row.password_hash);
  if (!matches) throw ApiError.badRequest('Current password is incorrect');

  const passwordHash = await bcrypt.hash(req.body.newPassword, 10);
  await one('UPDATE users SET password_hash = $2 WHERE id = $1 RETURNING id', [
    req.user.id,
    passwordHash,
  ]);

  res.json({ success: true, message: 'Password updated successfully' });
});

const listUsers = asyncHandler(async (_req, res) => {
  const rows = await many('SELECT * FROM users ORDER BY created_at DESC');
  res.json({ success: true, data: { users: rows.map(serializeUser) } });
});

const updateUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) throw ApiError.notFound('User not found');
  if (id === req.user.id && req.body.isActive === false) {
    throw ApiError.badRequest('You cannot disable your own admin account');
  }

  const existing = await one('SELECT * FROM users WHERE id = $1', [id]);
  if (!existing) throw ApiError.notFound('User not found');

  const pick = (key, column) =>
    req.body[key] !== undefined ? req.body[key] : existing[column];

  const row = await one(
    `UPDATE users
        SET name = $2, role = $3, phone = $4, is_active = $5, preferred_language = $6
      WHERE id = $1
      RETURNING *`,
    [
      id,
      pick('name', 'name'),
      pick('role', 'role'),
      pick('phone', 'phone'),
      pick('isActive', 'is_active'),
      pick('preferredLanguage', 'preferred_language'),
    ]
  );

  res.json({ success: true, data: { user: serializeUser(row) }, message: 'User updated' });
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
