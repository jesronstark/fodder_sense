'use strict';

const { one, many, query } = require('../config/db');
const notificationService = require('../services/notificationService');
const { camelizeRow, isUuid } = require('../utils/serialize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, type, severity, unreadOnly } = req.query;

  const conditions = [];
  const params = [];
  if (type) {
    params.push(type);
    conditions.push(`type = $${params.length}`);
  }
  if (severity) {
    params.push(severity);
    conditions.push(`severity = $${params.length}`);
  }
  if (unreadOnly === 'true') conditions.push('NOT read');
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [totalRow, rows, counts] = await Promise.all([
    one(`SELECT count(*)::int AS total FROM notifications ${where}`, params),
    many(
      `SELECT * FROM notifications ${where} ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit]
    ),
    notificationService.getCounts(),
  ]);
  const total = totalRow?.total || 0;

  res.json({
    success: true,
    data: {
      data: rows.map(camelizeRow),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      counts,
    },
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  if (!isUuid(req.params.id)) throw ApiError.notFound('Notification not found');
  const existing = await one('SELECT * FROM notifications WHERE id = $1', [req.params.id]);
  if (!existing) throw ApiError.notFound('Notification not found');

  let row = existing;
  if (!existing.read) {
    row = await one(
      `UPDATE notifications SET read = true, read_at = now() WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
  }
  const counts = await notificationService.getCounts();
  res.json({ success: true, data: { notification: camelizeRow(row), counts } });
});

const markAllAsRead = asyncHandler(async (_req, res) => {
  await query(
    'UPDATE notifications SET read = true, read_at = now() WHERE NOT read'
  );
  const counts = await notificationService.getCounts();
  res.json({ success: true, data: { counts }, message: 'All notifications marked as read' });
});

const deleteOne = asyncHandler(async (req, res) => {
  if (!isUuid(req.params.id)) throw ApiError.notFound('Notification not found');
  const row = await one('DELETE FROM notifications WHERE id = $1 RETURNING id', [req.params.id]);
  if (!row) throw ApiError.notFound('Notification not found');
  const counts = await notificationService.getCounts();
  res.json({ success: true, data: { counts }, message: 'Notification removed' });
});

const clearAll = asyncHandler(async (_req, res) => {
  await query('DELETE FROM notifications');
  const counts = await notificationService.getCounts();
  res.json({ success: true, data: { counts }, message: 'All notifications cleared' });
});

module.exports = { listNotifications, markAsRead, markAllAsRead, deleteOne, clearAll };
