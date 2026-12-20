'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { applyJsonOptions } = require('./plugins');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'farmer'], default: 'farmer', index: true },
    phone: { type: String, default: '', maxlength: 30 },
    preferredLanguage: { type: String, enum: ['en', 'ta'], default: 'en' },
    avatarUrl: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

applyJsonOptions(userSchema);

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.passwordHash);
};

module.exports = mongoose.model('User', userSchema);
