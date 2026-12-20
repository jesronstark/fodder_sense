'use strict';

const waterService = require('../services/waterService');
const { buildCsv } = require('../utils/csv');
const asyncHandler = require('../utils/asyncHandler');

const getSummary = asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await waterService.getWaterSummary() });
});

const getDailyChart = asyncHandler(async (req, res) => {
  const days = await waterService.getDailySeries(req.query.days);
  res.json({ success: true, data: { days } });
});

const getHistory = asyncHandler(async (req, res) => {
  const paged = await waterService.getHistory(req.query);
  res.json({ success: true, data: paged });
});

const exportCsv = asyncHandler(async (req, res) => {
  const { records } = await waterService.getHistory({ ...req.query, page: 1, limit: 100 });

  const csv = buildCsv(
    [
      { key: 'date', label: 'Date' },
      { key: 'litersUsed', label: 'Fodder Sense Usage (L)' },
      { key: 'baselineLiters', label: 'Traditional Baseline (L)' },
      { key: 'litersSaved', label: 'Water Saved (L)' },
      { key: 'savingsPercent', label: 'Savings (%)' },
      { key: 'pumpRunCount', label: 'Pump Runs' },
      { key: 'totalPumpSeconds', label: 'Total Pump Runtime (s)' },
      { key: 'avgTemp', label: 'Avg Temp (C)' },
      { key: 'avgHumidity', label: 'Avg Humidity (%)' },
      { key: 'source', label: 'Data Source' },
    ],
    records.map((r) => r.toJSON())
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="fodder-sense-water-usage.csv"');
  res.send(csv);
});

module.exports = { getSummary, getDailyChart, getHistory, exportCsv };
