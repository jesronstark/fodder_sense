import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Droplets,
  Power,
  ShieldAlert,
  Sprout,
  Thermometer,
  Waves,
} from 'lucide-react';
import api from '../api/client';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, Skeleton, Toggle } from '../components/ui';
import WaterTankGraphic from '../components/dashboard/WaterTankGraphic';
import MiniTrendChart from '../components/dashboard/MiniTrendChart';
import { formatCountdown, formatRelativeTime } from '../utils/formatters';

export default function DashboardPage() {
  const {
    latestReading,
    device,
    settings,
    overallStatus,
    trays,
    recentNotifications,
    liveBuffer,
    loadingSnapshot,
    setSettings,
  } = useSocket();
  const { t } = useLanguage();
  const { addToast } = useToast();

  const [trendData, setTrendData] = useState([]);
  const [togglingSystem, setTogglingSystem] = useState(false);
  const [tick, setTick] = useState(0);

  // Re-render relative "Last updated" label every 5s
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    api
      .get('/sensors/history?range=6h&limit=36')
      .then((res) => setTrendData(res.data.data.readings || []))
      .catch(() => {});
  }, []);

  const combinedTrends = [...trendData, ...liveBuffer].slice(-40);
  const pumpState = device?.currentPumpState || { isOn: false };
  const thresholds = settings?.thresholds || {
    minWaterLevel: 20,
    warningWaterLevel: 35,
    minTemp: 18,
    maxTemp: 32,
  };

  const handleToggleSystem = async (enabled) => {
    setTogglingSystem(true);
    try {
      const res = await api.patch('/automation/system', { enabled });
      setSettings(res.data.data.settings);
      addToast({
        title: enabled ? 'System Turned ON' : 'System Turned OFF',
        severity: enabled ? 'success' : 'warning',
      });
    } catch (err) {
      addToast({ title: 'Could not update system', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setTogglingSystem(false);
    }
  };

  const statusColor =
    overallStatus?.level === 'healthy'
      ? 'green'
      : overallStatus?.level === 'warning'
      ? 'yellow'
      : 'red';

  const statusIcon =
    overallStatus?.level === 'healthy' ? (
      <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
    ) : overallStatus?.level === 'warning' ? (
      <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400" />
    ) : (
      <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400" />
    );

  const statusBannerStyle =
    overallStatus?.level === 'healthy'
      ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
      : overallStatus?.level === 'warning'
      ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
      : 'bg-red-50/90 dark:bg-red-950/40 border-red-200 dark:border-red-800';

  if (loadingSnapshot) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Status & Master System Toggle Banner */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className={`rounded-3xl border p-5 sm:p-6 shadow-soft flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 ${statusBannerStyle}`}
      >
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#121c16] shadow-sm flex items-center justify-center shrink-0">
            {statusIcon}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-stone-50">
                {settings?.farmName || t('dashTitle')}
              </h1>
              <Badge color={statusColor} dot>
                {overallStatus?.label || t('healthy')}
              </Badge>
            </div>
            <p className="text-sm text-stone-600 dark:text-stone-300 mt-1">
              {overallStatus?.reasons?.length
                ? overallStatus.reasons.join(' • ')
                : 'All growing conditions are within ideal hydroponic fodder thresholds.'}
            </p>
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 dark:text-stone-400 mt-2"
              data-tick={tick}
            >
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {t('lastUpdated')}: {formatRelativeTime(latestReading?.recordedAt)}
              </span>
              <span>Mode: <strong className="uppercase">{settings?.pumpMode || 'auto'}</strong></span>
              <span>Device: <strong>{device?.deviceId || '—'}</strong></span>
            </div>
          </div>
        </div>

        {/* Big Farmer-Friendly System ON/OFF Control */}
        <div className="flex items-center justify-between lg:justify-end gap-4 bg-white/90 dark:bg-[#121c16] rounded-2xl px-5 py-3.5 border border-white/60 dark:border-emerald-900 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                settings?.systemEnabled
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300'
                  : 'bg-stone-200 text-stone-500 dark:bg-stone-800'
              }`}
            >
              <Power className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-stone-900 dark:text-stone-50">
                {settings?.systemEnabled ? t('systemOn') : t('systemOff')}
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Master farm switch
              </p>
            </div>
          </div>
          <Toggle
            size="lg"
            checked={Boolean(settings?.systemEnabled)}
            disabled={togglingSystem}
            onChange={handleToggleSystem}
            label="Toggle hydroponic system power"
          />
        </div>
      </motion.div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Temperature */}
        <Card hover className="p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-stone-500 dark:text-stone-400">
                {t('temperature')}
              </p>
              <p className="text-4xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50 tabular-nums mt-1">
                {latestReading ? `${latestReading.temperature}°C` : '—'}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center">
              <Thermometer className="w-6 h-6" />
            </div>
          </div>
          <div className="mt-3">
            <Badge
              color={
                !latestReading
                  ? 'stone'
                  : latestReading.temperature > thresholds.maxTemp ||
                    latestReading.temperature < thresholds.minTemp
                  ? 'yellow'
                  : 'green'
              }
            >
              Ideal {thresholds.minTemp}–{thresholds.maxTemp}°C
            </Badge>
          </div>
          <div className="mt-3 -mx-1">
            <MiniTrendChart data={combinedTrends} dataKey="temperature" color="#f97316" unit="°C" />
          </div>
        </Card>

        {/* Humidity */}
        <Card hover className="p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-stone-500 dark:text-stone-400">
                {t('humidity')}
              </p>
              <p className="text-4xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50 tabular-nums mt-1">
                {latestReading ? `${latestReading.humidity}%` : '—'}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Droplets className="w-6 h-6" />
            </div>
          </div>
          <div className="mt-3">
            <Badge
              color={
                !latestReading
                  ? 'stone'
                  : latestReading.humidity >= thresholds.highHumiditySkip
                  ? 'blue'
                  : 'green'
              }
            >
              {latestReading && latestReading.humidity >= thresholds.highHumiditySkip
                ? 'High — Skip Mist'
                : `Auto skip ≥ ${thresholds.highHumiditySkip}%`}
            </Badge>
          </div>
          <div className="mt-3 -mx-1">
            <MiniTrendChart data={combinedTrends} dataKey="humidity" color="#16a34a" unit="%" />
          </div>
        </Card>

        {/* Water Level with Animated Tank */}
        <Card hover className="p-5 flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1 flex flex-col justify-between h-full">
            <div>
              <p className="text-sm font-semibold text-stone-500 dark:text-stone-400">
                {t('waterLevel')}
              </p>
              <p className="text-4xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50 tabular-nums mt-1">
                {latestReading ? `${Math.round(latestReading.waterLevel)}%` : '—'}
              </p>
            </div>
            <div className="mt-3 space-y-2">
              <Badge
                color={
                  !latestReading
                    ? 'stone'
                    : latestReading.waterLevel < thresholds.minWaterLevel
                    ? 'red'
                    : latestReading.waterLevel < thresholds.warningWaterLevel
                    ? 'yellow'
                    : 'blue'
                }
                dot
              >
                {!latestReading
                  ? 'No Data'
                  : latestReading.waterLevel < thresholds.minWaterLevel
                  ? 'Critical Low'
                  : latestReading.waterLevel < thresholds.warningWaterLevel
                  ? 'Refill Soon'
                  : 'Tank Healthy'}
              </Badge>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {latestReading?.waterLevelCm ? `${latestReading.waterLevelCm} cm depth` : `Min safe: ${thresholds.minWaterLevel}%`}
              </p>
            </div>
          </div>

          <WaterTankGraphic
            level={latestReading?.waterLevel ?? 0}
            minLevel={thresholds.minWaterLevel}
            warningLevel={thresholds.warningWaterLevel}
          />
        </Card>

        {/* Pump Status with Glowing Indicator */}
        <Card hover className="p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-stone-500 dark:text-stone-400">
                {t('pumpStatus')}
              </p>
              <p
                className={`text-4xl font-extrabold tracking-tight mt-1 ${
                  pumpState.isOn
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-stone-700 dark:text-stone-300'
                }`}
              >
                {pumpState.isOn ? 'ON' : 'OFF'}
              </p>
            </div>

            <div className="relative flex items-center justify-center w-14 h-14">
              {pumpState.isOn && (
                <span className="absolute inset-0 rounded-full bg-emerald-400/50 animate-pulseRing" />
              )}
              <div
                className={`relative w-12 h-12 rounded-full flex items-center justify-center transition ${
                  pumpState.isOn
                    ? 'bg-emerald-500 text-white shadow-glow'
                    : 'bg-stone-200 dark:bg-stone-800 text-stone-500 dark:text-stone-400'
                }`}
              >
                <Waves className="w-6 h-6" />
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-1.5">
            <Badge color={pumpState.isOn ? 'green' : 'stone'} dot>
              Mode: {settings?.pumpMode === 'manual' ? t('manualMode') : t('autoMode')}
            </Badge>
            <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-2">
              {pumpState.reason || 'Standing by for next schedule.'}
            </p>
          </div>

          <Link to="/automation" className="mt-3">
            <Button variant="secondary" size="sm" className="w-full justify-between">
              <span>Open Pump Controls</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </Card>
      </div>

      {/* Bottom Row: Tray Overview & Recent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Tray Progress Quick Summary */}
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <Sprout className="w-5 h-5 text-brand-700 dark:text-brand-400" />
              {t('trayOverview')}
            </h2>
            <Link
              to="/growth"
              className="text-sm font-semibold text-brand-700 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
            >
              {t('viewAll')} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="space-y-4">
            {trays.map((tray) => {
              const g = tray.growth || { dayNumber: 0, progressPercent: 0, stage: 'empty', hoursRemaining: 0 };
              return (
                <div
                  key={tray.trayNumber}
                  className="p-4 rounded-2xl bg-earth-50/90 dark:bg-emerald-950/35 border border-earth-200/70 dark:border-emerald-900/70"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div>
                      <h3 className="font-bold text-stone-900 dark:text-stone-100">{tray.name}</h3>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {tray.seedType} • {t('dayOf', { day: g.dayNumber, total: tray.cycleDays })}
                      </p>
                    </div>
                    <Badge color={g.stage === 'ready' ? 'yellow' : g.stage === 'empty' ? 'stone' : 'green'}>
                      {t(`stage_${g.stage}`)}
                    </Badge>
                  </div>
                  <div className="w-full h-3 rounded-full bg-stone-200 dark:bg-emerald-950 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        g.stage === 'ready' ? 'bg-amber-500' : 'bg-brand-600'
                      }`}
                      style={{ width: `${g.progressPercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 mt-2">
                    <span>{g.progressPercent}% complete</span>
                    <span className="font-semibold text-brand-700 dark:text-brand-400">
                      {g.isReady ? t('readyToHarvest') : formatCountdown(g.hoursRemaining)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Quick Alerts Summary */}
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              {t('recentAlerts')}
            </h2>
            <Link
              to="/notifications"
              className="text-sm font-semibold text-brand-700 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
            >
              {t('viewAll')} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {recentNotifications.length === 0 ? (
            <div className="py-10 text-center text-sm text-stone-500">{t('noAlerts')}</div>
          ) : (
            <div className="space-y-2.5">
              {recentNotifications.slice(0, 5).map((n) => (
                <div
                  key={n.id}
                  className="p-3.5 rounded-2xl bg-earth-50/80 dark:bg-emerald-950/30 border border-earth-200/60 dark:border-emerald-900/60 flex items-start gap-3"
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                      n.severity === 'critical'
                        ? 'bg-red-500'
                        : n.severity === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                        {n.title}
                      </p>
                      <span className="text-[11px] text-stone-400 shrink-0">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 line-clamp-2">
                      {n.message}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
