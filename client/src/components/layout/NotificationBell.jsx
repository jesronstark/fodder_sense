import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSocket } from '../../context/SocketContext';
import api from '../../api/client';
import { formatRelativeTime } from '../../utils/formatters';

export default function NotificationBell() {
  const {
    unreadCount,
    recentNotifications,
    setUnreadCount,
    setCriticalCount,
    setRecentNotifications,
  } = useSocket();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setUnreadCount(0);
      setCriticalCount(0);
      setRecentNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (_err) {
      // ignore
    }
  };

  const dotColor = (sev) => {
    if (sev === 'critical') return 'bg-red-500';
    if (sev === 'warning') return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications (${unreadCount} unread)`}
        className="relative p-2.5 rounded-xl bg-earth-100 hover:bg-earth-200 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/70 text-stone-700 dark:text-stone-200 transition"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center shadow">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#121c16] border border-earth-200 dark:border-emerald-900 shadow-xl z-40 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-earth-100 dark:border-emerald-950">
            <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
              Alerts ({unreadCount} unread)
            </h3>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-400 hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-earth-100 dark:divide-emerald-950/70">
            {recentNotifications.length === 0 ? (
              <p className="p-6 text-center text-sm text-stone-500">All clear — no alerts yet.</p>
            ) : (
              recentNotifications.slice(0, 6).map((n) => (
                <div
                  key={n.id}
                  className={`px-4 py-3 flex items-start gap-3 ${
                    !n.read ? 'bg-brand-50/50 dark:bg-emerald-950/30' : ''
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${dotColor(n.severity)}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                      {n.title}
                    </p>
                    <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2 mt-0.5">
                      {n.message}
                    </p>
                    <span className="text-[11px] text-stone-400 mt-1 block">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block text-center py-2.5 text-sm font-semibold text-brand-700 dark:text-brand-400 bg-earth-50 dark:bg-emerald-950/40 hover:bg-earth-100 dark:hover:bg-emerald-950 transition"
          >
            View all notifications →
          </Link>
        </div>
      )}
    </div>
  );
}
