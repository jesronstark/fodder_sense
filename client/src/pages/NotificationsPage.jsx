import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Droplets,
  Flame,
  Mail,
  Power,
  RefreshCw,
  Settings,
  Snowflake,
  Sprout,
  Trash2,
  Wifi,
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
import { formatDateTime, formatRelativeTime } from '../utils/formatters';

const TYPE_META = {
  low_water: { label: 'Low Water', icon: Droplets },
  high_temp: { label: 'High Temperature', icon: Flame },
  low_temp: { label: 'Low Temperature', icon: Snowflake },
  sensor_failure: { label: 'Sensor Fault', icon: Cpu },
  pump_status: { label: 'Pump Activity', icon: Power },
  schedule: { label: 'Schedule', icon: CalendarClock },
  harvest: { label: 'Harvest', icon: Sprout },
  system: { label: 'System', icon: Settings },
  device: { label: 'Device', icon: Wifi },
  contact: { label: 'Message', icon: Mail },
};

const SEVERITY_META = {
  critical: {
    label: 'Critical',
    badge: 'red',
    bubble: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    border: 'border-l-red-500',
  },
  warning: {
    label: 'Warning',
    badge: 'yellow',
    bubble: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    border: 'border-l-amber-500',
  },
  info: {
    label: 'Info',
    badge: 'green',
    bubble: 'bg-brand-100 text-brand-700 dark:bg-emerald-950/70 dark:text-brand-300',
    border: 'border-l-brand-500',
  },
};

const TYPE_OPTIONS = [
  { value: 'all', label: 'All types' },
  { value: 'low_water', label: 'Low water' },
  { value: 'high_temp', label: 'High temperature' },
  { value: 'low_temp', label: 'Low temperature' },
  { value: 'sensor_failure', label: 'Sensor faults' },
  { value: 'pump_status', label: 'Pump activity' },
  { value: 'schedule', label: 'Schedules' },
  { value: 'harvest', label: 'Harvests' },
  { value: 'system', label: 'System' },
  { value: 'contact', label: 'Contact messages' },
];

const PAGE_SIZE = 8;

export default function NotificationsPage() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const {
    socket,
    unreadCount,
    criticalCount,
    setUnreadCount,
    setCriticalCount,
    setRecentNotifications,
  } = useSocket();

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [type, setType] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const [busyId, setBusyId] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const requestSeq = useRef(0);

  const loadNotifications = useCallback(async () => {
    const seq = ++requestSeq.current;
    setError('');
    try {
      const params = { page, limit: PAGE_SIZE };
      if (type !== 'all') params.type = type;
      if (severity !== 'all') params.severity = severity;
      if (unreadOnly) params.unreadOnly = 'true';
      const res = await api.get('/notifications', { params });
      if (seq !== requestSeq.current) return;
      const data = res.data.data;
      setItems(data.data || []);
      setTotal(data.total || 0);
      setTotalPages(Math.max(1, data.totalPages || 1));
      if (data.counts) {
        setUnreadCount(data.counts.unread || 0);
        setCriticalCount(data.counts.critical || 0);
      }

      // If deleting emptied this page, step back one page.
      if ((data.data || []).length === 0 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      }
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err.friendlyMessage || 'Could not load notifications');
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [page, type, severity, unreadOnly, setUnreadCount, setCriticalCount]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Reset to page 1 whenever a filter changes.
  useEffect(() => {
    setPage(1);
  }, [type, severity, unreadOnly]);

  // Live refresh when new alerts arrive or counts change elsewhere.
  useEffect(() => {
    if (!socket) return undefined;
    const onNew = () => {
      if (page !== 1) {
        setPage(1);
      } else {
        loadNotifications();
      }
    };
    socket.on('notification:new', onNew);
    return () => socket.off('notification:new', onNew);
  }, [socket, page, loadNotifications]);

  const markRead = async (notification) => {
    if (notification.read) return;
    setBusyId(notification.id);
    setItems((prev) =>
      prev.map((n) => (n.id === notification.id ? { ...n, read: true, readAt: new Date().toISOString() } : n))
    );
    try {
      const res = await api.patch(`/notifications/${notification.id}/read`);
      const counts = res.data.data.counts;
      if (counts) {
        setUnreadCount(counts.unread || 0);
        setCriticalCount(counts.critical || 0);
      }
      setRecentNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n))
      );
      if (unreadOnly) loadNotifications();
    } catch (err) {
      setItems((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, read: false } : n))
      );
      addToast({ title: 'Could not mark as read', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setBusyId('');
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      const res = await api.patch('/notifications/read-all');
      const counts = res.data.data.counts;
      setUnreadCount(counts?.unread || 0);
      setCriticalCount(counts?.critical || 0);
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setRecentNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      addToast({ title: 'All alerts marked as read', severity: 'success' });
      if (unreadOnly) loadNotifications();
    } catch (err) {
      addToast({ title: 'Could not mark all as read', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setMarkingAll(false);
    }
  };

  const deleteOne = async (notification) => {
    setBusyId(notification.id);
    try {
      const res = await api.delete(`/notifications/${notification.id}`);
      const counts = res.data.data.counts;
      setUnreadCount(counts?.unread || 0);
      setCriticalCount(counts?.critical || 0);
      setRecentNotifications((prev) => prev.filter((n) => n.id !== notification.id));
      setItems((prev) => prev.filter((n) => n.id !== notification.id));
      setTotal((prevTotal) => Math.max(0, prevTotal - 1));
      addToast({ title: 'Alert removed', severity: 'info' });
      await loadNotifications();
    } catch (err) {
      addToast({ title: 'Could not delete alert', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setBusyId('');
    }
  };

  const clearAll = async () => {
    setClearing(true);
    try {
      const res = await api.delete('/notifications');
      const counts = res.data.data.counts;
      setUnreadCount(counts?.unread || 0);
      setCriticalCount(counts?.critical || 0);
      setRecentNotifications([]);
      setItems([]);
      setTotal(0);
      setTotalPages(1);
      setPage(1);
      setClearOpen(false);
      addToast({ title: 'All alerts cleared', message: 'Your alert history is now empty.', severity: 'info' });
    } catch (err) {
      addToast({ title: 'Could not clear alerts', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setClearing(false);
    }
  };

  const hasFilters = type !== 'all' || severity !== 'all' || unreadOnly;
  const resetFilters = () => {
    setType('all');
    setSeverity('all');
    setUnreadOnly(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('notifTitle')}
        subtitle={t('notifSubtitle')}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={markAllRead}
              loading={markingAll}
              disabled={unreadCount === 0}
            >
              <CheckCheck className="w-4 h-4" />
              {t('markAllRead')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setClearOpen(true)}
              disabled={total === 0 && items.length === 0}
              className="text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="w-4 h-4" />
              {t('clearAll')}
            </Button>
          </>
        }
      />

      {/* Counts strip */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        {[
          { label: 'Unread alerts', value: unreadCount, icon: Bell, tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
          { label: 'Critical unread', value: criticalCount, icon: AlertTriangle, tone: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300' },
          { label: 'Matching filter', value: total, icon: CheckCheck, tone: 'bg-brand-100 text-brand-700 dark:bg-emerald-950/60 dark:text-brand-300' },
        ].map(({ label, value, icon: Icon, tone }) => (
          <Card key={label} className="p-3.5 sm:p-4">
            <div className="flex items-center gap-3">
              <span className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${tone}`}>
                <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-lg sm:text-2xl font-extrabold tabular-nums leading-none text-stone-900 dark:text-stone-50">
                  {value}
                </p>
                <p className="text-[11px] sm:text-xs font-semibold text-stone-500 dark:text-stone-400 mt-1 truncate">
                  {label}
                </p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-end gap-3.5">
          <div className="flex-1">
            <label htmlFor="notif-type" className="label-text">
              Alert type
            </label>
            <select
              id="notif-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="input-field"
            >
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label htmlFor="notif-severity" className="label-text">
              Severity
            </label>
            <select
              id="notif-severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="input-field"
            >
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
          </div>
          <div className="flex items-center justify-between lg:justify-start gap-4 lg:pb-1">
            <div className="flex items-center gap-2.5">
              <Toggle
                checked={unreadOnly}
                onChange={setUnreadOnly}
                label="Show unread alerts only"
              />
              <span className="text-sm font-semibold text-stone-700 dark:text-stone-300">
                Unread only
              </span>
            </div>
            <div className="flex items-center gap-2">
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={loadNotifications}
                aria-label="Refresh alerts"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : error ? (
        <Card>
          <EmptyState
            icon={AlertTriangle}
            title="Could not load alerts"
            description={error}
            action={
              <Button variant="secondary" onClick={loadNotifications}>
                <RefreshCw className="w-4 h-4" /> Try again
              </Button>
            }
          />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={hasFilters ? BellOff : Bell}
            title={hasFilters ? 'No alerts match these filters' : 'All clear — no alerts yet'}
            description={
              hasFilters
                ? 'Try clearing the filters to see the full alert history.'
                : 'When the system detects low water, unusual temperatures, a sensor fault, or a pump event, it will show up here in real time.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="Alert list">
          {items.map((notification, idx) => {
            const typeMeta = TYPE_META[notification.type] || {
              label: notification.type || 'Alert',
              icon: Bell,
            };
            const sevMeta = SEVERITY_META[notification.severity] || SEVERITY_META.info;
            const Icon = typeMeta.icon;
            const unread = !notification.read;
            const busy = busyId === notification.id;
            return (
              <motion.li
                key={notification.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.03, 0.24) }}
              >
                <article
                  className={`rounded-2xl border border-l-4 p-4 sm:p-5 bg-white dark:bg-[#121c16] shadow-soft transition ${
                    sevMeta.border
                  } ${
                    unread
                      ? 'border-earth-200 dark:border-emerald-900'
                      : 'border-earth-100 dark:border-emerald-950/80 opacity-85'
                  }`}
                  aria-label={`${sevMeta.label} alert: ${notification.title}${unread ? ', unread' : ''}`}
                >
                  <div className="flex items-start gap-3.5">
                    <span className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${sevMeta.bubble}`}>
                      <Icon className="w-5 h-5" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2
                          className={`text-sm sm:text-[15px] leading-snug ${
                            unread
                              ? 'font-extrabold text-stone-900 dark:text-stone-50'
                              : 'font-semibold text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {notification.title}
                        </h2>
                        {unread && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-brand-500" /> New
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-sm text-stone-600 dark:text-stone-300 leading-relaxed break-words">
                        {notification.message}
                      </p>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <Badge color={sevMeta.badge}>{sevMeta.label}</Badge>
                        <Badge color="stone">{typeMeta.label}</Badge>
                        <span
                          className="text-[11px] text-stone-500 dark:text-stone-400"
                          title={formatDateTime(notification.createdAt)}
                        >
                          {formatRelativeTime(notification.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center gap-1.5 shrink-0">
                      {unread && (
                        <button
                          type="button"
                          onClick={() => markRead(notification)}
                          disabled={busy}
                          aria-label={`Mark "${notification.title}" as read`}
                          title="Mark as read"
                          className="p-2 rounded-xl text-brand-700 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-emerald-950 transition disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteOne(notification)}
                        disabled={busy}
                        aria-label={`Delete "${notification.title}"`}
                        title="Delete alert"
                        className="p-2 rounded-xl text-stone-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              </motion.li>
            );
          })}
        </ul>
      )}

      {/* Pagination */}
      {!loading && !error && items.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Showing{' '}
            <span className="font-semibold text-stone-700 dark:text-stone-200">
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)}
            </span>{' '}
            of <span className="font-semibold text-stone-700 dark:text-stone-200">{total}</span> alerts
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </Button>
            <span className="text-xs font-semibold text-stone-600 dark:text-stone-300 px-1 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
            >
              Next <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={clearOpen}
        onClose={() => {
          if (!clearing) setClearOpen(false);
        }}
        onConfirm={clearAll}
        loading={clearing}
        danger
        title="Clear all alerts?"
        message="This permanently deletes every alert, including unread warnings and critical alerts. Live monitoring continues and new alerts will still arrive."
        confirmLabel="Clear All Alerts"
      />
    </div>
  );
}
