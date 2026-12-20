'use strict';

const { Tray, GrowthCycle, WaterUsage } = require('../models');
const { computeGrowthInfo, addDays, toDateKey } = require('../utils/date');
const socketService = require('../services/socketService');
const notificationService = require('../services/notificationService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function serializeTray(tray, activeCycle = null) {
  const growth =
    tray.status === 'active'
      ? computeGrowthInfo(tray.sowingDate, tray.cycleDays)
      : computeGrowthInfo(null, tray.cycleDays);
  return {
    ...tray.toJSON(),
    growth,
    activeCycle: activeCycle ? activeCycle.toJSON() : null,
  };
}

async function loadTray(trayNumber) {
  if (![1, 2].includes(trayNumber)) throw ApiError.badRequest('Tray number must be 1 or 2');
  const tray = await Tray.findOne({ trayNumber });
  if (!tray) throw ApiError.notFound(`Tray ${trayNumber} not found`);
  return tray;
}

const getTrays = asyncHandler(async (_req, res) => {
  const trays = await Tray.find().sort({ trayNumber: 1 });
  const cycleIds = trays.map((t) => t.currentCycleId).filter(Boolean);
  const cycles = await GrowthCycle.find({ _id: { $in: cycleIds } });
  const byId = new Map(cycles.map((c) => [c._id.toString(), c]));
  res.json({
    success: true,
    data: { trays: trays.map((t) => serializeTray(t, byId.get(t.currentCycleId?.toString()))) },
  });
});

const updateTray = asyncHandler(async (req, res) => {
  const trayNumber = Number(req.params.trayNumber);
  const tray = await loadTray(trayNumber);

  const { name, seedType, seedWeightKg, sowingDate, cycleDays, notes } = req.body;
  if (name !== undefined) tray.name = name;
  if (seedType !== undefined) tray.seedType = seedType;
  if (seedWeightKg !== undefined) tray.seedWeightKg = seedWeightKg;
  if (sowingDate !== undefined) tray.sowingDate = sowingDate;
  if (cycleDays !== undefined) tray.cycleDays = cycleDays;
  if (notes !== undefined) tray.notes = notes;
  await tray.save();

  // Keep the running cycle aligned with edits (sowing date, cycle length, seed).
  let activeCycle = null;
  if (tray.currentCycleId) {
    activeCycle = await GrowthCycle.findById(tray.currentCycleId);
    if (activeCycle) {
      if (seedType !== undefined) activeCycle.seedType = seedType;
      if (seedWeightKg !== undefined) activeCycle.seedWeightKg = seedWeightKg;
      if (cycleDays !== undefined) activeCycle.cycleDays = cycleDays;
      if (sowingDate !== undefined) activeCycle.sowingDate = tray.sowingDate;
      if (sowingDate !== undefined || cycleDays !== undefined) {
        activeCycle.expectedHarvestDate = addDays(activeCycle.sowingDate, activeCycle.cycleDays);
      }
      await activeCycle.save();
    }
  }

  const decorated = serializeTray(tray, activeCycle);
  socketService.emit('tray:updated', decorated);
  res.json({ success: true, data: { tray: decorated }, message: `Tray ${trayNumber} updated` });
});

const startNewCycle = asyncHandler(async (req, res) => {
  const trayNumber = Number(req.params.trayNumber);
  const tray = await loadTray(trayNumber);

  if (tray.currentCycleId) {
    const oldCycle = await GrowthCycle.findById(tray.currentCycleId);
    if (oldCycle && oldCycle.status === 'active') {
      oldCycle.status = 'cancelled';
      await oldCycle.save();
    }
  }

  const last = await GrowthCycle.findOne({ trayNumber }).sort({ cycleNumber: -1 }).select('cycleNumber');
  const cycleNumber = (last?.cycleNumber || 0) + 1;
  const sowingDate = req.body.sowingDate || new Date();
  const cycleDays = req.body.cycleDays;
  const expectedHarvestDate = addDays(sowingDate, cycleDays);

  const cycle = await GrowthCycle.create({
    trayNumber,
    trayId: tray._id,
    cycleNumber,
    seedType: req.body.seedType || tray.seedType,
    seedWeightKg: req.body.seedWeightKg || tray.seedWeightKg,
    cycleDays,
    sowingDate,
    expectedHarvestDate,
    status: 'active',
    notes: req.body.notes || '',
    startedBy: req.user._id,
  });

  tray.seedType = cycle.seedType;
  tray.seedWeightKg = cycle.seedWeightKg;
  tray.cycleDays = cycleDays;
  tray.sowingDate = sowingDate;
  tray.currentCycleId = cycle._id;
  tray.status = 'active';
  tray.notes = cycle.notes;
  await tray.save();

  const decorated = serializeTray(tray, cycle);
  socketService.emit('tray:updated', decorated);

  await notificationService.createNotification({
    type: 'harvest',
    severity: 'info',
    title: `New Cycle Started — Tray ${trayNumber}`,
    message: `Cycle #${cycle.cycleNumber} (${cycle.seedType}) started. Estimated harvest in ${cycleDays} days.`,
  });

  res.status(201).json({
    success: true,
    data: { tray: decorated, cycle },
    message: `Cycle #${cycle.cycleNumber} started for Tray ${trayNumber}`,
  });
});

const markHarvested = asyncHandler(async (req, res) => {
  const trayNumber = Number(req.params.trayNumber);
  const tray = await loadTray(trayNumber);
  if (tray.status !== 'active') throw ApiError.badRequest('This tray has no active cycle to harvest');

  let harvestedCycle = null;
  const cycle = tray.currentCycleId ? await GrowthCycle.findById(tray.currentCycleId) : null;
  if (cycle && cycle.status === 'active') {
    // Estimate total water used during the cycle from daily usage aggregates.
    const usageRows = await WaterUsage.find({
      date: { $gte: toDateKey(cycle.sowingDate), $lte: toDateKey(new Date()) },
    }).lean();
    const waterUsed =
      cycle.waterUsedLiters ||
      Number(usageRows.reduce((acc, r) => acc + (r.litersUsed || 0), 0).toFixed(1));

    cycle.status = 'harvested';
    cycle.actualHarvestDate = new Date();
    cycle.yieldKg = req.body.yieldKg ?? Number((cycle.seedWeightKg * 6.2).toFixed(1));
    cycle.waterUsedLiters = waterUsed;
    cycle.notes = req.body.notes || cycle.notes;
    cycle.harvestedBy = req.user._id;
    await cycle.save();
    harvestedCycle = cycle;
  }

  if (req.body.startNextCycle) {
    const last = await GrowthCycle.findOne({ trayNumber }).sort({ cycleNumber: -1 }).select('cycleNumber');
    const nextNumber = (last?.cycleNumber || 0) + 1;
    const sowingDate = new Date();
    const nextCycle = await GrowthCycle.create({
      trayNumber,
      trayId: tray._id,
      cycleNumber: nextNumber,
      seedType: tray.seedType,
      seedWeightKg: tray.seedWeightKg,
      cycleDays: tray.cycleDays,
      sowingDate,
      expectedHarvestDate: addDays(sowingDate, tray.cycleDays),
      status: 'active',
      startedBy: req.user._id,
    });
    tray.sowingDate = sowingDate;
    tray.currentCycleId = nextCycle._id;
    tray.status = 'active';
    await tray.save();
  } else {
    tray.currentCycleId = null;
    tray.status = 'harvested';
    await tray.save();
  }

  const decorated = serializeTray(tray, harvestedCycle);
  socketService.emit('tray:updated', decorated);

  await notificationService.createNotification({
    type: 'harvest',
    severity: 'info',
    title: `Tray ${trayNumber} Harvested`,
    message: `Recorded harvest${
      harvestedCycle?.yieldKg ? ` of ${harvestedCycle.yieldKg} kg fresh fodder` : ''
    }${req.body.startNextCycle ? ' and started the next cycle automatically.' : '.'}`,
  });

  res.json({
    success: true,
    data: { tray: decorated, harvestedCycle },
    message: `Tray ${trayNumber} marked as harvested`,
  });
});

const getCyclesHistory = asyncHandler(async (req, res) => {
  const { trayNumber, status, limit } = req.query;
  const query = {};
  if (trayNumber) query.trayNumber = trayNumber;
  if (status) query.status = status;
  const cycles = await GrowthCycle.find(query).sort({ sowingDate: -1, cycleNumber: -1 }).limit(limit);
  res.json({ success: true, data: { cycles } });
});

module.exports = { getTrays, updateTray, startNewCycle, markHarvested, getCyclesHistory };
