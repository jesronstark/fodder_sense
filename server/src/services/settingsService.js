'use strict';

const { one } = require('../config/db');
const { normalizeSettings } = require('../utils/serialize');

/**
 * Returns the singleton settings row, creating it with database defaults if
 * it does not exist yet. Nested JSONB objects are merged with JS defaults.
 */
async function getSettings() {
  const row = await one(
    `INSERT INTO settings (key) VALUES ('global')
     ON CONFLICT (key) DO UPDATE SET key = EXCLUDED.key
     RETURNING *`
  );
  return normalizeSettings(row);
}

/**
 * Partially updates settings. Top-level fields are replaced, nested objects
 * (thresholds, waterConfig, alerts) are shallow-merged with current values.
 */
async function updateSettings(patch = {}, userId = null) {
  const current = await getSettings();

  const next = {
    farmName: patch.farmName !== undefined ? patch.farmName : current.farmName,
    farmLocation: patch.farmLocation !== undefined ? patch.farmLocation : current.farmLocation,
    systemEnabled:
      patch.systemEnabled !== undefined ? patch.systemEnabled : current.systemEnabled,
    pumpMode: patch.pumpMode !== undefined ? patch.pumpMode : current.pumpMode,
    thresholds: { ...current.thresholds, ...(patch.thresholds || {}) },
    waterConfig: { ...current.waterConfig, ...(patch.waterConfig || {}) },
    alerts: { ...current.alerts, ...(patch.alerts || {}) },
  };

  const row = await one(
    `UPDATE settings
        SET farm_name = $1,
            farm_location = $2,
            system_enabled = $3,
            pump_mode = $4,
            thresholds = $5,
            water_config = $6,
            alerts = $7,
            updated_by = COALESCE($8::uuid, updated_by)
      WHERE key = 'global'
      RETURNING *`,
    [
      next.farmName,
      next.farmLocation,
      next.systemEnabled,
      next.pumpMode,
      next.thresholds,
      next.waterConfig,
      next.alerts,
      userId || null,
    ]
  );
  return normalizeSettings(row);
}

module.exports = { getSettings, updateSettings };
