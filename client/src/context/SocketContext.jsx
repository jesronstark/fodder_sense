import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const SocketContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

const EMPTY_STATUS = { level: 'healthy', label: 'Healthy', reasons: [] };

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const socketRef = useRef(null);
  const [socket, setSocket] = useState(null);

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

  const loadSnapshot = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [latestRes, notifRes] = await Promise.all([
        api.get('/sensors/latest'),
        api.get('/notifications?limit=6'),
      ]);
      const d = latestRes.data.data;
      setLatestReading(d.latest);
      setDevice(d.device);
      setSettings(d.settings);
      setOverallStatus(d.overallStatus || EMPTY_STATUS);
      setTrays(d.trays || []);
      setUnreadCount(d.unreadNotifications || 0);
      setCriticalCount(d.criticalNotifications || 0);
      setRecentNotifications(notifRes.data.data.data || []);
    } catch (_err) {
      // Pages handle their own error states; the shell keeps rendering.
    } finally {
      setLoadingSnapshot(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      // Clear farm data on sign-out so nothing lingers between sessions.
      setSocket(null);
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

    setLoadingSnapshot(true);
    loadSnapshot();

    const s = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 20,
      reconnectionDelay: 1500,
    });
    socketRef.current = s;
    setSocket(s);

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    s.on('sensor:reading', (payload) => {
      if (payload.reading) {
        setLatestReading(payload.reading);
        setLiveBuffer((prev) => [...prev.slice(-119), payload.reading]);
      }
      if (payload.device) setDevice(payload.device);
      if (payload.overallStatus) setOverallStatus(payload.overallStatus);
    });

    s.on('pump:status', (payload) => {
      setDevice((prev) =>
        prev
          ? { ...prev, currentPumpState: payload.pumpState }
          : { deviceId: payload.deviceId, currentPumpState: payload.pumpState }
      );
    });

    s.on('device:status', (updatedDevice) => {
      if (updatedDevice) setDevice(updatedDevice);
    });

    s.on('settings:updated', (updatedSettings) => {
      if (updatedSettings) setSettings(updatedSettings);
    });

    s.on('tray:updated', (updatedTray) => {
      if (!updatedTray) return;
      setTrays((prev) => {
        const exists = prev.some((t) => t.trayNumber === updatedTray.trayNumber);
        return exists
          ? prev.map((t) => (t.trayNumber === updatedTray.trayNumber ? updatedTray : t))
          : [...prev, updatedTray].sort((a, b) => a.trayNumber - b.trayNumber);
      });
    });

    s.on('notification:new', ({ notification, counts }) => {
      if (counts) {
        setUnreadCount(counts.unread || 0);
        setCriticalCount(counts.critical || 0);
      }
      if (notification) {
        setRecentNotifications((prev) => [notification, ...prev].slice(0, 8));
        addToast({
          title: notification.title,
          message: notification.message,
          severity: notification.severity,
          duration: notification.severity === 'critical' ? 7000 : 4500,
        });
      }
    });

    s.on('notification:counts', (counts) => {
      if (counts) {
        setUnreadCount(counts.unread || 0);
        setCriticalCount(counts.critical || 0);
      }
    });

    return () => {
      s.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [isAuthenticated, token, loadSnapshot, addToast]);

  return (
    <SocketContext.Provider
      value={{
        socket,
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
        refreshSnapshot: loadSnapshot,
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
