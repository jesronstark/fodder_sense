'use strict';

const { WaterUsage, Settings } = require('../models');
const { toDateKey, addDays } = require('../utils/date');
const socketService = require('./socketService');

async function getSettings() {
  return Settings.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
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
  const existing = await WaterUsage.findOne({ date: dateKey });
  const baseline =
    existing?.baselineLiters || settings.waterConfig?.traditionalBaselineLitersPerDay || 50;

  const avg = (oldVal, newVal) => {
    if (newVal === null || newVal === undefined) return oldVal ?? null;
    if (oldVal === null || oldVal === undefined) return Number(Number(newVal).toFixed(1));
    return Number(((oldVal + Number(newVal)) / 2).toFixed(1));
  };

  const updated = await WaterUsage.findOneAndUpdate(
    { date: dateKey },
    {
      $set: {
        litersUsed: Number(((existing?.litersUsed || 0) + Number(liters || 0)).toFixed(2)),
        baselineLiters: baseline,
        pumpRunCount: (existing?.pumpRunCount || 0) + 1,
        totalPumpSeconds: (existing?.totalPumpSeconds || 0) + Math.round(durationSeconds || 0),
        avgTemp: avg(existing?.avgTemp, temperature),
        avgHumidity: avg(existing?.avgHumidity, humidity),
        source: existing?.source === 'measured' ? 'measured' : source,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  socketService.emit('water:updated', updated);
  return updated;
}

async function getWaterSummary() {
  const settings = await getSettings();
  const baselinePerDay = settings.waterConfig?.traditionalBaselineLitersPerDay || 50;
  const allDays = await WaterUsage.find().sort({ date: 1 }).lean();

  const todayKey = toDateKey(new Date());
  const weekCutoff = toDateKey(addDays(new Date(), -6));
  const monthCutoff = toDateKey(addDays(new Date(), -29));

  const sumBucket = (rows) => {
    const used = rows.reduce((acc, r) => acc + (r.litersUsed || 0), 0);
    const baseline = rows.reduce((acc, r) => acc + (r.baselineLiters || 0), 0);
    const saved = Math.max(0, baseline - used);
    const pct = baseline > 0 ? ((baseline - used) / baseline) * 100 : 0;
    const runs = rows.reduce((acc, r) => acc + (r.pumpRunCount || 0), 0);
    const seconds = rows.reduce((acc, r) => acc + (r.totalPumpSeconds || 0), 0);
    return {
      litersUsed: Number(used.toFixed(2)),
      baselineLiters: Number(baseline.toFixed(2)),
      litersSaved: Number(saved.toFixed(2)),
      savingsPercent: Number(pct.toFixed(1)),
      pumpRunCount: runs,
      totalPumpSeconds: seconds,
      days: rows.length,
    };
  };

  const todayRows = allDays.filter((r) => r.date === todayKey);
  const weekRows = allDays.filter((r) => r.date >= weekCutoff);
  const monthRows = allDays.filter((r) => r.date >= monthCutoff);

  return {
    today: sumBucket(
      todayRows.length
        ? todayRows
        : [{ litersUsed: 0, baselineLiters: baselinePerDay, pumpRunCount: 0, totalPumpSeconds: 0 }]
    ),
    week: sumBucket(weekRows),
    month: sumBucket(monthRows),
    allTime: sumBucket(allDays),
    baselineLitersPerDay: baselinePerDay,
    pumpFlowRateLitersPerMinute: settings.waterConfig?.pumpFlowRateLitersPerMinute || 2.4,
  };
}

/** Last N calendar days, ascending, with zero-filled gaps for a smooth chart. */
async function getDailySeries(days = 14) {
  const safeDays = Math.min(90, Math.max(1, Number(days) || 14));
  const startKey = toDateKey(addDays(new Date(), -(safeDays - 1)));
  const rows = await WaterUsage.find({ date: { $gte: startKey } }).sort({ date: 1 }).lean();
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const series = [];
  for (let i = safeDays - 1; i >= 0; i--) {
    const date = toDateKey(addDays(new Date(), -i));
    const row = byDate.get(date);
    series.push({
      date,
      litersUsed: row?.litersUsed || 0,
      baselineLiters: row?.baselineLiters || 0,
      pumpRunCount: row?.pumpRunCount || 0,
      savingsPercent: row?.savingsPercent ?? 0,
    });
  }
  return series;
}

async function getHistory({ startDate, endDate, search, page = 1, limit = 10 }) {
  const query = {};
  if (startDate || endDate) {
    query.date = {};
    if (startDate) query.date.$gte = startDate;
    if (endDate) query.date.$lte = endDate;
  }
  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$or = [{ date: new RegExp(safe, 'i') }, { source: new RegExp(safe, 'i') }];
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const [records, total] = await Promise.all([
    WaterUsage.find(query)
      .sort({ date: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    WaterUsage.countDocuments(query),
  ]);

  return {
    records,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
}

/** Keeps historical savings consistent when the baseline changes. */
async function recalculateBaselines(newBaseline) {
  return WaterUsage.updateMany({}, { $set: { baselineLiters: newBaseline } });
}

module.exports = {
  recordPumpWater,
  getWaterSummary,
  getDailySeries,
  getHistory,
  recalculateBaselines,
  getSettings,
};
