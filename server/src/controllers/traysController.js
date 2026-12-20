'use strict';

const { one, many, withTransaction } = require('../config/db');
const { computeGrowthInfo, addDays, toDateKey } = require('../utils/date');
const notificationService = require('../services/notificationService');
const { serializeTray, buildTraySlots, camelizeRow } = require('../utils/serialize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function assertTrayNumber(trayNumber) {
  if (![1, 2].includes(trayNumber)) throw ApiError.badRequest('Tray number must be 1 or 2');
}

async function loadTray(trayNumber) {
  assertTrayNumber(trayNumber);
  const tray = await one('SELECT * FROM trays WHERE tray_number = $1', [trayNumber]);
  if (!tray) throw ApiError.notFound(`Tray ${trayNumber} not found`);
  return tray;
}

/**
 * Tray slots are physical (1 and 2) but no rows are seeded. A row is created
 * lazily the first time an operator saves something for that tray.
 */
async function ensureTrayRow(trayNumber, client = null) {
  assertTrayNumber(trayNumber);
  const sql = `INSERT INTO trays (tray_number, name)
               VALUES ($1, $2)
               ON CONFLICT (tray_number) DO UPDATE SET name = trays.name
               RETURNING *`;
  const params = [trayNumber, `Fodder Tray ${trayNumber}`];
  const result = client ? await client.query(sql, params) : await one(sql, params);
  return client ? result.rows[0] : result;
}

const getTrays = asyncHandler(async (_req, res) => {
  const rows = await many('SELECT * FROM trays ORDER BY tray_number ASC');
  const cycleIds = rows.map((row) => row.current_cycle_id).filter(Boolean);
  const cycles = cycleIds.length
    ? await many('SELECT * FROM growth_cycles WHERE id = ANY($1::uuid[])', [cycleIds])
    : [];
  res.json({
    success: true,
    data: { trays: buildTraySlots(rows, cycles) },
  });
});

const updateTray = asyncHandler(async (req, res) => {
  const trayNumber = Number(req.params.trayNumber);
  assertTrayNumber(trayNumber);
  const body = req.body;

  const tray = await ensureTrayRow(trayNumber);
  const current = camelizeRow(tray);

  const trayColumns = {
    name: 'name',
    seedType: 'seed_type',
    seedWeightKg: 'seed_weight_kg',
    sowingDate: 'sowing_date',
    cycleDays: 'cycle_days',
    notes: 'notes',
  };

  let updatedTray = tray;
  const assignments = [];
  const params = [tray.id];
  for (const [key, column] of Object.entries(trayColumns)) {
    const value = body[key] !== undefined ? body[key] : current[key];
    params.push(value);
    assignments.push(`${column} = $${params.length}`);
  }
  updatedTray = await one(
    `UPDATE trays SET ${assignments.join(', ')} WHERE id = $1 RETURNING *`,
    params
  );

  // Keep the running cycle aligned with edits (sowing date, cycle length, seed).
  let activeCycle = null;
  if (updatedTray.current_cycle_id) {
    activeCycle = await one('SELECT * FROM growth_cycles WHERE id = $1', [
      updatedTray.current_cycle_id,
    ]);
    if (activeCycle) {
      const next = {
        seedType: body.seedType !== undefined ? body.seedType : activeCycle.seed_type,
        seedWeightKg:
          body.seedWeightKg !== undefined ? body.seedWeightKg : activeCycle.seed_weight_kg,
        cycleDays: body.cycleDays !== undefined ? body.cycleDays : activeCycle.cycle_days,
        sowingDate: body.sowingDate !== undefined ? body.sowingDate : activeCycle.sowing_date,
      };
      const expectedHarvestDate =
        body.sowingDate !== undefined || body.cycleDays !== undefined
          ? addDays(next.sowingDate, next.cycleDays)
          : activeCycle.expected_harvest_date;
      activeCycle = await one(
        `UPDATE growth_cycles
            SET seed_type = $2,
                seed_weight_kg = $3,
                cycle_days = $4,
                sowing_date = $5,
                expected_harvest_date = $6
          WHERE id = $1
          RETURNING *`,
        [
          activeCycle.id,
          next.seedType,
          next.seedWeightKg,
          next.cycleDays,
          next.sowingDate,
          expectedHarvestDate,
        ]
      );
    }
  }

  const decorated = serializeTray(updatedTray, activeCycle);
  res.json({ success: true, data: { tray: decorated }, message: `Tray ${trayNumber} updated` });
});

const startNewCycle = asyncHandler(async (req, res) => {
  const trayNumber = Number(req.params.trayNumber);
  assertTrayNumber(trayNumber);

  const { cycle, tray: updatedTray } = await withTransaction(async (client) => {
    const trayRow = await ensureTrayRow(trayNumber, client);

    if (trayRow.current_cycle_id) {
      await client.query(
        `UPDATE growth_cycles SET status = 'cancelled'
          WHERE id = $1 AND status = 'active'`,
        [trayRow.current_cycle_id]
      );
    }

    const lastResult = await client.query(
      'SELECT COALESCE(MAX(cycle_number), 0)::int AS last FROM growth_cycles WHERE tray_number = $1',
      [trayNumber]
    );
    const cycleNumber = (lastResult.rows[0]?.last || 0) + 1;
    const sowingDate = req.body.sowingDate || new Date();
    const cycleDays = req.body.cycleDays;
    const expectedHarvestDate = addDays(sowingDate, cycleDays);
    const seedType = req.body.seedType || trayRow.seed_type;
    const seedWeightKg = req.body.seedWeightKg || trayRow.seed_weight_kg;

    const cycleResult = await client.query(
      `INSERT INTO growth_cycles
         (tray_number, tray_id, cycle_number, seed_type, seed_weight_kg, cycle_days,
          sowing_date, expected_harvest_date, status, notes, started_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', $9, $10)
       RETURNING *`,
      [
        trayNumber,
        trayRow.id,
        cycleNumber,
        seedType,
        seedWeightKg,
        cycleDays,
        sowingDate,
        expectedHarvestDate,
        req.body.notes || '',
        req.user.id,
      ]
    );
    const newCycle = cycleResult.rows[0];

    const trayResult = await client.query(
      `UPDATE trays
          SET seed_type = $2,
              seed_weight_kg = $3,
              cycle_days = $4,
              sowing_date = $5,
              current_cycle_id = $6,
              status = 'active',
              notes = $7
        WHERE id = $1
        RETURNING *`,
      [
        trayRow.id,
        newCycle.seed_type,
        newCycle.seed_weight_kg,
        cycleDays,
        sowingDate,
        newCycle.id,
        newCycle.notes,
      ]
    );

    return { cycle: newCycle, tray: trayResult.rows[0] };
  });

  const decorated = serializeTray(updatedTray, cycle);

  await notificationService.createNotification({
    type: 'harvest',
    severity: 'info',
    title: `New Cycle Started — Tray ${trayNumber}`,
    message: `Cycle #${cycle.cycle_number} (${cycle.seed_type}) started. Estimated harvest in ${cycle.cycle_days} days.`,
  });

  res.status(201).json({
    success: true,
    data: { tray: decorated, cycle: camelizeRow(cycle) },
    message: `Cycle #${cycle.cycle_number} started for Tray ${trayNumber}`,
  });
});

const markHarvested = asyncHandler(async (req, res) => {
  const trayNumber = Number(req.params.trayNumber);
  const existingTray = await loadTray(trayNumber);
  if (existingTray.status !== 'active') {
    throw ApiError.badRequest('This tray has no active cycle to harvest');
  }

  const now = new Date();
  const { tray: updatedTray, harvestedCycle } = await withTransaction(async (client) => {
    let cycle = null;
    let harvested = null;

    if (existingTray.current_cycle_id) {
      const cycleResult = await client.query('SELECT * FROM growth_cycles WHERE id = $1', [
        existingTray.current_cycle_id,
      ]);
      cycle = cycleResult.rows[0] || null;
    }

    if (cycle && cycle.status === 'active') {
      // Estimate total water used during the cycle from daily usage aggregates.
      const usageResult = await client.query(
        `SELECT COALESCE(SUM(liters_used), 0)::double precision AS used
           FROM water_usage
          WHERE date >= $1 AND date <= $2`,
        [toDateKey(cycle.sowing_date), toDateKey(now)]
      );
      const usageSum = usageResult.rows[0]?.used || 0;
      const waterUsed =
        cycle.water_used_liters || Number(Number(usageSum).toFixed(1));
      const yieldKg =
        req.body.yieldKg ?? Number((Number(cycle.seed_weight_kg) * 6.2).toFixed(1));

      const harvestedResult = await client.query(
        `UPDATE growth_cycles
            SET status = 'harvested',
                actual_harvest_date = $2,
                yield_kg = $3,
                water_used_liters = $4,
                notes = $5,
                harvested_by = $6
          WHERE id = $1
          RETURNING *`,
        [
          cycle.id,
          now,
          yieldKg,
          waterUsed,
          req.body.notes || cycle.notes,
          req.user.id,
        ]
      );
      harvested = harvestedResult.rows[0];
    }

    let trayResult;
    if (req.body.startNextCycle) {
      const lastResult = await client.query(
        'SELECT COALESCE(MAX(cycle_number), 0)::int AS last FROM growth_cycles WHERE tray_number = $1',
        [trayNumber]
      );
      const nextNumber = (lastResult.rows[0]?.last || 0) + 1;
      const nextResult = await client.query(
        `INSERT INTO growth_cycles
           (tray_number, tray_id, cycle_number, seed_type, seed_weight_kg, cycle_days,
            sowing_date, expected_harvest_date, status, started_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', $9)
         RETURNING *`,
        [
          trayNumber,
          existingTray.id,
          nextNumber,
          existingTray.seed_type,
          existingTray.seed_weight_kg,
          existingTray.cycle_days,
          now,
          addDays(now, existingTray.cycle_days),
          req.user.id,
        ]
      );
      const nextCycle = nextResult.rows[0];
      trayResult = await client.query(
        `UPDATE trays
            SET sowing_date = $2, current_cycle_id = $3, status = 'active'
          WHERE id = $1
          RETURNING *`,
        [existingTray.id, now, nextCycle.id]
      );
    } else {
      trayResult = await client.query(
        `UPDATE trays
            SET current_cycle_id = NULL, status = 'harvested'
          WHERE id = $1
          RETURNING *`,
        [existingTray.id]
      );
    }

    return { tray: trayResult.rows[0], harvestedCycle: harvested };
  });

  const decorated = serializeTray(updatedTray, harvestedCycle);

  await notificationService.createNotification({
    type: 'harvest',
    severity: 'info',
    title: `Tray ${trayNumber} Harvested`,
    message: `Recorded harvest${
      harvestedCycle?.yield_kg
        ? ` of ${harvestedCycle.yield_kg} kg fresh fodder`
        : ''
    }${req.body.startNextCycle ? ' and started the next cycle automatically.' : '.'}`,
  });

  res.json({
    success: true,
    data: { tray: decorated, harvestedCycle: harvestedCycle ? camelizeRow(harvestedCycle) : null },
    message: `Tray ${trayNumber} marked as harvested`,
  });
});

const getCyclesHistory = asyncHandler(async (req, res) => {
  const { trayNumber, status, limit } = req.query;

  const conditions = [];
  const params = [];
  if (trayNumber) {
    params.push(trayNumber);
    conditions.push(`tray_number = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit);

  const rows = await many(
    `SELECT * FROM growth_cycles
      ${where}
      ORDER BY sowing_date DESC, cycle_number DESC
      LIMIT $${params.length}`,
    params
  );

  res.json({ success: true, data: { cycles: rows.map(camelizeRow) } });
});

module.exports = { getTrays, updateTray, startNewCycle, markHarvested, getCyclesHistory };
