import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

/**
 * Farm-wide live state.
 *
 * The app is deployed as stateless serverless functions, so there is no
 * long-lived WebSocket server. Instead this provider hydrates the shell from
 * a single snapshot endpoint and keeps it fresh by polling, appending new
 * readings into `liveBuffer` so charts stay live.
 */
const SocketContext = createContext(null);

const POLL_INTERVAL_MS = 8000;

const EMPTY_STATUS = { level: 'healthy', label: 'Healthy', reasons: [] };

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const { addToast } = useToast();

  const [connected, setConnected] = useState(false);
  const [latestReading, setLatestReading] = useState(null);
  const [device, setDevice] = useState(null);
  const [settings, setSettings] = useState(null);
  const [overallStatus, setOverallStatus] = useState(EMPTY_STATUS);
  const [trays, setTrays] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [criticalCount, setCriticalCount] = useState(0);
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [liveBuffer, setLiveBuffer] = useState([]);
  const [loadingSnapshot, setLoadingSnapshot] = useState(true);

  const latestRef = useRef(null);
  const prevUnreadRef = useRef(0);
  const initializedRef = useRef(false);
  const inFlightRef = useRef(false);

  const loadSnapshot = useCallback(
    async ({ silent = false } = {}) => {
      if (!isAuthenticated || inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const [latestRes, notifRes] = await Promise.all([
          api.get('/sensors/latest'),
          api.get('/notifications?limit=6'),
        ]);
        const d = latestRes.data.data;
        const notifications = notifRes.data.data.data || [];

        // Append a genuinely new reading to the live buffer for chart overlays.
        const incoming = d.latest || null;
        const previous = latestRef.current;
        if (incoming && previous && incoming.id !== previous.id) {
          setLiveBuffer((prev) => [
            ...prev.slice(-119),
            incoming,
          ]);
        } else if (incoming && !previous) {
          setLiveBuffer([]);
        }
        latestRef.current = incoming;

        setLatestReading(incoming);
        setDevice(d.device);
        setSettings(d.settings);
        setOverallStatus(d.overallStatus || EMPTY_STATUS);
        setTrays(d.trays || []);
        setUnreadCount(d.unreadNotifications || 0);
        setCriticalCount(d.criticalNotifications || 0);
        setRecentNotifications(notifications);

        const newUnread = d.unreadNotifications || 0;
        if (
          initializedRef.current &&
          newUnread > prevUnreadRef.current &&
          notifications[0] &&
          !notifications[0].read
        ) {
          addToast({
            title: notifications[0].title,
            message: notifications[0].message,
            severity: notifications[0].severity,
            duration: notifications[0].severity === 'critical' ? 7000 : 4500,
          });
        }
        initializedRef.current = true;
        prevUnreadRef.current = newUnread;
        setConnected(true);
      } catch (_err) {
        setConnected(false);
      } finally {
        inFlightRef.current = false;
        setLoadingSnapshot(false);
      }
    },
    [isAuthenticated, addToast]
  );

  useEffect(() => {
    if (!isAuthenticated || !token) {
      // Clear farm data on sign-out so nothing lingers between sessions.
      latestRef.current = null;
      prevUnreadRef.current = 0;
      initializedRef.current = false;
      setConnected(false);
      setLatestReading(null);
      setDevice(null);
      setSettings(null);
      setOverallStatus(EMPTY_STATUS);
      setTrays([]);
      setUnreadCount(0);
      setCriticalCount(0);
      setRecentNotifications([]);
      setLiveBuffer([]);
      setLoadingSnapshot(false);
      return undefined;
    }

    let cancelled = false;
    setLoadingSnapshot(true);
    loadSnapshot();

    const timer = setInterval(() => {
      if (!cancelled && document.visibilityState === 'visible') {
        loadSnapshot({ silent: true });
      }
    }, POLL_INTERVAL_MS);

    const onVisible = () => {
      if (document.visibilityState === 'visible') loadSnapshot({ silent: true });
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isAuthenticated, token, loadSnapshot]);

  return (
    <SocketContext.Provider
      value={{
        // Kept as `null` for backwards compatibility with components that
        // still read it — realtime updates now arrive through polling.
        socket: null,
        connected,
        latestReading,
        device,
        settings,
        overallStatus,
        trays,
        unreadCount,
        criticalCount,
        recentNotifications,
        liveBuffer,
        loadingSnapshot,
        refreshSnapshot: () => loadSnapshot({ silent: true }),
        setSettings,
        setTrays,
        setDevice,
        setUnreadCount,
        setCriticalCount,
        setRecentNotifications,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
