'use strict';

const { Notification } = require('../models');
const notificationService = require('../services/notificationService');
const socketService = require('../services/socketService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, type, severity, unreadOnly } = req.query;
  const query = {};
  if (type) query.type = type;
  if (severity) query.severity = severity;
  if (unreadOnly === 'true') query.read = false;

  const [notifications, total, counts] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Notification.countDocuments(query),
    notificationService.getCounts(),
  ]);

  res.json({
    success: true,
    data: {
      data: notifications,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      counts,
    },
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findById(req.params.id);
  if (!notification) throw ApiError.notFound('Notification not found');
  if (!notification.read) {
    notification.read = true;
    notification.readAt = new Date();
    await notification.save();
  }
  const counts = await notificationService.getCounts();
  socketService.emit('notification:counts', counts);
  res.json({ success: true, data: { notification, counts } });
});

const markAllAsRead = asyncHandler(async (_req, res) => {
  await Notification.updateMany({ read: false }, { $set: { read: true, readAt: new Date() } });
  const counts = await notificationService.getCounts();
  socketService.emit('notification:counts', counts);
  res.json({ success: true, data: { counts }, message: 'All notifications marked as read' });
});

const deleteOne = asyncHandler(async (req, res) => {
  const deleted = await Notification.findByIdAndDelete(req.params.id);
  if (!deleted) throw ApiError.notFound('Notification not found');
  const counts = await notificationService.getCounts();
  socketService.emit('notification:counts', counts);
  res.json({ success: true, data: { counts }, message: 'Notification removed' });
});

const clearAll = asyncHandler(async (_req, res) => {
  await Notification.deleteMany({});
  const counts = await notificationService.getCounts();
  socketService.emit('notification:counts', counts);
  res.json({ success: true, data: { counts }, message: 'All notifications cleared' });
});

module.exports = { listNotifications, markAsRead, markAllAsRead, deleteOne, clearAll };
