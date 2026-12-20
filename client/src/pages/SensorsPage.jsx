import { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Droplets,
  Flame,
  RefreshCw,
  ShieldAlert,
  Thermometer,
  Waves,
  Wifi,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../api/client';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, PageHeader, Skeleton } from '../components/ui';
import WaterGauge from '../components/sensors/WaterGauge';
import { formatChartTime, formatRelativeTime } from '../utils/formatters';

const RANGES = ['1h', '6h', '24h', '7d'];

export default function SensorsPage() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const { latestReading, device, settings, liveBuffer } = useSocket();

  const [range, setRange] = useState('24h');
  const [history, setHistory] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [simBusy, setSimBusy] = useState('');

  const fetchHistory = async (r) => {
    setLoading(true);
    try {
      const res = await api.get(`/sensors/history?range=${r}`);
      setHistory(res.data.data.readings || []);
      setStats(res.data.data.stats || null);
    } catch (err) {
      addToast({ title: 'Could not load sensor charts', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory(range);
  }, [range]);

  // Append real-time Socket.io readings seamlessly with no page refresh
  const merged = (() => {
    const existingIds = new Set(history.map((r) => r.id));
    const extras = liveBuffer.filter((r) => !existingIds.has(r.id));
    const all = [...history, ...extras];
    return all.slice(-240).map((r) => ({
      ...r,
      label: formatChartTime(r.recordedAt, range),
    }));
  })();

  const thresholds = settings?.thresholds || {
    minWaterLevel: 20,
    warningWaterLevel: 35,
    minTemp: 18,
    maxTemp: 32,
    highHumiditySkip: 85,
  };

  const runDemoScenario = async (action) => {
    setSimBusy(action);
    try {
      await api.post('/sensors/demo-action', { action });
      addToast({ title: `Demo scenario "${action.replace('_', ' ')}" triggered`, severity: 'info' });
    } catch (err) {
      addToast({ title: 'Demo action failed', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setSimBusy('');
    }
  };

  const sensorCards = [
    {
      name: 'DHT22 Temp & Humidity',
      icon: Thermometer,
      meta: device?.sensors?.dht22,
      value: latestReading ? `${latestReading.temperature}°C • ${latestReading.humidity}%` : '—',
    },
    {
      name: 'Ultrasonic Water Sensor',
      icon: Waves,
      meta: device?.sensors?.waterLevel,
      value: latestReading ? `${latestReading.waterLevel}% (${latestReading.waterLevelCm ?? '—'} cm)` : '—',
    },
    {
      name: 'Pump Relay Module',
      icon: Activity,
      meta: device?.sensors?.pumpRelay,
      value: device?.currentPumpState?.isOn ? 'Relay Active (ON)' : 'Standby (OFF)',
    },
    {
      name: `${device?.type || 'ESP32'} Controller`,
      icon: Cpu,
      meta: { status: device?.status || 'offline', lastSeenAt: device?.lastSeenAt, message: device?.ipAddress || 'WiFi' },
      value: device?.rssi ? `${device.rssi} dBm • FW ${device.firmwareVersion}` : device?.deviceId || '—',
    },
  ];

  const badgeColorForStatus = (status) => {
    if (status === 'online') return 'green';
    if (status === 'faulty') return 'red';
    return 'yellow';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('sensorsTitle')}
        subtitle={t('sensorsSubtitle')}
        actions={
          <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#121c16] border border-earth-200 dark:border-emerald-900 shadow-sm">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase transition ${
                  range === r
                    ? 'bg-brand-700 text-white'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-earth-100 dark:hover:bg-emerald-950/60'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        }
      />

      {/* Charts & Water Gauge */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Temperature Chart */}
        <Card className="p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Thermometer className="w-5 h-5 text-orange-500" />
                Temperature Trend (°C)
              </h2>
              {stats?.avgTemp != null && (
                <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  Avg {stats.avgTemp}°C • Min {stats.minTemp}°C • Max {stats.maxTemp}°C
                </p>
              )}
            </div>
            <Badge color="green" dot>Live Stream</Badge>
          </div>

          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={merged} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121c16',
                      border: '1px solid #14532d',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine
                    y={thresholds.maxTemp}
                    stroke="#ef4444"
                    strokeDasharray="4 4"
                    label={{ value: `Max ${thresholds.maxTemp}°C`, position: 'insideTopRight', fontSize: 11, fill: '#ef4444' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="temperature"
                    name="Temperature (°C)"
                    stroke="#f97316"
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Water Level Gauge */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-extrabold flex items-center gap-2 mb-3">
              <Waves className="w-5 h-5 text-sky-500" />
              Water Tank Gauge
            </h2>
          </div>
          <WaterGauge
            level={latestReading?.waterLevel ?? 0}
            minLevel={thresholds.minWaterLevel}
            warningLevel={thresholds.warningWaterLevel}
            waterLevelCm={latestReading?.waterLevelCm ?? null}
          />
        </Card>
      </div>

      {/* Humidity Chart */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <Droplets className="w-5 h-5 text-emerald-500" />
              Humidity Trend (%)
            </h2>
            {stats?.avgHumidity != null && (
              <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                Average {stats.avgHumidity}% • Auto-skip threshold {thresholds.highHumiditySkip}%
              </p>
            )}
          </div>
        </div>
        {loading ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={merged} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={24} />
                <YAxis domain={[30, 100]} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#121c16',
                    border: '1px solid #14532d',
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={thresholds.highHumiditySkip}
                  stroke="#0ea5e9"
                  strokeDasharray="4 4"
                  label={{ value: `Skip ${thresholds.highHumiditySkip}%`, position: 'insideTopRight', fontSize: 11, fill: '#0ea5e9' }}
                />
                <Line
                  type="monotone"
                  dataKey="humidity"
                  name="Humidity (%)"
                  stroke="#16a34a"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Sensor Health Cards */}
      <div>
        <h2 className="text-lg font-extrabold mb-3 flex items-center gap-2">
          <Wifi className="w-5 h-5 text-brand-700 dark:text-brand-400" />
          Hardware & Sensor Health
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {sensorCards.map(({ name, icon: Icon, meta, value }) => {
            const st = meta?.status || 'offline';
            return (
              <Card key={name} className="p-4">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-emerald-950/70 text-brand-700 dark:text-brand-400 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <Badge color={badgeColorForStatus(st)} dot>
                    {t(st)}
                  </Badge>
                </div>
                <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">{name}</h3>
                <p className="text-xs font-semibold text-stone-700 dark:text-stone-300 mt-1 tabular-nums">
                  {value}
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1.5">
                  Last seen: {formatRelativeTime(meta?.lastSeenAt)}
                </p>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Demo Mode Quick Scenario Tester */}
      {settings?.demoMode && (
        <Card className="p-5 bg-earth-100/70 dark:bg-emerald-950/30 border-earth-300/70 dark:border-emerald-900">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="font-extrabold text-base flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                Demo Simulator Controls
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Test alerts, safety cutoffs, and adaptive watering without physical hardware.
              </p>
            </div>
            <Badge color="earth">Demo Mode ON</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" loading={simBusy === 'refill'} onClick={() => runDemoScenario('refill')}>
              <Droplets className="w-3.5 h-3.5 text-sky-500" /> Refill Tank (92%)
            </Button>
            <Button variant="secondary" size="sm" loading={simBusy === 'hot_spike'} onClick={() => runDemoScenario('hot_spike')}>
              <Flame className="w-3.5 h-3.5 text-orange-500" /> Trigger Hot Spike (35°C)
            </Button>
            <Button variant="secondary" size="sm" loading={simBusy === 'low_water'} onClick={() => runDemoScenario('low_water')}>
              <Waves className="w-3.5 h-3.5 text-red-500" /> Simulate Low Water (14%)
            </Button>
            <Button variant="secondary" size="sm" loading={simBusy === 'high_humidity'} onClick={() => runDemoScenario('high_humidity')}>
              <Droplets className="w-3.5 h-3.5 text-emerald-500" /> High Humidity (90%)
            </Button>
            <Button variant="secondary" size="sm" loading={simBusy === 'sensor_fault'} onClick={() => runDemoScenario('sensor_fault')}>
              <ShieldAlert className="w-3.5 h-3.5 text-red-600" /> Sensor Fault
            </Button>
            <Button variant="primary" size="sm" loading={simBusy === 'normalize'} onClick={() => runDemoScenario('normalize')}>
              Reset Normal
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
