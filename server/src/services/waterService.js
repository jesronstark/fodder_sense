'use strict';

const { one, many, query } = require('../config/db');
const { toDateKey, addDays } = require('../utils/date');
const { round, serializeWaterUsage } = require('../utils/serialize');
const { getSettings } = require('./settingsService');

function buildBucket({ used, baseline, runs, seconds, days }) {
  const saved = Math.max(0, baseline - used);
  const pct = baseline > 0 ? ((baseline - used) / baseline) * 100 : 0;
  return {
    litersUsed: round(used, 2),
    baselineLiters: round(baseline, 2),
    litersSaved: round(saved, 2),
    savingsPercent: round(pct, 1),
    pumpRunCount: runs,
    totalPumpSeconds: seconds,
    days,
  };
}

/**
 * Adds pump water usage to the current day's aggregate.
 * Called whenever the pump stops and actual runtime is known.
 */
async function recordPumpWater({
  liters,
  durationSeconds,
  temperature = null,
  humidity = null,
  source = 'measured',
  date = new Date(),
}) {
  if (!liters && !durationSeconds) return null;
  const settings = await getSettings();
  const dateKey = toDateKey(date);
  const baseline = settings.waterConfig?.traditionalBaselineLitersPerDay || 50;

  const row = await one(
    `INSERT INTO water_usage
       (date, liters_used, baseline_liters, pump_run_count, total_pump_seconds, avg_temp, avg_humidity, source)
     VALUES ($1, $2, $3, 1, $4, $5, $6, $7)
     ON CONFLICT (date) DO UPDATE SET
       liters_used = water_usage.liters_used + EXCLUDED.liters_used,
       pump_run_count = water_usage.pump_run_count + 1,
       total_pump_seconds = water_usage.total_pump_seconds + EXCLUDED.total_pump_seconds,
       avg_temp = CASE
         WHEN EXCLUDED.avg_temp IS NULL THEN water_usage.avg_temp
         WHEN water_usage.avg_temp IS NULL THEN EXCLUDED.avg_temp
         ELSE round(((water_usage.avg_temp + EXCLUDED.avg_temp) / 2.0)::numeric, 1)::double precision
       END,
       avg_humidity = CASE
         WHEN EXCLUDED.avg_humidity IS NULL THEN water_usage.avg_humidity
         WHEN water_usage.avg_humidity IS NULL THEN EXCLUDED.avg_humidity
         ELSE round(((water_usage.avg_humidity + EXCLUDED.avg_humidity) / 2.0)::numeric, 1)::double precision
       END,
       source = CASE WHEN water_usage.source = 'measured' THEN 'measured' ELSE EXCLUDED.source END
     RETURNING *`,
    [
      dateKey,
      round(Number(liters || 0), 2),
      baseline,
      Math.round(Number(durationSeconds || 0)),
      temperature === undefined ? null : temperature,
      humidity === undefined ? null : humidity,
      source,
    ]
  );

  return serializeWaterUsage(row);
}

async function getWaterSummary() {
  const settings = await getSettings();
  const baselinePerDay = settings.waterConfig?.traditionalBaselineLitersPerDay || 50;

  const todayKey = toDateKey(new Date());
  const weekCutoff = toDateKey(addDays(new Date(), -6));
  const monthCutoff = toDateKey(addDays(new Date(), -29));

  const row = await one(
    `SELECT
       COALESCE(SUM(liters_used) FILTER (WHERE date = $1), 0)::double precision AS today_used,
       COALESCE(SUM(baseline_liters) FILTER (WHERE date = $1), 0)::double precision AS today_baseline,
       COALESCE(SUM(pump_run_count) FILTER (WHERE date = $1), 0)::int AS today_runs,
       COALESCE(SUM(total_pump_seconds) FILTER (WHERE date = $1), 0)::int AS today_seconds,
       COUNT(*) FILTER (WHERE date = $1)::int AS today_days,

       COALESCE(SUM(liters_used) FILTER (WHERE date >= $2), 0)::double precision AS week_used,
       COALESCE(SUM(baseline_liters) FILTER (WHERE date >= $2), 0)::double precision AS week_baseline,
       COALESCE(SUM(pump_run_count) FILTER (WHERE date >= $2), 0)::int AS week_runs,
       COALESCE(SUM(total_pump_seconds) FILTER (WHERE date >= $2), 0)::int AS week_seconds,
       COUNT(*) FILTER (WHERE date >= $2)::int AS week_days,

       COALESCE(SUM(liters_used) FILTER (WHERE date >= $3), 0)::double precision AS month_used,
       COALESCE(SUM(baseline_liters) FILTER (WHERE date >= $3), 0)::double precision AS month_baseline,
       COALESCE(SUM(pump_run_count) FILTER (WHERE date >= $3), 0)::int AS month_runs,
       COALESCE(SUM(total_pump_seconds) FILTER (WHERE date >= $3), 0)::int AS month_seconds,
       COUNT(*) FILTER (WHERE date >= $3)::int AS month_days,

       COALESCE(SUM(liters_used), 0)::double precision AS all_used,
       COALESCE(SUM(baseline_liters), 0)::double precision AS all_baseline,
       COALESCE(SUM(pump_run_count), 0)::int AS all_runs,
       COALESCE(SUM(total_pump_seconds), 0)::int AS all_seconds,
       COUNT(*)::int AS all_days
     FROM water_usage`,
    [todayKey, weekCutoff, monthCutoff]
  );

  const today =
    row.today_days > 0
      ? buildBucket({
          used: row.today_used,
          baseline: row.today_baseline,
          runs: row.today_runs,
          seconds: row.today_seconds,
          days: row.today_days,
        })
      : buildBucket({ used: 0, baseline: baselinePerDay, runs: 0, seconds: 0, days: 0 });

  return {
    today,
    week: buildBucket({
      used: row.week_used,
      baseline: row.week_baseline,
      runs: row.week_runs,
      seconds: row.week_seconds,
      days: row.week_days,
    }),
    month: buildBucket({
      used: row.month_used,
      baseline: row.month_baseline,
      runs: row.month_runs,
      seconds: row.month_seconds,
      days: row.month_days,
    }),
    allTime: buildBucket({
      used: row.all_used,
      baseline: row.all_baseline,
      runs: row.all_runs,
      seconds: row.all_seconds,
      days: row.all_days,
    }),
    baselineLitersPerDay: baselinePerDay,
    pumpFlowRateLitersPerMinute: settings.waterConfig?.pumpFlowRateLitersPerMinute || 2.4,
  };
}

/** Last N calendar days, ascending, with zero-filled gaps for a smooth chart. */
async function getDailySeries(days = 14) {
  const safeDays = Math.min(90, Math.max(1, Number(days) || 14));
  const startKey = toDateKey(addDays(new Date(), -(safeDays - 1)));
  const rows = await many('SELECT * FROM water_usage WHERE date >= $1 ORDER BY date ASC', [
    startKey,
  ]);
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const series = [];
  for (let i = safeDays - 1; i >= 0; i--) {
    const date = toDateKey(addDays(new Date(), -i));
    const row = byDate.get(date);
    const usage = row ? serializeWaterUsage(row) : null;
    series.push({
      date,
      litersUsed: usage?.litersUsed || 0,
      baselineLiters: usage?.baselineLiters || 0,
      pumpRunCount: usage?.pumpRunCount || 0,
      savingsPercent: usage?.savingsPercent ?? 0,
    });
  }
  return series;
}

async function getHistory({ startDate, endDate, search, page = 1, limit = 10 } = {}) {
  const conditions = [];
  const params = [];

  if (startDate) {
    params.push(startDate);
    conditions.push(`date >= $${params.length}`);
  }
  if (endDate) {
    params.push(endDate);
    conditions.push(`date <= $${params.length}`);
  }
  if (search) {
    params.push(`%${String(search).replace(/[\\%_]/g, '\\$&')}%`);
    const p = `$${params.length}`;
    conditions.push(`(date ILIKE ${p} ESCAPE '\\' OR source ILIKE ${p} ESCAPE '\\')`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));

  const countRow = await one(`SELECT count(*)::int AS total FROM water_usage ${where}`, params);
  const total = countRow?.total || 0;

  const rows = await many(
    `SELECT * FROM water_usage ${where} ORDER BY date DESC LIMIT $${params.length + 1} OFFSET $${
      params.length + 2
    }`,
    [...params, safeLimit, (safePage - 1) * safeLimit]
  );

  return {
    records: rows.map(serializeWaterUsage),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
}

/** Keeps historical savings consistent when the baseline changes. */
async function recalculateBaselines(newBaseline) {
  const result = await query(
    'UPDATE water_usage SET baseline_liters = $1 WHERE baseline_liters IS DISTINCT FROM $1',
    [newBaseline]
  );
  return result.rowCount || 0;
}

/** Deletes raw readings older than the retention window. Returns rows removed. */
async function pruneOldReadings(days) {
  const result = await query(
    `DELETE FROM sensor_readings WHERE recorded_at < now() - ($1::int * interval '1 day')`,
    [days]
  );
  return result.rowCount || 0;
}

module.exports = {
  recordPumpWater,
  getWaterSummary,
  getDailySeries,
  getHistory,
  recalculateBaselines,
  pruneOldReadings,
};
