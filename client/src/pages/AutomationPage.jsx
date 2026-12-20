import { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Droplets,
  Edit3,
  Lock,
  Plus,
  Power,
  ShieldCheck,
  Sparkles,
  Trash2,
  Waves,
} from 'lucide-react';
import api from '../api/client';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  PageHeader,
  Skeleton,
  Toggle,
} from '../components/ui';
import ScheduleModal from '../components/automation/ScheduleModal';
import { formatDateTime, formatDaysOfWeek, formatDuration } from '../utils/formatters';

export default function AutomationPage() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const { device, settings, latestReading, setSettings } = useSocket();

  const [statusData, setStatusData] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [manualDuration, setManualDuration] = useState(60);
  const [busyAction, setBusyAction] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [deletingSchedule, setDeletingSchedule] = useState(null);

  const loadAll = async () => {
    try {
      const [statusRes, schRes, logsRes] = await Promise.all([
        api.get('/automation/status'),
        api.get('/schedules'),
        api.get('/automation/logs?limit=15'),
      ]);
      setStatusData(statusRes.data.data);
      setSchedules(schRes.data.data.schedules || []);
      setLogs(logsRes.data.data.data || []);
    } catch (err) {
      addToast({ title: 'Failed to load automation data', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [device?.currentPumpState?.isOn, settings?.pumpMode, settings?.systemEnabled]);

  const pumpMode = settings?.pumpMode || statusData?.pumpMode || 'auto';
  const systemEnabled = settings?.systemEnabled ?? statusData?.systemEnabled ?? true;
  const pumpIsOn = Boolean(device?.currentPumpState?.isOn ?? statusData?.pumpState?.isOn);
  const thresholds = settings?.thresholds || statusData?.thresholds || {
    minWaterLevel: 20,
    warningWaterLevel: 35,
    highHumiditySkip: 85,
    highTempBoostTemp: 29,
    highTempBoostFactor: 1.5,
    maxPumpRunSeconds: 180,
  };
  const currentWater = latestReading?.waterLevel ?? statusData?.latestReading?.waterLevel ?? 100;
  const waterTooLow = currentWater < thresholds.minWaterLevel;
  const manualDisabled = pumpMode === 'auto' || !systemEnabled || (!pumpIsOn && waterTooLow);

  const switchMode = async (mode) => {
    setBusyAction(true);
    try {
      const res = await api.patch('/automation/mode', { mode });
      setSettings(res.data.data.settings);
      addToast({ title: `Switched to ${mode.toUpperCase()} mode`, severity: 'info' });
      await loadAll();
    } catch (err) {
      addToast({ title: 'Mode switch failed', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setBusyAction(false);
    }
  };

  const toggleManualPump = async () => {
    setBusyAction(true);
    try {
      const action = pumpIsOn ? 'OFF' : 'ON';
      await api.post('/automation/pump', {
        action,
        durationSeconds: Number(manualDuration),
      });
      addToast({
        title: action === 'ON' ? 'Pump turned ON' : 'Pump turned OFF',
        severity: 'success',
      });
      await loadAll();
    } catch (err) {
      addToast({ title: 'Pump action blocked', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveSchedule = async (payload) => {
    setSavingSchedule(true);
    try {
      if (editingSchedule) {
        await api.patch(`/schedules/${editingSchedule.id}`, payload);
        addToast({ title: 'Schedule updated', severity: 'success' });
      } else {
        await api.post('/schedules', payload);
        addToast({ title: 'Schedule created', severity: 'success' });
      }
      setModalOpen(false);
      setEditingSchedule(null);
      await loadAll();
    } catch (err) {
      addToast({ title: 'Could not save schedule', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleToggleSchedule = async (sch, enabled) => {
    try {
      await api.patch(`/schedules/${sch.id}`, { enabled });
      setSchedules((prev) => prev.map((s) => (s.id === sch.id ? { ...s, enabled } : s)));
    } catch (err) {
      addToast({ title: 'Failed to toggle schedule', message: err.friendlyMessage, severity: 'critical' });
    }
  };

  const handleDeleteSchedule = async () => {
    if (!deletingSchedule) return;
    try {
      await api.delete(`/schedules/${deletingSchedule.id}`);
      setSchedules((prev) => prev.filter((s) => s.id !== deletingSchedule.id));
      addToast({ title: 'Schedule deleted', severity: 'info' });
    } catch (err) {
      addToast({ title: 'Delete failed', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setDeletingSchedule(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('autoTitle')} subtitle={t('autoSubtitle')} />

      {/* Control Deck & Environmental Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Mode + Manual Pump Card */}
        <Card className="p-6 flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold">{t('manualControl')}</h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Choose Automatic adaptive mode or Manual override.
              </p>
            </div>
            {/* Auto / Manual Segmented Switch */}
            <div className="inline-flex p-1 rounded-xl bg-earth-100 dark:bg-emerald-950/70 border border-earth-200 dark:border-emerald-900">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => switchMode('auto')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
                  pumpMode === 'auto'
                    ? 'bg-brand-700 text-white shadow'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                {t('autoMode')}
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => switchMode('manual')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
                  pumpMode === 'manual'
                    ? 'bg-amber-600 text-white shadow'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                {t('manualMode')}
              </button>
            </div>
          </div>

          {/* Big Tactile Pump Button */}
          <div className="flex flex-col items-center justify-center py-4 gap-4">
            <div className="relative">
              {pumpIsOn && (
                <span className="absolute -inset-3 rounded-full bg-emerald-400/40 animate-pulseRing" />
              )}
              <button
                type="button"
                disabled={manualDisabled || busyAction}
                onClick={toggleManualPump}
                className={`relative w-36 h-36 rounded-full flex flex-col items-center justify-center gap-1.5 font-extrabold text-lg transition-all shadow-lg border-4 ${
                  manualDisabled
                    ? 'bg-stone-200 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-400 cursor-not-allowed shadow-none'
                    : pumpIsOn
                    ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-300 text-white shadow-glow active:scale-95'
                    : 'bg-brand-700 hover:bg-brand-800 border-brand-300 text-white active:scale-95'
                }`}
              >
                {manualDisabled && !pumpIsOn ? (
                  <Lock className="w-8 h-8" />
                ) : (
                  <Power className="w-9 h-9" />
                )}
                <span>{pumpIsOn ? 'STOP PUMP' : 'START PUMP'}</span>
                <span className="text-[11px] font-semibold opacity-85">
                  {pumpIsOn ? 'Running now' : `${manualDuration}s max`}
                </span>
              </button>
            </div>

            {pumpMode === 'manual' && !pumpIsOn && (
              <div className="flex items-center gap-3 w-full max-w-xs">
                <label htmlFor="manual-dur" className="text-xs font-semibold whitespace-nowrap text-stone-600 dark:text-stone-300">
                  Run timer:
                </label>
                <input
                  id="manual-dur"
                  type="range"
                  min={10}
                  max={thresholds.maxPumpRunSeconds}
                  step={10}
                  value={manualDuration}
                  onChange={(e) => setManualDuration(Number(e.target.value))}
                  className="flex-1 accent-brand-600"
                />
                <span className="text-xs font-bold tabular-nums w-10 text-right">
                  {manualDuration}s
                </span>
              </div>
            )}

            {pumpMode === 'auto' && (
              <p className="text-xs text-center text-stone-500 dark:text-stone-400 bg-earth-50 dark:bg-emerald-950/40 px-4 py-2 rounded-xl border border-earth-200/70 dark:border-emerald-900">
                <Sparkles className="w-3.5 h-3.5 inline mr-1 text-brand-600" />
                {t('autoDisabledHint')}
              </p>
            )}
            {waterTooLow && (
              <p className="text-xs text-center text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-2 rounded-xl border border-red-200 dark:border-red-800">
                <ShieldCheck className="w-3.5 h-3.5 inline mr-1" />
                {t('lowWaterHint')} ({currentWater}% &lt; {thresholds.minWaterLevel}%)
              </p>
            )}
          </div>
        </Card>

        {/* Environmental Control Status Panel */}
        <Card className="p-6 flex flex-col gap-4">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-brand-700 dark:text-brand-400" />
            {t('envStatus')}
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-earth-50 dark:bg-emerald-950/35 border border-earth-200/70 dark:border-emerald-900/70">
              <p className="text-xs text-stone-500 dark:text-stone-400">Pump State</p>
              <p className="text-lg font-extrabold mt-0.5 flex items-center gap-2">
                <Waves className={`w-4 h-4 ${pumpIsOn ? 'text-emerald-500' : 'text-stone-400'}`} />
                {pumpIsOn ? 'RUNNING' : 'IDLE'}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-earth-50 dark:bg-emerald-950/35 border border-earth-200/70 dark:border-emerald-900/70">
              <p className="text-xs text-stone-500 dark:text-stone-400">Control Mode</p>
              <p className="text-lg font-extrabold mt-0.5 uppercase">{pumpMode}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-earth-50 dark:bg-emerald-950/35 border border-earth-200/70 dark:border-emerald-900/70 col-span-2">
              <p className="text-xs text-stone-500 dark:text-stone-400">Next Scheduled Watering</p>
              <p className="text-base font-extrabold mt-0.5">
                {statusData?.nextSchedule
                  ? `${statusData.nextSchedule.name} at ${statusData.nextSchedule.time} (${statusData.nextSchedule.durationSeconds}s)`
                  : 'No active schedules configured'}
              </p>
            </div>
          </div>

          {/* Live Adaptive Threshold Checks */}
          <div className="space-y-2.5 mt-1">
            {[
              {
                label: 'Water Level Safety Lock',
                desc: `Current ${currentWater}% vs minimum ${thresholds.minWaterLevel}%`,
                ok: !waterTooLow,
                tag: waterTooLow ? 'LOCKED' : 'SAFE',
                color: waterTooLow ? 'red' : 'green',
              },
              {
                label: 'High Humidity Skip Rule',
                desc: `Skips misting when humidity ≥ ${thresholds.highHumiditySkip}%`,
                ok: (latestReading?.humidity ?? 0) < thresholds.highHumiditySkip,
                tag:
                  (latestReading?.humidity ?? 0) >= thresholds.highHumiditySkip
                    ? 'SKIP ACTIVE'
                    : 'NORMAL',
                color:
                  (latestReading?.humidity ?? 0) >= thresholds.highHumiditySkip ? 'blue' : 'green',
              },
              {
                label: 'High Temperature Boost',
                desc: `Extends run ×${thresholds.highTempBoostFactor} when temp ≥ ${thresholds.highTempBoostTemp}°C`,
                ok: true,
                tag:
                  (latestReading?.temperature ?? 0) >= thresholds.highTempBoostTemp
                    ? 'BOOST ACTIVE'
                    : 'STANDBY',
                color:
                  (latestReading?.temperature ?? 0) >= thresholds.highTempBoostTemp
                    ? 'yellow'
                    : 'stone',
              },
              {
                label: 'Max Pump Runtime Limit',
                desc: `Hardware & cloud auto-stop after ${thresholds.maxPumpRunSeconds}s`,
                ok: true,
                tag: 'ARMED',
                color: 'green',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-earth-200/70 dark:border-emerald-900/70"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-stone-900 dark:text-stone-100">{item.label}</p>
                  <p className="text-xs text-stone-500 dark:text-stone-400">{item.desc}</p>
                </div>
                <Badge color={item.color} className="shrink-0">{item.tag}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Watering Schedules CRUD */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-brand-700 dark:text-brand-400" />
              {t('schedulesTitle')}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              In Automatic mode, enabled schedules adapt dynamically to humidity and temperature.
            </p>
          </div>
          <Button
            onClick={() => {
              setEditingSchedule(null);
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            {t('addSchedule')}
          </Button>
        </div>

        {schedules.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No watering schedules"
            description="Create a daily schedule so Fodder Sense mists your trays automatically."
            action={<Button onClick={() => setModalOpen(true)}>Add First Schedule</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schedules.map((sch) => (
              <div
                key={sch.id}
                className={`p-4 rounded-2xl border transition ${
                  sch.enabled
                    ? 'bg-earth-50/70 dark:bg-emerald-950/30 border-earth-200 dark:border-emerald-900'
                    : 'bg-stone-50 dark:bg-stone-900/40 border-stone-200 dark:border-stone-800 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-extrabold tabular-nums text-brand-800 dark:text-brand-300">
                        {sch.time}
                      </span>
                      {sch.adaptiveEnabled && <Badge color="green">Adaptive</Badge>}
                    </div>
                    <h3 className="font-bold text-stone-900 dark:text-stone-100 mt-1">{sch.name}</h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      {formatDuration(sch.durationSeconds)} • {formatDaysOfWeek(sch.daysOfWeek)}
                    </p>
                  </div>
                  <Toggle
                    checked={sch.enabled}
                    onChange={(val) => handleToggleSchedule(sch, val)}
                    label={`Enable ${sch.name}`}
                  />
                </div>
                {sch.lastOutcome && (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-2.5 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">Last: {sch.lastOutcome}</span>
                  </p>
                )}
                <div className="flex items-center justify-end gap-1.5 mt-3 pt-2.5 border-t border-earth-200/60 dark:border-emerald-900/60">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingSchedule(sch);
                      setModalOpen(true);
                    }}
                  >
                    <Edit3 className="w-3.5 h-3.5" /> {t('edit')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                    onClick={() => setDeletingSchedule(sch)}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> {t('delete')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Pump Activity Logs */}
      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-extrabold flex items-center gap-2 mb-4">
          <Droplets className="w-5 h-5 text-sky-500" />
          {t('pumpHistory')}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-stone-500 dark:text-stone-400 border-b border-earth-200 dark:border-emerald-950">
              <tr>
                <th className="py-3 pr-4">Time</th>
                <th className="py-3 pr-4">Action</th>
                <th className="py-3 pr-4">Mode</th>
                <th className="py-3 pr-4">Duration</th>
                <th className="py-3 pr-4">Water</th>
                <th className="py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-earth-100 dark:divide-emerald-950/70">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-earth-50/70 dark:hover:bg-emerald-950/20">
                  <td className="py-3 pr-4 whitespace-nowrap text-xs text-stone-500">
                    {formatDateTime(l.startedAt)}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge
                      color={
                        l.action === 'ON' ? 'green' : l.action === 'SKIPPED' ? 'yellow' : 'stone'
                      }
                    >
                      {l.action}
                    </Badge>
                  </td>
                  <td className="py-3 pr-4 uppercase text-xs font-semibold">{l.mode}</td>
                  <td className="py-3 pr-4 tabular-nums">
                    {l.durationSeconds ? `${l.durationSeconds}s` : '—'}
                  </td>
                  <td className="py-3 pr-4 tabular-nums">
                    {l.estimatedWaterLiters ? `${l.estimatedWaterLiters} L` : '—'}
                  </td>
                  <td className="py-3 text-stone-600 dark:text-stone-300">{l.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <ScheduleModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingSchedule(null);
        }}
        onSave={handleSaveSchedule}
        initialData={editingSchedule}
        saving={savingSchedule}
      />

      <ConfirmDialog
        open={Boolean(deletingSchedule)}
        onClose={() => setDeletingSchedule(null)}
        onConfirm={handleDeleteSchedule}
        danger
        title="Delete Watering Schedule"
        message={`Are you sure you want to delete "${deletingSchedule?.name}"?`}
        confirmLabel="Delete"
      />
    </div>
  );
}
