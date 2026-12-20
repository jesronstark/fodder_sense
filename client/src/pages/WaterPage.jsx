import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Droplets,
  Leaf,
  RefreshCw,
  RotateCcw,
  Search,
  TrendingDown,
  Waves,
} from 'lucide-react';
import api from '../api/client';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '../components/ui';

const RANGE_OPTIONS = [
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
];

const BUCKET_META = [
  { key: 'today', labelKey: 'today', fallback: 'Today', accent: 'bg-brand-700 text-white' },
  { key: 'week', labelKey: 'thisWeek', fallback: 'This Week', accent: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' },
  { key: 'month', labelKey: 'thisMonth', fallback: 'This Month', accent: 'bg-earth-100 text-earth-800 dark:bg-emerald-950/60 dark:text-brand-300' },
  { key: 'allTime', labelKey: 'allTime', fallback: 'All Time', accent: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' },
];

function parseDateKey(dateKey) {
  return new Date(`${dateKey}T00:00:00`);
}

function formatRecordDate(dateKey) {
  if (!dateKey) return '—';
  return parseDateKey(dateKey).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatLiters(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function savingsColor(percent) {
  if (percent >= 60) return 'green';
  if (percent >= 30) return 'yellow';
  return 'stone';
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload || {};
  const saved = Math.max(0, (row.baselineLiters || 0) - (row.litersUsed || 0));
  return (
    <div className="rounded-2xl bg-white dark:bg-[#121c16] border border-earth-200 dark:border-emerald-900 shadow-xl px-4 py-3 text-xs">
      <p className="font-bold text-stone-900 dark:text-stone-100 mb-2">
        {payload[0]?.payload?.date ? formatRecordDate(row.date) : label}
      </p>
      <p className="flex items-center justify-between gap-6 text-stone-600 dark:text-stone-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-brand-600" /> Fodder Sense used
        </span>
        <span className="font-bold tabular-nums">{formatLiters(row.litersUsed)} L</span>
      </p>
      <p className="flex items-center justify-between gap-6 text-stone-600 dark:text-stone-300 mt-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-earth-300" /> Traditional baseline
        </span>
        <span className="font-bold tabular-nums">{formatLiters(row.baselineLiters)} L</span>
      </p>
      <p className="flex items-center justify-between gap-6 mt-2 pt-2 border-t border-earth-100 dark:border-emerald-950 text-brand-700 dark:text-brand-300">
        <span>Saved</span>
        <span className="font-extrabold tabular-nums">{formatLiters(saved)} L</span>
      </p>
    </div>
  );
}

export default function WaterPage() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const { socket } = useSocket();

  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  const [chartDays, setChartDays] = useState(14);
  const [daily, setDaily] = useState([]);
  const [dailyLoading, setDailyLoading] = useState(true);

  const [filters, setFilters] = useState({ search: '', startDate: '', endDate: '' });
  const [appliedFilters, setAppliedFilters] = useState({ search: '', startDate: '', endDate: '' });
  const [page, setPage] = useState(1);
  const [recordsData, setRecordsData] = useState({ records: [], total: 0, totalPages: 1 });
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [recordsError, setRecordsError] = useState('');
  const [exporting, setExporting] = useState(false);

  const refreshTimer = useRef(null);

  const loadSummary = useCallback(async () => {
    try {
      const res = await api.get('/water/summary');
      setSummary(res.data.data);
      setSummaryError('');
    } catch (err) {
      setSummaryError(err.friendlyMessage || 'Could not load water summary');
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadDaily = useCallback(async (days) => {
    setDailyLoading(true);
    try {
      const res = await api.get('/water/daily', { params: { days } });
      setDaily(res.data.data.days || []);
    } catch (_err) {
      setDaily([]);
    } finally {
      setDailyLoading(false);
    }
  }, []);

  const loadRecords = useCallback(async (targetPage, activeFilters) => {
    setRecordsLoading(true);
    setRecordsError('');
    try {
      const params = { page: targetPage, limit: 10 };
      if (activeFilters.search.trim()) params.search = activeFilters.search.trim();
      if (activeFilters.startDate) params.startDate = activeFilters.startDate;
      if (activeFilters.endDate) params.endDate = activeFilters.endDate;
      const res = await api.get('/water/records', { params });
      const data = res.data.data;
      setRecordsData({
        records: data.records || [],
        total: data.total || 0,
        totalPages: data.totalPages || 1,
      });
    } catch (err) {
      setRecordsError(err.friendlyMessage || 'Could not load usage records');
    } finally {
      setRecordsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    loadDaily(chartDays);
  }, [chartDays, loadDaily]);

  useEffect(() => {
    loadRecords(page, appliedFilters);
  }, [page, appliedFilters, loadRecords]);

  // Live refresh when a pump run is recorded (debounced to coalesce bursts).
  useEffect(() => {
    if (!socket) return undefined;
    const onWater = () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => {
        loadSummary();
        loadDaily(chartDays);
        loadRecords(page, appliedFilters);
      }, 600);
    };
    socket.on('water:updated', onWater);
    return () => {
      socket.off('water:updated', onWater);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [socket, chartDays, page, appliedFilters, loadSummary, loadDaily, loadRecords]);

  const applyFilters = (e) => {
    e.preventDefault();
    if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
      addToast({
        title: 'Check the date range',
        message: 'The start date must be on or before the end date.',
        severity: 'warning',
      });
      return;
    }
    setPage(1);
    setAppliedFilters({ ...filters });
  };

  const clearFilters = () => {
    const empty = { search: '', startDate: '', endDate: '' };
    setFilters(empty);
    setAppliedFilters(empty);
    setPage(1);
  };

  const hasFilters = Boolean(
    appliedFilters.search || appliedFilters.startDate || appliedFilters.endDate
  );

  const handleExport = async () => {
    setExporting(true);
    try {
      const params = {};
      if (appliedFilters.search.trim()) params.search = appliedFilters.search.trim();
      if (appliedFilters.startDate) params.startDate = appliedFilters.startDate;
      if (appliedFilters.endDate) params.endDate = appliedFilters.endDate;
      const res = await api.get('/water/export', { params, responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `fodder-sense-water-usage-${stamp}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      addToast({
        title: 'CSV downloaded',
        message: 'Your water usage report is ready.',
        severity: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Export failed',
        message: err.friendlyMessage || 'Could not download the CSV report.',
        severity: 'critical',
      });
    } finally {
      setExporting(false);
    }
  };

  const chartData = useMemo(
    () =>
      daily.map((d) => ({
        ...d,
        shortDate: parseDateKey(d.date).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
        }),
        weekday: parseDateKey(d.date).toLocaleDateString('en-IN', { weekday: 'short' }),
      })),
    [daily]
  );

  const allTime = summary?.allTime;
  const comparisonUsedPct = useMemo(() => {
    if (!allTime || !allTime.baselineLiters) return 0;
    return Math.min(100, Math.max(0, (allTime.litersUsed / allTime.baselineLiters) * 100));
  }, [allTime]);

  const rangeTotal = useMemo(() => {
    return daily.reduce(
      (acc, d) => ({
        used: acc.used + (d.litersUsed || 0),
        baseline: acc.baseline + (d.baselineLiters || 0),
      }),
      { used: 0, baseline: 0 }
    );
  }, [daily]);

  if (summaryLoading && !summary) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-full max-w-lg" />
        <Skeleton className="h-44 w-full" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-36 w-full" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('waterTitle')}
        subtitle={t('waterSubtitle')}
        actions={
          <Button variant="secondary" onClick={handleExport} loading={exporting}>
            <Download className="w-4 h-4" />
            {exporting ? 'Preparing…' : t('exportCsv')}
          </Button>
        }
      />

      {summaryError && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3.5 text-sm text-red-700 dark:text-red-300"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {summaryError}
          </span>
          <Button variant="secondary" size="sm" onClick={loadSummary}>
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </Button>
        </div>
      )}

      {/* Savings hero */}
      {summary && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-5 sm:p-6 overflow-hidden relative">
            <div
              className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-brand-100/60 dark:bg-emerald-900/20 blur-2xl"
              aria-hidden="true"
            />
            <div className="relative flex flex-col lg:flex-row lg:items-center gap-6">
              <div className="flex items-start gap-4 flex-1 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-white flex items-center justify-center shadow-glow shrink-0">
                  <Droplets className="w-7 h-7" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                    All-time water saved
                  </p>
                  <p className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50 tabular-nums">
                    {formatLiters(allTime?.litersSaved)}{' '}
                    <span className="text-lg sm:text-xl font-bold text-stone-500 dark:text-stone-400">
                      litres
                    </span>
                  </p>
                  <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                    Smart misting used{' '}
                    <span className="font-bold">{formatLiters(allTime?.litersUsed)} L</span> against a
                    traditional flood baseline of{' '}
                    <span className="font-bold">{formatLiters(allTime?.baselineLiters)} L</span> over{' '}
                    {allTime?.days || 0} recorded {allTime?.days === 1 ? 'day' : 'days'}.
                  </p>
                </div>
              </div>

              <div className="lg:w-80 shrink-0">
                <div className="flex items-center justify-between text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <TrendingDown className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    Water saved
                  </span>
                  <Badge color={savingsColor(allTime?.savingsPercent || 0)}>
                    {Number(allTime?.savingsPercent || 0).toFixed(1)}% less
                  </Badge>
                </div>
                <div
                  className="h-3.5 rounded-full bg-earth-200 dark:bg-emerald-950 overflow-hidden"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(allTime?.savingsPercent || 0)}
                  aria-label="Water saved versus traditional baseline"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-700 transition-all duration-700"
                    style={{ width: `${Math.max(2, Math.min(100, allTime?.savingsPercent || 0))}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                  <span>Fodder Sense uses {comparisonUsedPct.toFixed(0)}% of baseline</span>
                  <button
                    type="button"
                    onClick={() => {
                      loadSummary();
                      loadDaily(chartDays);
                      loadRecords(page, appliedFilters);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-brand-700 dark:text-brand-400 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Refresh
                  </button>
                </div>
              </div>
            </div>
          </Card>
        </motion.div>
      )}

      {/* Period summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {BUCKET_META.map((bucket, idx) => {
          const data = summary?.[bucket.key];
          if (!data) return null;
          return (
            <motion.div
              key={bucket.key}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * idx }}
            >
              <Card className="p-5 h-full">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-sm font-bold text-stone-800 dark:text-stone-100">
                    {t(bucket.labelKey) || bucket.fallback}
                  </p>
                  <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${bucket.accent}`}>
                    <Waves className="w-4 h-4" />
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold tabular-nums text-stone-900 dark:text-stone-50">
                    {formatLiters(data.litersUsed)}
                  </span>
                  <span className="text-xs font-semibold text-stone-500 dark:text-stone-400">L used</span>
                </div>
                <div className="mt-3 space-y-1.5 text-xs">
                  <p className="flex items-center justify-between gap-2">
                    <span className="text-stone-500 dark:text-stone-400">Saved vs baseline</span>
                    <span className="font-bold text-brand-700 dark:text-brand-400 tabular-nums">
                      {formatLiters(data.litersSaved)} L
                    </span>
                  </p>
                  <p className="flex items-center justify-between gap-2">
                    <span className="text-stone-500 dark:text-stone-400">Efficiency</span>
                    <Badge color={savingsColor(data.savingsPercent)}>
                      {Number(data.savingsPercent || 0).toFixed(1)}% saved
                    </Badge>
                  </p>
                  <p className="flex items-center justify-between gap-2">
                    <span className="text-stone-500 dark:text-stone-400">Pump runs</span>
                    <span className="font-semibold text-stone-700 dark:text-stone-200 tabular-nums">
                      {data.pumpRunCount} runs
                    </span>
                  </p>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Daily comparison chart */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
            <div>
              <h2 className="font-bold text-base text-stone-900 dark:text-stone-100">
                Daily water use vs traditional flood watering
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                {rangeTotal.used > 0 || rangeTotal.baseline > 0
                  ? `Last ${chartDays} days: ${formatLiters(rangeTotal.used)} L used, ${formatLiters(
                      Math.max(0, rangeTotal.baseline - rangeTotal.used)
                    )} L saved (${rangeTotal.baseline > 0 ? Math.round(((rangeTotal.baseline - rangeTotal.used) / rangeTotal.baseline) * 100) : 0}%).`
                  : `No water usage recorded in the last ${chartDays} days yet.`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div
                className="inline-flex rounded-xl bg-earth-100 dark:bg-emerald-950/70 p-1"
                role="group"
                aria-label="Chart date range"
              >
                {RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setChartDays(opt.days)}
                    aria-pressed={chartDays === opt.days}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      chartDays === opt.days
                        ? 'bg-white dark:bg-emerald-900 text-brand-800 dark:text-brand-200 shadow-sm'
                        : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 mb-3 text-xs font-semibold text-stone-600 dark:text-stone-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-brand-600" /> Fodder Sense usage (L)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-earth-300 dark:bg-earth-600" /> Traditional baseline (L)
            </span>
          </div>

          {dailyLoading ? (
            <Skeleton className="h-72 w-full" />
          ) : chartData.length === 0 ? (
            <EmptyState
              icon={Droplets}
              title="No usage history yet"
              description="Run the pump once and your daily water comparison will appear here."
            />
          ) : (
            <div className="h-72 w-full" aria-label="Bar chart comparing daily water usage with traditional baseline">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={2}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#d6cbb6" strokeOpacity={0.35} vertical={false} />
                  <XAxis
                    dataKey="shortDate"
                    tick={{ fontSize: 11, fill: '#78716c' }}
                    tickLine={false}
                    axisLine={{ stroke: '#d6cbb6', strokeOpacity: 0.5 }}
                    interval="preserveStartEnd"
                    minTickGap={12}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#78716c' }}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                    label={{
                      value: 'Litres',
                      angle: -90,
                      position: 'insideLeft',
                      offset: 24,
                      style: { fontSize: 11, fill: '#78716c' },
                    }}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(120, 113, 108, 0.08)' }} />
                  <Bar dataKey="baselineLiters" name="Traditional baseline" fill="#d3bf9a" radius={[5, 5, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="litersUsed" name="Fodder Sense usage" fill="#16a34a" radius={[5, 5, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </motion.div>

      {/* Records table */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}>
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
            <div>
              <h2 className="font-bold text-base text-stone-900 dark:text-stone-100">Daily water records</h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Aggregated per day from pump runtime. Baseline is your configured traditional use.
              </p>
            </div>
            {summary && (
              <Badge color="earth">
                Baseline {formatLiters(summary.baselineLitersPerDay)} L/day ·{' '}
                {summary.pumpFlowRateLitersPerMinute} L/min pump
              </Badge>
            )}
          </div>

          <form onSubmit={applyFilters} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 mb-5">
            <div className="lg:col-span-4">
              <label htmlFor="water-search" className="sr-only">
                Search records
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                <input
                  id="water-search"
                  type="search"
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                  placeholder="Search date or source (e.g. 2026-12)"
                  className="input-field pl-10"
                />
              </div>
            </div>
            <div className="lg:col-span-3">
              <label htmlFor="water-start" className="sr-only">
                Start date
              </label>
              <input
                id="water-start"
                type="date"
                value={filters.startDate}
                onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
                max={filters.endDate || undefined}
                aria-label="Start date"
                className="input-field"
              />
            </div>
            <div className="lg:col-span-3">
              <label htmlFor="water-end" className="sr-only">
                End date
              </label>
              <input
                id="water-end"
                type="date"
                value={filters.endDate}
                onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
                min={filters.startDate || undefined}
                aria-label="End date"
                className="input-field"
              />
            </div>
            <div className="lg:col-span-2 flex items-center gap-2">
              <Button type="submit" className="flex-1">
                <Search className="w-4 h-4" /> Filter
              </Button>
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={clearFilters}
                  aria-label="Clear filters"
                  className="px-2.5"
                >
                  <RotateCcw className="w-4 h-4" />
                </Button>
              )}
            </div>
          </form>

          {recordsLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : recordsError ? (
            <EmptyState
              icon={AlertTriangle}
              title="Could not load water records"
              description={recordsError}
              action={
                <Button variant="secondary" onClick={() => loadRecords(page, appliedFilters)}>
                  <RefreshCw className="w-4 h-4" /> Try again
                </Button>
              }
            />
          ) : recordsData.records.length === 0 ? (
            <EmptyState
              icon={Droplets}
              title={hasFilters ? 'No records match these filters' : 'No water records yet'}
              description={
                hasFilters
                  ? 'Try a wider date range or clear the search to see all daily records.'
                  : 'Once the pump runs, daily usage and savings will be tracked here automatically.'
              }
              action={
                hasFilters ? (
                  <Button variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
                <table className="w-full min-w-[720px] text-sm border-collapse">
                  <caption className="sr-only">Daily water usage records</caption>
                  <thead>
                    <tr className="text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 border-b border-earth-200 dark:border-emerald-950">
                      <th scope="col" className="py-2.5 pr-3">Date</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Used (L)</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Baseline (L)</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Saved (L)</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Saved %</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Pump runs</th>
                      <th scope="col" className="py-2.5 pl-3">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-earth-100 dark:divide-emerald-950/70">
                    {recordsData.records.map((record) => {
                      const pct = Number(record.savingsPercent || 0);
                      const usedPct =
                        record.baselineLiters > 0
                          ? Math.min(100, (record.litersUsed / record.baselineLiters) * 100)
                          : 0;
                      return (
                        <tr
                          key={record.id || record.date}
                          className="hover:bg-earth-50/70 dark:hover:bg-emerald-950/30 transition-colors"
                        >
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-stone-800 dark:text-stone-100 whitespace-nowrap">
                              {formatRecordDate(record.date)}
                            </p>
                            <div className="mt-1.5 h-1.5 w-28 rounded-full bg-earth-200 dark:bg-emerald-950 overflow-hidden" aria-hidden="true">
                              <div
                                className="h-full rounded-full bg-brand-600"
                                style={{ width: `${Math.max(3, usedPct)}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-bold tabular-nums text-stone-900 dark:text-stone-100">
                            {formatLiters(record.litersUsed)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-stone-500 dark:text-stone-400">
                            {formatLiters(record.baselineLiters)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold tabular-nums text-brand-700 dark:text-brand-400">
                            {formatLiters(record.litersSaved)}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <Badge color={savingsColor(pct)}>{pct.toFixed(1)}%</Badge>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-stone-700 dark:text-stone-200">
                            {record.pumpRunCount || 0}
                          </td>
                          <td className="py-3 pl-3">
                            <Badge color={record.source === 'measured' ? 'green' : record.source === 'seed' ? 'earth' : 'blue'}>
                              {record.source === 'measured'
                                ? 'Measured'
                                : record.source === 'simulated'
                                ? 'Simulated'
                                : record.source === 'seed'
                                ? 'Sample data'
                                : record.source}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 pt-4 border-t border-earth-100 dark:border-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Showing{' '}
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    {(page - 1) * 10 + 1}–{Math.min(page * 10, recordsData.total)}
                  </span>{' '}
                  of <span className="font-semibold text-stone-700 dark:text-stone-200">{recordsData.total}</span>{' '}
                  daily records
                  {hasFilters ? ' (filtered)' : ''}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1 || recordsLoading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" /> Prev
                  </Button>
                  <span className="text-xs font-semibold text-stone-600 dark:text-stone-300 px-1 tabular-nums">
                    Page {page} of {Math.max(1, recordsData.totalPages)}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page >= recordsData.totalPages || recordsLoading}
                    onClick={() => setPage((p) => p + 1)}
                    aria-label="Next page"
                  >
                    Next <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      </motion.div>

      <p className="text-xs text-stone-500 dark:text-stone-400 flex items-start gap-2 leading-relaxed">
        <Leaf className="w-4 h-4 shrink-0 text-brand-600 dark:text-brand-400 mt-0.5" />
        Water used is estimated from pump runtime × flow rate. Adjust both in Settings to match
        your pump and local flood-irrigation practice. Records are retained for the current season
        and exported on demand as CSV.
      </p>
    </div>
  );
}
