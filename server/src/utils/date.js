'use strict';

function toDateKey(date = new Date()) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toMinuteKey(date = new Date()) {
  const d = new Date(date);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${toDateKey(d)} ${hh}:${mm}`;
}

function toHHMM(date = new Date()) {
  const d = new Date(date);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function startOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

/**
 * Growth maths for a 7–8 day hydroponic fodder cycle.
 * Stages: soaking → germination → sprouting → growing → ready.
 */
function computeGrowthInfo(sowingDate, cycleDays = 8, now = new Date()) {
  if (!sowingDate) {
    return {
      dayNumber: 0,
      stage: 'empty',
      progressPercent: 0,
      expectedHarvestDate: null,
      remainingMs: 0,
      hoursRemaining: 0,
      isReady: false,
    };
  }

  const start = new Date(sowingDate);
  const elapsedMs = Math.max(0, now.getTime() - start.getTime());
  const elapsedDays = elapsedMs / (1000 * 60 * 60 * 24);
  const dayNumber = Math.min(cycleDays, Math.floor(elapsedDays) + 1);
  const progressPercent = Math.min(100, Math.round((elapsedDays / cycleDays) * 100));
  const expectedHarvestDate = new Date(start.getTime() + cycleDays * 24 * 60 * 60 * 1000);
  const remainingMs = Math.max(0, expectedHarvestDate.getTime() - now.getTime());
  const hoursRemaining = Math.ceil(remainingMs / (1000 * 60 * 60));

  let stage = 'soaking';
  if (progressPercent >= 90 || remainingMs === 0) stage = 'ready';
  else if (elapsedDays >= cycleDays * 0.55) stage = 'growing';
  else if (elapsedDays >= cycleDays * 0.3) stage = 'sprouting';
  else if (elapsedDays >= 1) stage = 'germination';
  else stage = 'soaking';

  return {
    dayNumber,
    stage,
    progressPercent,
    expectedHarvestDate,
    remainingMs,
    hoursRemaining,
    isReady: stage === 'ready',
  };
}

module.exports = {
  toDateKey,
  toMinuteKey,
  toHHMM,
  addDays,
  startOfDay,
  endOfDay,
  computeGrowthInfo,
};
