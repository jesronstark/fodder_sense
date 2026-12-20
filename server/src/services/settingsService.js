'use strict';

const { Settings } = require('../models');

/** Returns the singleton settings document, creating it with defaults if needed. */
async function getSettings() {
  return Settings.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function updateSettings(patch, userId = null) {
  await getSettings();
  return Settings.findOneAndUpdate(
    { key: 'global' },
    { $set: { ...patch, ...(userId ? { updatedBy: userId } : {}) } },
    { new: true, runValidators: true }
  );
}

module.exports = { getSettings, updateSettings };
