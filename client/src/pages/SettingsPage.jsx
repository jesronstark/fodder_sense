import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  BellRing,
  Droplets,
  Gauge,
  Leaf,
  Mail,
  MapPin,
  Power,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Timer,
  Waves,
} from 'lucide-react';
import api from '../api/client';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, PageHeader, Skeleton, Toggle } from '../components/ui';

const NUMERIC_FIELDS = [
  'minWaterLevel',
  'warningWaterLevel',
  'minTemp',
  'maxTemp',
  'highHumiditySkip',
  'highTempBoostTemp',
  'highTempBoostFactor',
  'maxPumpRunSeconds',
  'sensorOfflineTimeoutSeconds',
  'traditionalBaselineLitersPerDay',
  'pumpFlowRateLitersPerMinute',
  'defaultCycleDays',
  'tankHeightCm',
];

const DEFAULT_FORM = {
  farmName: '',
  farmLocation: '',
  systemEnabled: true,
  pumpMode: 'auto',
  demoMode: true,
  minWaterLevel: 20,
  warningWaterLevel: 35,
  minTemp: 18,
  maxTemp: 32,
  highHumiditySkip: 85,
  highTempBoostTemp: 29,
  highTempBoostFactor: 1.5,
  maxPumpRunSeconds: 180,
  sensorOfflineTimeoutSeconds: 120,
  traditionalBaselineLitersPerDay: 50,
  pumpFlowRateLitersPerMinute: 2.4,
  defaultCycleDays: 8,
  tankHeightCm: 42,
  emailEnabled: false,
  emailTo: '',
};

function settingsToForm(settings) {
  if (!settings) return { ...DEFAULT_FORM };
  const t = settings.thresholds || {};
  const w = settings.waterConfig || {};
  const a = settings.alerts || {};
  const pick = (value, fallback) => (value === undefined || value === null ? fallback : value);
  return {
    farmName: settings.farmName || '',
    farmLocation: settings.farmLocation || '',
    systemEnabled: pick(settings.systemEnabled, true),
    pumpMode: settings.pumpMode || 'auto',
    demoMode: pick(settings.demoMode, false),
    minWaterLevel: pick(t.minWaterLevel, DEFAULT_FORM.minWaterLevel),
    warningWaterLevel: pick(t.warningWaterLevel, DEFAULT_FORM.warningWaterLevel),
    minTemp: pick(t.minTemp, DEFAULT_FORM.minTemp),
    maxTemp: pick(t.maxTemp, DEFAULT_FORM.maxTemp),
    highHumiditySkip: pick(t.highHumiditySkip, DEFAULT_FORM.highHumiditySkip),
    highTempBoostTemp: pick(t.highTempBoostTemp, DEFAULT_FORM.highTempBoostTemp),
    highTempBoostFactor: pick(t.highTempBoostFactor, DEFAULT_FORM.highTempBoostFactor),
    maxPumpRunSeconds: pick(t.maxPumpRunSeconds, DEFAULT_FORM.maxPumpRunSeconds),
    sensorOfflineTimeoutSeconds: pick(
      t.sensorOfflineTimeoutSeconds,
      DEFAULT_FORM.sensorOfflineTimeoutSeconds
    ),
    traditionalBaselineLitersPerDay: pick(
      w.traditionalBaselineLitersPerDay,
      DEFAULT_FORM.traditionalBaselineLitersPerDay
    ),
    pumpFlowRateLitersPerMinute: pick(
      w.pumpFlowRateLitersPerMinute,
      DEFAULT_FORM.pumpFlowRateLitersPerMinute
    ),
    defaultCycleDays: pick(w.defaultCycleDays, DEFAULT_FORM.defaultCycleDays),
    tankHeightCm: pick(w.tankHeightCm, DEFAULT_FORM.tankHeightCm),
    emailEnabled: pick(a.emailEnabled, false),
    emailTo: a.emailTo || '',
  };
}

function NumberField({ id, label, hint, unit, value, onChange, error, min, max, step = 1, icon: Icon }) {
  return (
    <div>
      <label htmlFor={id} className="label-text flex items-center gap-1.5">
        {Icon && <Icon className="w-3.5 h-3.5 text-stone-400" />}
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={`input-field tabular-nums ${unit ? 'pr-14' : ''} ${
            error ? 'border-red-400 dark:border-red-700 focus:border-red-500' : ''
          }`}
        />
        {unit && (
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-stone-400">
            {unit}
          </span>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1 text-xs text-stone-500 dark:text-stone-400 leading-snug">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function SectionTitle({ icon: Icon, title, description, tone = 'brand', right }) {
  const tones = {
    brand: 'bg-brand-100 dark:bg-emerald-950 text-brand-700 dark:text-brand-300',
    amber: 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300',
    sky: 'bg-sky-100 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300',
  };
  return (
    <div className="flex items-start justify-between gap-3 mb-5">
      <div className="flex items-start gap-3">
        <span className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${tones[tone]}`}>
          <Icon className="w-5 h-5" />
        </span>
        <div>
          <h2 className="font-bold text-base text-stone-900 dark:text-stone-100">{title}</h2>
          {description && (
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>
      {right}
    </div>
  );
}

export default function SettingsPage() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const { setSettings: broadcastSettings } = useSocket();

  const [initialForm, setInitialForm] = useState(DEFAULT_FORM);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  const loadSettings = useCallback(async () => {
    setLoadError('');
    setLoading(true);
    try {
      const res = await api.get('/settings');
      const data = res.data.data;
      const next = settingsToForm(data.settings);
      setInitialForm(next);
      setForm(next);
      setEmailConfigured(Boolean(data.emailConfigured));
      setErrors({});
    } catch (err) {
      setLoadError(err.friendlyMessage || 'Could not load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(initialForm),
    [form, initialForm]
  );

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (form.farmName.trim().length < 2) next.farmName = 'Farm name must be at least 2 characters.';
    if (form.farmLocation.trim().length > 120) next.farmLocation = 'Keep the location under 120 characters.';

    const ranges = {
      minWaterLevel: [0, 100, 'Between 0 and 100%'],
      warningWaterLevel: [0, 100, 'Between 0 and 100%'],
      minTemp: [-10, 60, 'Between -10 and 60°C'],
      maxTemp: [-10, 60, 'Between -10 and 60°C'],
      highHumiditySkip: [0, 100, 'Between 0 and 100%'],
      highTempBoostTemp: [0, 60, 'Between 0 and 60°C'],
      highTempBoostFactor: [1, 4, 'Between 1× and 4×'],
      maxPumpRunSeconds: [5, 1800, 'Between 5 and 1800 seconds'],
      sensorOfflineTimeoutSeconds: [15, 3600, 'Between 15 and 3600 seconds'],
      traditionalBaselineLitersPerDay: [1, 1000, 'Between 1 and 1000 litres'],
      pumpFlowRateLitersPerMinute: [0.1, 50, 'Between 0.1 and 50 L/min'],
      defaultCycleDays: [4, 20, 'Between 4 and 20 days'],
      tankHeightCm: [5, 300, 'Between 5 and 300 cm'],
    };

    const numbers = {};
    for (const key of NUMERIC_FIELDS) {
      const raw = form[key];
      const num = Number(raw);
      const [min, max, message] = ranges[key];
      if (raw === '' || raw === null || raw === undefined || Number.isNaN(num)) {
        next[key] = 'Enter a number.';
        continue;
      }
      if (num < min || num > max) {
        next[key] = message;
        continue;
      }
      numbers[key] = num;
    }

    for (const intKey of ['maxPumpRunSeconds', 'sensorOfflineTimeoutSeconds', 'defaultCycleDays']) {
      if (numbers[intKey] !== undefined && !Number.isInteger(numbers[intKey])) {
        next[intKey] = 'Use a whole number.';
      }
    }

    if (
      numbers.minWaterLevel !== undefined &&
      numbers.warningWaterLevel !== undefined &&
      numbers.minWaterLevel >= numbers.warningWaterLevel
    ) {
      next.warningWaterLevel = 'Warning level must be higher than the minimum safe level.';
    }
    if (
      numbers.minTemp !== undefined &&
      numbers.maxTemp !== undefined &&
      numbers.minTemp >= numbers.maxTemp
    ) {
      next.maxTemp = 'Maximum temperature must be higher than the minimum.';
    }

    if (form.emailEnabled && !/^\S+@\S+\.\S+$/.test(form.emailTo.trim())) {
      next.emailTo = 'Enter a valid alert recipient email address.';
    } else if (form.emailTo.trim() && !/^\S+@\S+\.\S+$/.test(form.emailTo.trim())) {
      next.emailTo = 'Enter a valid email address, or leave this blank.';
    }

    setErrors(next);
    return next;
  };

  const handleSave = async (e) => {
    e?.preventDefault?.();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      addToast({
        title: 'Please fix the highlighted fields',
        message: 'Some values are out of range or missing.',
        severity: 'warning',
      });
      const firstKey = Object.keys(nextErrors)[0];
      document.getElementById(firstKey)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const payload = {
      farmName: form.farmName.trim(),
      farmLocation: form.farmLocation.trim(),
      systemEnabled: form.systemEnabled,
      pumpMode: form.pumpMode,
      demoMode: form.demoMode,
      thresholds: {
        minWaterLevel: Number(form.minWaterLevel),
        warningWaterLevel: Number(form.warningWaterLevel),
        minTemp: Number(form.minTemp),
        maxTemp: Number(form.maxTemp),
        highHumiditySkip: Number(form.highHumiditySkip),
        highTempBoostTemp: Number(form.highTempBoostTemp),
        highTempBoostFactor: Number(form.highTempBoostFactor),
        maxPumpRunSeconds: Number(form.maxPumpRunSeconds),
        sensorOfflineTimeoutSeconds: Number(form.sensorOfflineTimeoutSeconds),
      },
      waterConfig: {
        traditionalBaselineLitersPerDay: Number(form.traditionalBaselineLitersPerDay),
        pumpFlowRateLitersPerMinute: Number(form.pumpFlowRateLitersPerMinute),
        defaultCycleDays: Number(form.defaultCycleDays),
        tankHeightCm: Number(form.tankHeightCm),
      },
      alerts: {
        emailEnabled: form.emailEnabled,
        emailTo: form.emailTo.trim(),
      },
    };

    setSaving(true);
    try {
      const res = await api.patch('/settings', payload);
      const data = res.data.data;
      const next = settingsToForm(data.settings);
      setInitialForm(next);
      setForm(next);
      setEmailConfigured(Boolean(data.emailConfigured));
      if (broadcastSettings) broadcastSettings(data.settings);
      addToast({
        title: 'Settings saved',
        message: 'New thresholds and preferences apply to live automation immediately.',
        severity: 'success',
      });
    } catch (err) {
      const details = err.response?.data?.details;
      if (Array.isArray(details) && details.length) {
        const map = {};
        details.forEach((d) => {
          const key = d.field.split('.').pop();
          map[key] = d.message;
        });
        setErrors((prev) => ({ ...prev, ...map }));
      }
      addToast({
        title: 'Could not save settings',
        message: err.friendlyMessage,
        severity: 'critical',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(initialForm);
    setErrors({});
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-full max-w-md" />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-80 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('navSettings')} subtitle="Farm profile, automation thresholds & alerts" />
        <Card className="p-8 text-center">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h2 className="font-bold text-stone-900 dark:text-stone-100">Could not load settings</h2>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">{loadError}</p>
          <Button className="mt-5" onClick={loadSettings}>
            <RotateCcw className="w-4 h-4" /> Try again
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6" noValidate>
      <PageHeader
        title={t('navSettings')}
        subtitle="Tune the adaptive watering engine and keep farm details up to date."
        actions={
          <>
            {isDirty && (
              <Badge color="yellow" dot>
                Unsaved changes
              </Badge>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={handleReset}
              disabled={!isDirty || saving}
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </Button>
            <Button type="submit" loading={saving} disabled={!isDirty && !saving}>
              <Save className="w-4 h-4" />
              {saving ? 'Saving…' : t('save')}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Farm identity */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-5 sm:p-6 h-full">
            <SectionTitle
              icon={Leaf}
              title="Farm details"
              description="Shown on the dashboard header and in reports."
            />
            <div className="space-y-4">
              <div>
                <label htmlFor="farmName" className="label-text flex items-center gap-1.5">
                  <Leaf className="w-3.5 h-3.5 text-stone-400" /> Farm name
                </label>
                <input
                  id="farmName"
                  type="text"
                  value={form.farmName}
                  onChange={(e) => setField('farmName', e.target.value)}
                  placeholder="e.g. Fodder Sense Indoor Farm"
                  aria-invalid={Boolean(errors.farmName)}
                  className={`input-field ${errors.farmName ? 'border-red-400 dark:border-red-700' : ''}`}
                />
                {errors.farmName && (
                  <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{errors.farmName}</p>
                )}
              </div>
              <div>
                <label htmlFor="farmLocation" className="label-text flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-stone-400" /> Location
                </label>
                <input
                  id="farmLocation"
                  type="text"
                  value={form.farmLocation}
                  onChange={(e) => setField('farmLocation', e.target.value)}
                  placeholder="Village / town, district"
                  aria-invalid={Boolean(errors.farmLocation)}
                  className={`input-field ${errors.farmLocation ? 'border-red-400 dark:border-red-700' : ''}`}
                />
                {errors.farmLocation && (
                  <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{errors.farmLocation}</p>
                )}
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Operation modes */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <Card className="p-5 sm:p-6 h-full">
            <SectionTitle
              icon={Power}
              title="Operation modes"
              description="Saved with the Save Changes button below."
              tone="amber"
            />
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-earth-50 dark:bg-emerald-950/40 border border-earth-100 dark:border-emerald-950">
                <div>
                  <p className="text-sm font-bold text-stone-900 dark:text-stone-100">Master system switch</p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                    When OFF, schedules are paused, manual pumping is blocked and any running pump
                    is stopped safely.
                  </p>
                </div>
                <Toggle
                  checked={form.systemEnabled}
                  onChange={(v) => setField('systemEnabled', v)}
                  label="Master system switch"
                />
              </div>

              <div className="p-4 rounded-2xl bg-earth-50 dark:bg-emerald-950/40 border border-earth-100 dark:border-emerald-950">
                <p className="text-sm font-bold text-stone-900 dark:text-stone-100 mb-0.5">Pump control mode</p>
                <p className="text-xs text-stone-500 dark:text-stone-400 mb-3 leading-relaxed">
                  Automatic follows your schedules and adaptive rules. Manual unlocks the pump
                  switch on the Automation page.
                </p>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pump control mode">
                  {[
                    { value: 'auto', label: 'Automatic', icon: Sparkles },
                    { value: 'manual', label: 'Manual', icon: Gauge },
                  ].map(({ value, label, icon: Icon }) => {
                    const active = form.pumpMode === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setField('pumpMode', value)}
                        className={`flex items-center justify-center gap-2 px-3 py-3 rounded-xl text-sm font-bold border transition ${
                          active
                            ? 'bg-brand-700 text-white border-brand-700 shadow-sm'
                            : 'bg-white dark:bg-[#121c16] text-stone-600 dark:text-stone-300 border-earth-200 dark:border-emerald-900 hover:border-brand-400'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-earth-50 dark:bg-emerald-950/40 border border-earth-100 dark:border-emerald-950">
                <div>
                  <p className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    Demo Mode
                    {form.demoMode && <Badge color="earth">Simulated sensors</Badge>}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                    Generates realistic ESP32 readings every few seconds so you can explore the
                    dashboard without hardware. Turn OFF when your physical controller is connected.
                  </p>
                </div>
                <Toggle
                  checked={form.demoMode}
                  onChange={(v) => setField('demoMode', v)}
                  label="Demo Mode"
                />
              </div>
            </div>
          </Card>
        </motion.div>
      </div>

      {/* Thresholds */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
        <Card className="p-5 sm:p-6">
          <SectionTitle
            icon={ShieldCheck}
            title="Water safety & adaptive thresholds"
            description="The automation engine checks these rules every 5 seconds and before every pump start."
            right={<Badge color="green">Safety enforced by server</Badge>}
          />

          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-3 flex items-center gap-2">
                <Waves className="w-4 h-4 text-sky-500" /> Tank water levels
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <NumberField
                  id="minWaterLevel"
                  label="Minimum safe level"
                  unit="%"
                  min={0}
                  max={100}
                  value={form.minWaterLevel}
                  onChange={(v) => setField('minWaterLevel', v)}
                  error={errors.minWaterLevel}
                  hint="Pump is blocked and stopped below this level."
                />
                <NumberField
                  id="warningWaterLevel"
                  label="Low-water warning"
                  unit="%"
                  min={0}
                  max={100}
                  value={form.warningWaterLevel}
                  onChange={(v) => setField('warningWaterLevel', v)}
                  error={errors.warningWaterLevel}
                  hint="Raises a “tank getting low” alert. Must be above the minimum."
                />
                <NumberField
                  id="maxPumpRunSeconds"
                  label="Max pump runtime"
                  unit="sec"
                  min={5}
                  max={1800}
                  value={form.maxPumpRunSeconds}
                  onChange={(v) => setField('maxPumpRunSeconds', v)}
                  error={errors.maxPumpRunSeconds}
                  icon={Timer}
                  hint="Hard safety cap for any pump run (manual or automatic)."
                />
                <NumberField
                  id="sensorOfflineTimeoutSeconds"
                  label="Offline timeout"
                  unit="sec"
                  min={15}
                  max={3600}
                  value={form.sensorOfflineTimeoutSeconds}
                  onChange={(v) => setField('sensorOfflineTimeoutSeconds', v)}
                  error={errors.sensorOfflineTimeoutSeconds}
                  hint="Flags the controller offline after this long without telemetry."
                />
              </div>
            </div>

            <div className="pt-5 border-t border-earth-100 dark:border-emerald-950">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-3 flex items-center gap-2">
                <Thermometer className="w-4 h-4 text-amber-500" /> Climate comfort range
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <NumberField
                  id="minTemp"
                  label="Minimum temperature"
                  unit="°C"
                  min={-10}
                  max={60}
                  step={0.5}
                  value={form.minTemp}
                  onChange={(v) => setField('minTemp', v)}
                  error={errors.minTemp}
                  hint="Alerts when the grow room gets colder than this."
                />
                <NumberField
                  id="maxTemp"
                  label="Maximum temperature"
                  unit="°C"
                  min={-10}
                  max={60}
                  step={0.5}
                  value={form.maxTemp}
                  onChange={(v) => setField('maxTemp', v)}
                  error={errors.maxTemp}
                  hint="High-temperature alert threshold. Must be above the minimum."
                />
                <NumberField
                  id="highHumiditySkip"
                  label="High humidity skip"
                  unit="%"
                  min={0}
                  max={100}
                  value={form.highHumiditySkip}
                  onChange={(v) => setField('highHumiditySkip', v)}
                  error={errors.highHumiditySkip}
                  hint="Adaptive schedules are skipped when humidity is at or above this."
                />
                <div className="grid grid-cols-2 gap-3">
                  <NumberField
                    id="highTempBoostTemp"
                    label="Heat boost from"
                    unit="°C"
                    min={0}
                    max={60}
                    step={0.5}
                    value={form.highTempBoostTemp}
                    onChange={(v) => setField('highTempBoostTemp', v)}
                    error={errors.highTempBoostTemp}
                  />
                  <NumberField
                    id="highTempBoostFactor"
                    label="Boost factor"
                    unit="×"
                    min={1}
                    max={4}
                    step={0.1}
                    value={form.highTempBoostFactor}
                    onChange={(v) => setField('highTempBoostFactor', v)}
                    error={errors.highTempBoostFactor}
                  />
                </div>
              </div>
              <p className="mt-3 text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Example: at {Number(form.highTempBoostTemp) || 29}°C or above, a 60s adaptive
                schedule runs for about{' '}
                {Math.min(
                  Number(form.maxPumpRunSeconds) || 180,
                  Math.round(60 * (Number(form.highTempBoostFactor) || 1.5))
                )}
                s (still capped by max pump runtime).
              </p>
            </div>
          </div>
        </Card>
      </motion.div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Water calibration */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="p-5 sm:p-6 h-full">
            <SectionTitle
              icon={Droplets}
              title="Water analytics calibration"
              description="Used to estimate litres per pump run and compare against traditional flood watering."
              tone="sky"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <NumberField
                id="traditionalBaselineLitersPerDay"
                label="Traditional baseline"
                unit="L/day"
                min={1}
                max={1000}
                value={form.traditionalBaselineLitersPerDay}
                onChange={(v) => setField('traditionalBaselineLitersPerDay', v)}
                error={errors.traditionalBaselineLitersPerDay}
                hint="Water a flood-irrigation farmer would use for the same fodder."
              />
              <NumberField
                id="pumpFlowRateLitersPerMinute"
                label="Pump flow rate"
                unit="L/min"
                min={0.1}
                max={50}
                step={0.1}
                value={form.pumpFlowRateLitersPerMinute}
                onChange={(v) => setField('pumpFlowRateLitersPerMinute', v)}
                error={errors.pumpFlowRateLitersPerMinute}
                hint="Measured output of your misting pump. Litres = runtime × flow rate."
              />
              <NumberField
                id="defaultCycleDays"
                label="Default cycle length"
                unit="days"
                min={4}
                max={20}
                value={form.defaultCycleDays}
                onChange={(v) => setField('defaultCycleDays', v)}
                error={errors.defaultCycleDays}
                hint="Suggested length for new growth cycles (typically 7–8 days)."
              />
              <NumberField
                id="tankHeightCm"
                label="Tank height"
                unit="cm"
                min={5}
                max={300}
                value={form.tankHeightCm}
                onChange={(v) => setField('tankHeightCm', v)}
                error={errors.tankHeightCm}
                hint="Used to convert ultrasonic depth readings into tank percentage."
              />
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900 p-3.5 text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
              <Settings2 className="w-4 h-4 shrink-0 mt-0.5" />
              Changing the traditional baseline recalculates historical water savings so past
              reports stay consistent.
            </p>
          </Card>
        </motion.div>

        {/* Email alerts */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}>
          <Card className="p-5 sm:p-6 h-full">
            <SectionTitle
              icon={BellRing}
              title="Email alerts"
              description="Optionally send warning and critical alerts to your inbox (in-app alerts always work)."
              tone="amber"
              right={
                <Badge color={emailConfigured ? 'green' : 'stone'} dot>
                  {emailConfigured ? 'SMTP ready' : 'SMTP not configured'}
                </Badge>
              }
            />
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-earth-50 dark:bg-emerald-950/40 border border-earth-100 dark:border-emerald-950">
                <div>
                  <p className="text-sm font-bold text-stone-900 dark:text-stone-100">Email notifications</p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                    Sends critical and warning alerts to the address below.
                  </p>
                </div>
                <Toggle
                  checked={form.emailEnabled}
                  onChange={(v) => setField('emailEnabled', v)}
                  label="Email notifications"
                />
              </div>

              <div>
                <label htmlFor="emailTo" className="label-text flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-stone-400" /> Alert recipient
                </label>
                <input
                  id="emailTo"
                  type="email"
                  value={form.emailTo}
                  onChange={(e) => setField('emailTo', e.target.value)}
                  placeholder="owner@farm.com"
                  aria-invalid={Boolean(errors.emailTo)}
                  className={`input-field ${errors.emailTo ? 'border-red-400 dark:border-red-700' : ''}`}
                />
                {errors.emailTo ? (
                  <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{errors.emailTo}</p>
                ) : (
                  <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                    Used when email notifications are enabled.
                  </p>
                )}
              </div>

              {!emailConfigured && (
                <p className="flex items-start gap-2 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  To deliver emails, add SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM to the
                  server&apos;s <code className="font-mono">.env</code> file and restart the API.
                  In-app notifications work without SMTP.
                </p>
              )}
            </div>
          </Card>
        </motion.div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-1 pb-2">
        {isDirty && (
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400 sm:mr-auto">
            You have unsaved changes. They apply once you press Save Changes.
          </p>
        )}
        <Button type="button" variant="secondary" onClick={handleReset} disabled={!isDirty || saving}>
          <RotateCcw className="w-4 h-4" /> Reset
        </Button>
        <Button type="submit" loading={saving} disabled={!isDirty && !saving}>
          <Save className="w-4 h-4" />
          {saving ? 'Saving…' : t('save')}
        </Button>
      </div>
    </form>
  );
}
