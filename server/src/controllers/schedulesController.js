'use strict';

const { one, many } = require('../config/db');
const { camelizeRow, isUuid } = require('../utils/serialize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listSchedules = asyncHandler(async (_req, res) => {
  const rows = await many('SELECT * FROM schedules ORDER BY time ASC, created_at ASC');
  res.json({ success: true, data: { schedules: rows.map(camelizeRow) } });
});

const createSchedule = asyncHandler(async (req, res) => {
  const { name, time, durationSeconds, daysOfWeek, enabled, adaptiveEnabled, notes } = req.body;
  const row = await one(
    `INSERT INTO schedules
       (name, time, duration_seconds, days_of_week, enabled, adaptive_enabled, notes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      name,
      time,
      durationSeconds,
      daysOfWeek,
      enabled ?? true,
      adaptiveEnabled ?? true,
      notes || '',
      req.user.id,
    ]
  );
  const schedule = camelizeRow(row);

  res.status(201).json({
    success: true,
    data: { schedule },
    message: `Schedule "${schedule.name}" created`,
  });
});

const updateSchedule = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) throw ApiError.notFound('Schedule not found');

  const existing = await one('SELECT * FROM schedules WHERE id = $1', [id]);
  if (!existing) throw ApiError.notFound('Schedule not found');

  const columns = {
    name: 'name',
    time: 'time',
    durationSeconds: 'duration_seconds',
    daysOfWeek: 'days_of_week',
    enabled: 'enabled',
    adaptiveEnabled: 'adaptive_enabled',
    notes: 'notes',
  };
  const current = camelizeRow(existing);
  const assignments = [];
  const params = [id];
  for (const [key, column] of Object.entries(columns)) {
    if (req.body[key] !== undefined) {
      params.push(req.body[key]);
      assignments.push(`${column} = $${params.length}`);
    } else if (current[key] !== undefined) {
      // Keep parameter numbering predictable for the SET list.
      params.push(current[key]);
      assignments.push(`${column} = $${params.length}`);
    }
  }

  const row = await one(
    `UPDATE schedules SET ${assignments.join(', ')} WHERE id = $1 RETURNING *`,
    params
  );
  if (!row) throw ApiError.notFound('Schedule not found');

  res.json({ success: true, data: { schedule: camelizeRow(row) }, message: 'Schedule updated' });
});

const deleteSchedule = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) throw ApiError.notFound('Schedule not found');
  const row = await one('DELETE FROM schedules WHERE id = $1 RETURNING id', [id]);
  if (!row) throw ApiError.notFound('Schedule not found');
  res.json({ success: true, data: { id }, message: 'Schedule deleted' });
});

module.exports = { listSchedules, createSchedule, updateSchedule, deleteSchedule };
