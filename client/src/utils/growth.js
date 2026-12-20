export const GROWTH_STAGES = [
  { key: 'soaking', label: 'Soaking', dayRange: 'Day 1', color: 'sky' },
  { key: 'germination', label: 'Germination', dayRange: 'Day 2', color: 'lime' },
  { key: 'sprouting', label: 'Sprouting', dayRange: 'Days 3-4', color: 'emerald' },
  { key: 'growing', label: 'Growing', dayRange: 'Days 5-7', color: 'green' },
  { key: 'ready', label: 'Ready', dayRange: 'Day 7-8', color: 'amber' },
];

export function getStageMeta(stageKey) {
  return (
    GROWTH_STAGES.find((s) => s.key === stageKey) || {
      key: 'empty',
      label: 'Empty',
      dayRange: '—',
      color: 'stone',
    }
  );
}

export function getStageIndex(stageKey) {
  const idx = GROWTH_STAGES.findIndex((s) => s.key === stageKey);
  return idx === -1 ? -1 : idx;
}
