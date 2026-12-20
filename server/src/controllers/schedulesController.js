'use strict';

const { Schedule } = require('../models');
const socketService = require('../services/socketService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const listSchedules = asyncHandler(async (_req, res) => {
  const schedules = await Schedule.find().sort({ time: 1, createdAt: 1 });
  res.json({ success: true, data: { schedules } });
});

const createSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.create({ ...req.body, createdBy: req.user._id });
  socketService.emit('schedule:updated', { action: 'created', schedule });
  res.status(201).json({
    success: true,
    data: { schedule },
    message: `Schedule "${schedule.name}" created`,
  });
});

const updateSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findById(req.params.id);
  if (!schedule) throw ApiError.notFound('Schedule not found');

  const allowed = ['name', 'time', 'durationSeconds', 'daysOfWeek', 'enabled', 'adaptiveEnabled', 'notes'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) schedule[key] = req.body[key];
  }
  await schedule.save();

  socketService.emit('schedule:updated', { action: 'updated', schedule });
  res.json({ success: true, data: { schedule }, message: 'Schedule updated' });
});

const deleteSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findByIdAndDelete(req.params.id);
  if (!schedule) throw ApiError.notFound('Schedule not found');
  socketService.emit('schedule:updated', { action: 'deleted', scheduleId: req.params.id });
  res.json({ success: true, data: { id: req.params.id }, message: 'Schedule deleted' });
});

module.exports = { listSchedules, createSchedule, updateSchedule, deleteSchedule };
