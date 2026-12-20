import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, History, RefreshCw, Sprout } from 'lucide-react';
import api from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { Badge, Button, Card, EmptyState, Modal, PageHeader, Skeleton } from '../components/ui';
import PlantStageIllustration from '../components/growth/PlantStageIllustration';
import { GROWTH_STAGES, getStageIndex } from '../utils/growth';
import { formatCountdown, formatShortDate, toDateInputValue } from '../utils/formatters';

export default function GrowthPage() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const { setTrays: setGlobalTrays } = useSocket();

  const [trays, setTrays] = useState([]);
  const [cycles, setCycles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [historyFilter, setHistoryFilter] = useState('all');

  const [newCycleTray, setNewCycleTray] = useState(null);
  const [harvestTray, setHarvestTray] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state for New Cycle modal
  const [seedType, setSeedType] = useState('Maize (Corn)');
  const [seedWeightKg, setSeedWeightKg] = useState(1.5);
  const [cycleDays, setCycleDays] = useState(8);
  const [sowingDateInput, setSowingDateInput] = useState(toDateInputValue(new Date()));
  const [cycleNotes, setCycleNotes] = useState('');

  // Form state for Harvest modal
  const [yieldKg, setYieldKg] = useState('9.0');
  const [harvestNotes, setHarvestNotes] = useState('');
  const [startNextCycle, setStartNextCycle] = useState(true);

  const loadData = async () => {
    try {
      const [traysRes, cyclesRes] = await Promise.all([
        api.get('/trays'),
        api.get('/trays/cycles?limit=30'),
      ]);
      setTrays(traysRes.data.data.trays || []);
      setGlobalTrays(traysRes.data.data.trays || []);
      setCycles(cyclesRes.data.data.cycles || []);
    } catch (err) {
      addToast({ title: 'Failed to load trays', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUpdateSowingDate = async (trayNumber, dateVal) => {
    if (!dateVal) return;
    try {
      const iso = new Date(`${dateVal}T08:00:00`).toISOString();
      const res = await api.patch(`/trays/${trayNumber}`, { sowingDate: iso });
      setTrays((prev) => prev.map((tr) => (tr.trayNumber === trayNumber ? res.data.data.tray : tr)));
      setGlobalTrays((prev) =>
        prev.map((tr) => (tr.trayNumber === trayNumber ? res.data.data.tray : tr))
      );
      addToast({ title: `Tray ${trayNumber} sowing date updated`, severity: 'success' });
      loadData();
    } catch (err) {
      addToast({ title: 'Update failed', message: err.friendlyMessage, severity: 'critical' });
    }
  };

  const openNewCycle = (tray) => {
    setNewCycleTray(tray);
    setSeedType(tray.seedType || 'Maize (Corn)');
    setSeedWeightKg(tray.seedWeightKg || 1.5);
    setCycleDays(tray.cycleDays || 8);
    setSowingDateInput(toDateInputValue(new Date()));
    setCycleNotes('');
  };

  const submitNewCycle = async (e) => {
    e.preventDefault();
    if (!newCycleTray) return;
    setSubmitting(true);
    try {
      await api.post(`/trays/${newCycleTray.trayNumber}/new-cycle`, {
        seedType,
        seedWeightKg: Number(seedWeightKg),
        cycleDays: Number(cycleDays),
        sowingDate: new Date(`${sowingDateInput}T08:00:00`).toISOString(),
        notes: cycleNotes,
      });
      addToast({ title: `New cycle started for Tray ${newCycleTray.trayNumber}`, severity: 'success' });
      setNewCycleTray(null);
      await loadData();
    } catch (err) {
      addToast({ title: 'Could not start cycle', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setSubmitting(false);
    }
  };

  const openHarvest = (tray) => {
    setHarvestTray(tray);
    setYieldKg(String(((tray.seedWeightKg || 1.5) * 6.2).toFixed(1)));
    setHarvestNotes('');
    setStartNextCycle(true);
  };

  const submitHarvest = async (e) => {
    e.preventDefault();
    if (!harvestTray) return;
    setSubmitting(true);
    try {
      await api.post(`/trays/${harvestTray.trayNumber}/harvest`, {
        yieldKg: yieldKg ? Number(yieldKg) : null,
        notes: harvestNotes,
        startNextCycle,
      });
      addToast({ title: `Tray ${harvestTray.trayNumber} marked as harvested!`, severity: 'success' });
      setHarvestTray(null);
      await loadData();
    } catch (err) {
      addToast({ title: 'Harvest update failed', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredCycles =
    historyFilter === 'all'
      ? cycles
      : cycles.filter((c) => String(c.trayNumber) === historyFilter);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-72" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-[460px] w-full" />
          <Skeleton className="h-[460px] w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('growthTitle')} subtitle={t('growthSubtitle')} />

      {/* Tray 1 & Tray 2 Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {trays.map((tray) => {
          const g = tray.growth || {
            dayNumber: 0,
            stage: 'empty',
            progressPercent: 0,
            expectedHarvestDate: null,
            hoursRemaining: 0,
            isReady: false,
          };
          const activeIdx = getStageIndex(g.stage);

          return (
            <Card key={tray.trayNumber} className="p-6 flex flex-col gap-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold text-stone-900 dark:text-stone-50">
                    {tray.name}
                  </h2>
                  <p className="text-sm text-stone-500 dark:text-stone-400">
                    {tray.seedType} • {tray.seedWeightKg} kg seed
                  </p>
                </div>
                <Badge color={g.stage === 'ready' ? 'yellow' : g.stage === 'empty' ? 'stone' : 'green'} dot>
                  {t(`stage_${g.stage}`)}
                </Badge>
              </div>

              {/* Animated Plant Growth Illustration */}
              <PlantStageIllustration stage={g.stage} />

              {/* Growth Day & Progress */}
              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-2xl font-extrabold text-stone-900 dark:text-stone-50 tabular-nums">
                    {tray.status === 'active'
                      ? t('dayOf', { day: g.dayNumber, total: tray.cycleDays })
                      : t('stage_empty')}
                  </span>
                  <span className="text-sm font-bold text-brand-700 dark:text-brand-400 tabular-nums">
                    {g.progressPercent}%
                  </span>
                </div>
                <div className="w-full h-3.5 rounded-full bg-stone-200 dark:bg-emerald-950 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      g.isReady ? 'bg-amber-500' : 'bg-gradient-to-r from-brand-500 to-brand-700'
                    }`}
                    style={{ width: `${g.progressPercent}%` }}
                  />
                </div>

                {/* 5-Stage Stepper */}
                <div className="grid grid-cols-5 gap-1.5 mt-3">
                  {GROWTH_STAGES.map((stage, idx) => {
                    const reached = activeIdx >= idx;
                    const current = activeIdx === idx;
                    return (
                      <div key={stage.key} className="text-center">
                        <div
                          className={`h-1.5 rounded-full mb-1.5 transition ${
                            current
                              ? 'bg-amber-500'
                              : reached
                              ? 'bg-brand-600'
                              : 'bg-stone-200 dark:bg-stone-800'
                          }`}
                        />
                        <p
                          className={`text-[10px] sm:text-[11px] font-semibold truncate ${
                            current
                              ? 'text-brand-800 dark:text-brand-300'
                              : 'text-stone-400 dark:text-stone-500'
                          }`}
                        >
                          {t(`stage_${stage.key}`)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sowing Date & Harvest Estimation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-earth-50 dark:bg-emerald-950/35 border border-earth-200/70 dark:border-emerald-900/70">
                <div>
                  <label
                    htmlFor={`sow-${tray.trayNumber}`}
                    className="text-xs font-semibold text-stone-500 dark:text-stone-400 flex items-center gap-1 mb-1"
                  >
                    <Calendar className="w-3.5 h-3.5" /> {t('sowingDate')}
                  </label>
                  <input
                    id={`sow-${tray.trayNumber}`}
                    type="date"
                    className="input-field py-2 text-sm"
                    value={toDateInputValue(tray.sowingDate)}
                    onChange={(e) => handleUpdateSowingDate(tray.trayNumber, e.target.value)}
                  />
                </div>
                <div className="flex flex-col justify-center">
                  <span className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                    {t('estimatedHarvest')}
                  </span>
                  <span className="text-base font-extrabold text-stone-900 dark:text-stone-100 mt-0.5">
                    {formatShortDate(g.expectedHarvestDate)}
                  </span>
                  <span className={`text-xs font-bold mt-0.5 ${g.isReady ? 'text-amber-600 dark:text-amber-400' : 'text-brand-700 dark:text-brand-400'}`}>
                    {tray.status === 'active'
                      ? g.isReady
                        ? t('readyToHarvest')
                        : formatCountdown(g.hoursRemaining)
                      : 'No active cycle'}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-2 gap-3 mt-auto">
                <Button variant="secondary" onClick={() => openNewCycle(tray)}>
                  <RefreshCw className="w-4 h-4" />
                  <span className="truncate">{t('startNewCycle')}</span>
                </Button>
                <Button
                  variant="primary"
                  disabled={tray.status !== 'active'}
                  onClick={() => openHarvest(tray)}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span className="truncate">{t('markHarvested')}</span>
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Growth Cycle History */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <History className="w-5 h-5 text-brand-700 dark:text-brand-400" />
            {t('cycleHistory')}
          </h2>
          <div className="flex items-center gap-1.5">
            {['all', '1', '2'].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setHistoryFilter(f)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  historyFilter === f
                    ? 'bg-brand-700 text-white'
                    : 'bg-earth-100 dark:bg-emerald-950/60 text-stone-600 dark:text-stone-300'
                }`}
              >
                {f === 'all' ? 'All Trays' : `Tray ${f}`}
              </button>
            ))}
          </div>
        </div>

        {filteredCycles.length === 0 ? (
          <EmptyState icon={Sprout} title="No cycle history yet" description="Start a new cycle on Tray 1 or Tray 2 to track yields over time." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-stone-500 dark:text-stone-400 border-b border-earth-200 dark:border-emerald-950">
                <tr>
                  <th className="py-3 pr-4">Tray</th>
                  <th className="py-3 pr-4">Cycle</th>
                  <th className="py-3 pr-4">Seed</th>
                  <th className="py-3 pr-4">Sowed</th>
                  <th className="py-3 pr-4">Harvest</th>
                  <th className="py-3 pr-4">Yield</th>
                  <th className="py-3 pr-4">Water</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-earth-100 dark:divide-emerald-950/70">
                {filteredCycles.map((c) => (
                  <tr key={c.id} className="hover:bg-earth-50/70 dark:hover:bg-emerald-950/20">
                    <td className="py-3 pr-4 font-bold">Tray {c.trayNumber}</td>
                    <td className="py-3 pr-4 tabular-nums">#{c.cycleNumber}</td>
                    <td className="py-3 pr-4">{c.seedType}</td>
                    <td className="py-3 pr-4 whitespace-nowrap">{formatShortDate(c.sowingDate)}</td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {formatShortDate(c.actualHarvestDate || c.expectedHarvestDate)}
                    </td>
                    <td className="py-3 pr-4 tabular-nums font-semibold">
                      {c.yieldKg !== null ? `${c.yieldKg} kg` : '—'}
                    </td>
                    <td className="py-3 pr-4 tabular-nums">
                      {c.waterUsedLiters ? `${c.waterUsedLiters} L` : '—'}
                    </td>
                    <td className="py-3">
                      <Badge
                        color={
                          c.status === 'harvested'
                            ? 'green'
                            : c.status === 'active'
                            ? 'blue'
                            : 'stone'
                        }
                      >
                        {c.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Start New Cycle Modal */}
      <Modal
        open={Boolean(newCycleTray)}
        onClose={() => setNewCycleTray(null)}
        title={`Start New Cycle — Tray ${newCycleTray?.trayNumber || ''}`}
        subtitle="Creates a fresh cycle record and restarts the growth countdown."
      >
        <form onSubmit={submitNewCycle} className="space-y-4">
          <div>
            <label className="label-text">Seed Type</label>
            <select
              className="input-field"
              value={seedType}
              onChange={(e) => setSeedType(e.target.value)}
            >
              <option>Maize (Corn)</option>
              <option>Barley</option>
              <option>Wheat</option>
              <option>Oats</option>
              <option>Sorghum (Jowar)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Seed Weight (kg)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="25"
                className="input-field tabular-nums"
                value={seedWeightKg}
                onChange={(e) => setSeedWeightKg(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label-text">Cycle Length (days)</label>
              <input
                type="number"
                min="5"
                max="14"
                className="input-field tabular-nums"
                value={cycleDays}
                onChange={(e) => setCycleDays(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <label className="label-text">Sowing Date</label>
            <input
              type="date"
              className="input-field"
              value={sowingDateInput}
              onChange={(e) => setSowingDateInput(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label-text">Notes (optional)</label>
            <input
              className="input-field"
              placeholder="e.g., Pre-soaked 12 hours"
              value={cycleNotes}
              onChange={(e) => setCycleNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setNewCycleTray(null)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Start Cycle</Button>
          </div>
        </form>
      </Modal>

      {/* Mark Harvested Modal */}
      <Modal
        open={Boolean(harvestTray)}
        onClose={() => setHarvestTray(null)}
        title={`Harvest Tray ${harvestTray?.trayNumber || ''}`}
        subtitle="Record fresh fodder weight to track productivity across cycles."
      >
        <form onSubmit={submitHarvest} className="space-y-4">
          <div>
            <label className="label-text">Fresh Fodder Yield (kg)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              className="input-field tabular-nums"
              value={yieldKg}
              onChange={(e) => setYieldKg(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label-text">Harvest Notes (optional)</label>
            <input
              className="input-field"
              placeholder="e.g., Thick white roots, vibrant green mat"
              value={harvestNotes}
              onChange={(e) => setHarvestNotes(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-3 p-3.5 rounded-xl bg-earth-50 dark:bg-emerald-950/40 cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 accent-brand-600 rounded"
              checked={startNextCycle}
              onChange={(e) => setStartNextCycle(e.target.checked)}
            />
            <span className="text-sm font-medium">
              Automatically start next growth cycle today
            </span>
          </label>
          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setHarvestTray(null)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Confirm Harvest</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
