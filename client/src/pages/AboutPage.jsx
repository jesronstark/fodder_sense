import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  Cloud,
  Cpu,
  Droplets,
  Gauge,
  HeartHandshake,
  Info,
  Leaf,
  Mail,
  MapPin,
  Moon,
  Send,
  ShieldCheck,
  Sprout,
  Sun,
  Thermometer,
  TrendingDown,
  Waves,
  Wifi,
  Zap,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card } from '../components/ui';
import ArchitectureFlow from '../components/about/ArchitectureFlow';
import PlantStageIllustration from '../components/growth/PlantStageIllustration';

const GROWTH_TIMELINE = [
  { stage: 'soaking', day: 'Day 1', title: 'Soaking', desc: 'Seeds are rinsed and soaked for 8–12 hours to wake them up.' },
  { stage: 'germination', day: 'Day 2', title: 'Germination', desc: 'Drained trays sit in a warm, humid room; tiny rootlets emerge.' },
  { stage: 'sprouting', day: 'Day 3–4', title: 'Sprouting', desc: 'Shoots reach upward. Light misting keeps the root mat moist.' },
  { stage: 'growing', day: 'Day 5–7', title: 'Growing', desc: 'Green leaves thicken into a dense, nutritious fodder mat.' },
  { stage: 'ready', day: 'Day 8', title: 'Ready to harvest', desc: 'Fresh green fodder is ready — feed cattle or start the next tray.' },
];

const FEATURES = [
  {
    icon: Activity,
    title: 'Live sensor monitoring',
    desc: 'Temperature, humidity, tank water level and sensor health refresh automatically on your dashboard.',
    tone: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  },
  {
    icon: Thermometer,
    title: 'Adaptive watering engine',
    desc: 'The controller skips misting when humidity is already high and extends it on hot afternoons — capped by hard safety limits.',
    tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  },
  {
    icon: Sprout,
    title: 'Tray growth tracking',
    desc: 'Follow each tray from soaking to harvest, with day counters, stage illustrations, yield and cycle history.',
    tone: 'bg-brand-100 text-brand-700 dark:bg-emerald-950/70 dark:text-brand-300',
  },
  {
    icon: Droplets,
    title: 'Water savings analytics',
    desc: 'Daily, weekly and monthly comparisons against traditional flood irrigation, plus CSV export for your records.',
    tone: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300',
  },
  {
    icon: ShieldCheck,
    title: 'Safety-first pump control',
    desc: 'No dry running below the minimum tank level, a hard runtime ceiling, and instant shutdown if the controller goes offline.',
    tone: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
  },
  {
    icon: BellRing,
    title: 'Alerts that reach you',
    desc: 'In-app alerts with live toasts, optional email alerts via SMTP, and a complete alert history you can filter.',
    tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  },
  {
    icon: Cpu,
    title: 'Built for real ESP32 hardware',
    desc: 'A ready-to-flash Arduino sketch pushes readings with an API key and polls for pump commands with acknowledgement.',
    tone: 'bg-earth-100 text-earth-800 dark:bg-emerald-950/60 dark:text-earth-200',
  },
  {
    icon: Cloud,
    title: 'Serverless cloud backend',
    desc: 'The REST API runs as Vercel functions on Supabase Postgres — no servers to babysit, with row-level security on every table.',
    tone: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  },
];

const ADAPTIVE_RULES = [
  {
    icon: Droplets,
    title: 'High humidity → skip',
    desc: 'If ambient humidity is at or above your threshold (default 85%), the adaptive schedule is skipped — the roots already have enough moisture.',
    accent: 'border-sky-300 dark:border-sky-800',
    chip: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
    sample: 'Humidity 86% → skipped',
  },
  {
    icon: Zap,
    title: 'Hot afternoon → boost',
    desc: 'When temperature crosses the heat threshold (default 29°C), adaptive misting runs longer by the boost factor (default 1.5×) to stop roots drying out.',
    accent: 'border-amber-300 dark:border-amber-800',
    chip: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    sample: '60s → 90s at 30°C',
  },
  {
    icon: ShieldCheck,
    title: 'Low water → hard stop',
    desc: 'Below the minimum safe water level the pump can never start, and a running pump is cut off immediately. A watchdog also caps every run at the maximum runtime.',
    accent: 'border-red-300 dark:border-red-900',
    chip: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
    sample: 'Tank < 20% → pump locked',
  },
];

const STACK = [
  { label: 'ESP32', detail: 'Wi-Fi controller' },
  { label: 'DHT22', detail: 'Temp + humidity' },
  { label: 'HC-SR04', detail: 'Tank depth' },
  { label: 'React + Vite', detail: 'Dashboard UI' },
  { label: 'Node + Express', detail: 'REST API' },
  { label: 'Vercel', detail: 'Serverless functions' },
  { label: 'Supabase', detail: 'Postgres + RLS' },
  { label: 'Tailwind CSS', detail: 'Mobile-first design' },
];

const API_SNIPPET = `POST /api/device/readings
x-api-key: <device key>

{
  "temperature": 26.4,
  "humidity": 68.0,
  "waterLevel": 78.5
}`;

export default function AboutPage() {
  const { isAuthenticated } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useLanguage();
  const { addToast } = useToast();

  const [contact, setContact] = useState({ name: '', email: '', subject: '', message: '' });
  const [contactErrors, setContactErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const setContactField = (key, value) => {
    setContact((prev) => ({ ...prev, [key]: value }));
    setContactErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const submitContact = async (e) => {
    e.preventDefault();
    const errors = {};
    if (contact.name.trim().length < 2) errors.name = 'Please enter your name.';
    if (!/^\S+@\S+\.\S+$/.test(contact.email.trim())) errors.email = 'Enter a valid email address.';
    if (contact.subject.trim().length < 3) errors.subject = 'Add a short subject.';
    if (contact.message.trim().length < 10) errors.message = 'Write at least 10 characters so we can help.';
    setContactErrors(errors);
    if (Object.keys(errors).length) return;

    setSending(true);
    try {
      const res = await api.post('/contact', {
        name: contact.name.trim(),
        email: contact.email.trim().toLowerCase(),
        subject: contact.subject.trim(),
        message: contact.message.trim(),
      });
      setSent(true);
      setContact({ name: '', email: '', subject: '', message: '' });
      addToast({
        title: 'Message sent',
        message: res.data.message || 'Thanks — we will get back to you soon.',
        severity: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Could not send message',
        message: err.friendlyMessage,
        severity: 'critical',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-earth-50 dark:bg-[#0b120e] text-stone-900 dark:text-stone-100">
      {/* Top bar */}
      <header className="sticky top-0 z-40 bg-white/85 dark:bg-[#0f1813]/85 backdrop-blur-md border-b border-earth-200/80 dark:border-emerald-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/about" className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-600 to-brand-800 text-white flex items-center justify-center shadow-glow shrink-0">
              <Sprout className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold leading-tight text-brand-900 dark:text-brand-200 truncate">
                {t('appName')}
              </p>
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400 truncate hidden sm:block">
                {t('appSubtitle')}
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1 text-sm font-semibold text-stone-600 dark:text-stone-300" aria-label="About page sections">
            <a href="#how-it-works" className="px-3 py-2 rounded-lg hover:bg-earth-100 dark:hover:bg-emerald-950/70 transition">
              How it works
            </a>
            <a href="#features" className="px-3 py-2 rounded-lg hover:bg-earth-100 dark:hover:bg-emerald-950/70 transition">
              Features
            </a>
            <a href="#technology" className="px-3 py-2 rounded-lg hover:bg-earth-100 dark:hover:bg-emerald-950/70 transition">
              Technology
            </a>
            <a href="#contact" className="px-3 py-2 rounded-lg hover:bg-earth-100 dark:hover:bg-emerald-950/70 transition">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language between English and Tamil"
              className="px-2.5 py-2 rounded-xl text-xs font-bold bg-earth-100 hover:bg-earth-200 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/70 text-stone-700 dark:text-stone-200 transition"
            >
              {lang === 'en' ? 'தமிழ்' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2.5 rounded-xl bg-earth-100 hover:bg-earth-200 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/70 text-stone-700 dark:text-stone-200 transition"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link to={isAuthenticated ? '/' : '/login'}>
              <Button size="sm" className="whitespace-nowrap">
                {isAuthenticated ? 'Open Dashboard' : 'Sign In'}
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-brand-50 via-earth-50 to-earth-50 dark:from-[#0d1a12] dark:via-[#0b120e] dark:to-[#0b120e]" aria-hidden="true" />
          <div className="absolute -top-24 -right-24 w-[28rem] h-[28rem] rounded-full bg-brand-200/40 dark:bg-emerald-900/20 blur-3xl" aria-hidden="true" />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-14 sm:pt-16 sm:pb-20 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-emerald-950/70 border border-brand-200 dark:border-emerald-900 text-xs font-bold text-brand-800 dark:text-brand-300 shadow-sm">
                <Leaf className="w-3.5 h-3.5" />
                Smart hydroponic fodder cultivation
              </span>
              <h1 className="mt-5 text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.08] text-stone-900 dark:text-stone-50">
                Fresh green fodder in{' '}
                <span className="text-brand-700 dark:text-brand-400">7–8 days</span>, using up to{' '}
                <span className="text-brand-700 dark:text-brand-400">90% less water</span>.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-stone-600 dark:text-stone-300 leading-relaxed max-w-xl">
                Fodder Sense is an IoT-powered indoor fodder unit for dairy farmers. It watches the
                growing room with sensors, waters on a smart adaptive schedule, and keeps you in
                control from a simple dashboard — even on a basic smartphone.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link to={isAuthenticated ? '/' : '/login'}>
                  <Button size="lg">
                    {isAuthenticated ? 'Open Dashboard' : 'Explore the Dashboard'}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <a href="#how-it-works">
                  <Button variant="secondary" size="lg">
                    <Info className="w-4 h-4" />
                    How it works
                  </Button>
                </a>
              </div>

              <dl className="mt-8 grid grid-cols-3 gap-4 max-w-md">
                {[
                  { value: '90%', label: 'Less water used' },
                  { value: '7–8', label: 'Day growth cycle' },
                  { value: '24/7', label: 'Live monitoring' },
                ].map((stat) => (
                  <div key={stat.label}>
                    <dt className="text-2xl sm:text-3xl font-extrabold text-brand-800 dark:text-brand-300 tabular-nums">
                      {stat.value}
                    </dt>
                    <dd className="text-xs font-semibold text-stone-500 dark:text-stone-400 mt-0.5 leading-snug">
                      {stat.label}
                    </dd>
                  </div>
                ))}
              </dl>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12 }}
              className="relative"
            >
              <Card className="p-5 sm:p-6 overflow-hidden">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                      Inside the grow room
                    </p>
                    <p className="font-extrabold text-lg text-stone-900 dark:text-stone-50">
                      From seed to fresh fodder
                    </p>
                  </div>
                  <Badge color="green" dot>
                    Live
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/70 p-3.5">
                    <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                      <Thermometer className="w-4 h-4" />
                      <span className="text-xs font-bold">Temperature</span>
                    </div>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-stone-900 dark:text-stone-50">
                      24–29°C
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">Alert outside 18–32°C</p>
                  </div>
                  <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/70 p-3.5">
                    <div className="flex items-center gap-2 text-sky-700 dark:text-sky-300">
                      <Droplets className="w-4 h-4" />
                      <span className="text-xs font-bold">Humidity</span>
                    </div>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-stone-900 dark:text-stone-50">
                      60–80%
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">Skip misting above 85%</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-earth-50 dark:bg-emerald-950/40 border border-earth-100 dark:border-emerald-950 p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    <span>Water tank</span>
                    <span className="text-brand-700 dark:text-brand-400">Safe misting range</span>
                  </div>
                  <div className="h-3 rounded-full bg-earth-200 dark:bg-emerald-950 overflow-hidden mb-2" aria-hidden="true">
                    <div className="h-full w-[78%] rounded-full bg-gradient-to-r from-sky-400 to-brand-600" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                    <span>0%</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                      <ShieldCheck className="w-3 h-3" /> Pump locks below 20%
                    </span>
                    <span>100%</span>
                  </div>
                </div>

                <div className="mt-4 rounded-2xl overflow-hidden">
                  <PlantStageIllustration stage="growing" />
                </div>
                <p className="mt-3 text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                  Two staggered trays keep a steady daily supply: while one is growing, the other
                  is soaking or ready to harvest.
                </p>
              </Card>
            </motion.div>
          </div>
        </section>

        {/* Why it matters */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                icon: TrendingDown,
                title: 'The challenge',
                body: 'Dairy farmers spend heavily on bought fodder. Traditional green fodder needs large fields and thousands of litres of water per cycle — scarce when borewells run low in summer.',
                tone: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
              },
              {
                icon: Sprout,
                title: 'Our approach',
                body: 'Grow fodder indoors in stacked trays with a fraction of the water. Sensors watch temperature, humidity and tank level while an adaptive controller mists only when the crop actually needs it.',
                tone: 'bg-brand-100 text-brand-700 dark:bg-emerald-950/70 dark:text-brand-300',
              },
              {
                icon: HeartHandshake,
                title: 'The outcome',
                body: 'A fresh, high-moisture green fodder supplement every single day, lower water and input costs, and a live dashboard that tells you at a glance whether the grow room is healthy.',
                tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
              },
            ].map(({ icon: Icon, title, body, tone }) => (
              <Card key={title} className="p-6 card-hover">
                <span className={`w-12 h-12 rounded-2xl flex items-center justify-center ${tone}`}>
                  <Icon className="w-6 h-6" />
                </span>
                <h2 className="mt-4 text-lg font-extrabold text-stone-900 dark:text-stone-50">{title}</h2>
                <p className="mt-2 text-sm text-stone-600 dark:text-stone-300 leading-relaxed">{body}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* How it works / architecture */}
        <section id="how-it-works" className="bg-white dark:bg-[#0f1813] border-y border-earth-200/70 dark:border-emerald-950 scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="max-w-2xl mb-8">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                How it works
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">
                From sensor reading to smart misting in five steps
              </h2>
              <p className="mt-3 text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
                Every reading travels from the grow room to your phone in about a second. The same
                event pipeline drives the dashboard, the safety checks and the adaptive pump logic.
              </p>
            </div>

            <ArchitectureFlow />

            <div className="mt-10">
              <div className="flex items-center gap-2 mb-4">
                <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                  <Zap className="w-4 h-4" />
                </span>
                <h3 className="text-lg font-extrabold text-stone-900 dark:text-stone-50">
                  Three rules that make watering adaptive
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {ADAPTIVE_RULES.map(({ icon: Icon, title, desc, accent, chip, sample }) => (
                  <div
                    key={title}
                    className={`rounded-2xl border-2 ${accent} bg-earth-50/60 dark:bg-[#121c16] p-5 flex flex-col`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${chip}`}>
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${chip}`}>
                        {sample}
                      </span>
                    </div>
                    <h4 className="font-bold text-stone-900 dark:text-stone-50">{title}</h4>
                    <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-300 leading-relaxed">{desc}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-stone-500 dark:text-stone-400">
                All thresholds are editable in Settings — the defaults match a typical 7–8 day
                maize or barley fodder cycle in a warm Indian grow room.
              </p>
            </div>
          </div>
        </section>

        {/* Growth timeline */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="max-w-2xl mb-8">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
              The 7–8 day cycle
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">
              What happens inside a tray, day by day
            </h2>
            <p className="mt-3 text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
              No soil, no sunlight needed. Just clean water, the right warmth and humidity, and a
              little patience.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {GROWTH_TIMELINE.map((step, idx) => (
              <motion.div
                key={step.stage}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.06, duration: 0.35 }}
              >
                <Card className="p-4 h-full flex flex-col">
                  <PlantStageIllustration stage={step.stage} />
                  <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                    {step.day}
                  </p>
                  <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-50">{step.title}</h3>
                  <p className="mt-1 text-xs text-stone-600 dark:text-stone-300 leading-relaxed">{step.desc}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section id="features" className="bg-white dark:bg-[#0f1813] border-y border-earth-200/70 dark:border-emerald-950 scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="max-w-2xl mb-8">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                What&apos;s in the box
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">
                Everything a small dairy farm needs to grow fodder with confidence
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {FEATURES.map(({ icon: Icon, title, desc, tone }, idx) => (
                <motion.div
                  key={title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: Math.min(idx * 0.04, 0.24), duration: 0.35 }}
                >
                  <Card className="p-5 h-full card-hover">
                    <span className={`w-11 h-11 rounded-2xl flex items-center justify-center ${tone}`}>
                      <Icon className="w-5 h-5" />
                    </span>
                    <h3 className="mt-3.5 font-bold text-stone-900 dark:text-stone-50">{title}</h3>
                    <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-300 leading-relaxed">{desc}</p>
                  </Card>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Technology */}
        <section id="technology" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 scroll-mt-20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                Under the hood
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">
                A serverless stack built for reliable IoT telemetry
              </h2>
              <p className="mt-3 text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
                The controller talks to a REST API with a device-specific key. The API runs as
                Vercel serverless functions: it validates every reading, stores it in Supabase
                Postgres, evaluates automation and safety rules on every controller heartbeat, and
                the React client polls for fresh data. The dashboard is mobile-first and speaks both
                English and Tamil.
              </p>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {STACK.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-2xl border border-earth-200 dark:border-emerald-900 bg-white dark:bg-[#121c16] p-3"
                  >
                    <p className="text-xs font-bold text-stone-900 dark:text-stone-100">{item.label}</p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">{item.detail}</p>
                  </div>
                ))}
              </div>

              <ul className="mt-6 space-y-2.5 text-sm text-stone-600 dark:text-stone-300">
                {[
                  'JWT authentication with admin and farmer roles',
                  'Device API keys stored only as SHA-256 hashes',
                  'Zod request validation and rate limiting on every route',
                  'Row Level Security on every Supabase table — only the API can read or write',
                  'Automatic data retention cleanup (30d readings, 90d alerts)',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-4">
              <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-3 mb-3">
                  <span className="w-10 h-10 rounded-2xl bg-brand-100 dark:bg-emerald-950 text-brand-700 dark:text-brand-300 flex items-center justify-center">
                    <Wifi className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="font-bold text-stone-900 dark:text-stone-50">ESP32 controller flow</h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      Push a reading, then poll for commands
                    </p>
                  </div>
                </div>
                <pre className="rounded-2xl bg-stone-900 dark:bg-black/50 text-emerald-100 text-[11px] sm:text-xs leading-relaxed p-4 overflow-x-auto font-mono">
                  <code>{API_SNIPPET}</code>
                </pre>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  {[
                    { icon: Clock, label: '1. Push reading every 5s' },
                    { icon: Cloud, label: '2. API stores + checks safety' },
                    { icon: Gauge, label: '3. Poll pump commands + ack' },
                  ].map(({ icon: Icon, label }) => (
                    <div
                      key={label}
                      className="flex items-center gap-2 rounded-xl bg-earth-50 dark:bg-emerald-950/40 border border-earth-100 dark:border-emerald-950 px-3 py-2.5 font-semibold text-stone-700 dark:text-stone-300"
                    >
                      <Icon className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                      {label}
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                  The firmware sketch lives in{' '}
                  <code className="font-mono text-stone-700 dark:text-stone-300">
                    firmware/fodder_sense_esp32/
                  </code>
                  . It also enforces local safety limits: relay off below minimum water level and a
                  hard cap on runtime.
                </p>
              </Card>

              <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-3 mb-2">
                  <span className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5" />
                  </span>
                  <h3 className="font-bold text-stone-900 dark:text-stone-50">Safe by default</h3>
                </div>
                <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                  If the tank is low, the controller is offline, or a sensor reports a fault, the
                  system raises an alert, stops the pump and records exactly why. Nothing runs
                  unattended without a safety net.
                </p>
              </Card>
            </div>
          </div>
        </section>

        {/* Contact */}
        <section id="contact" className="bg-white dark:bg-[#0f1813] border-t border-earth-200/70 dark:border-emerald-950 scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-5 gap-8">
            <div className="lg:col-span-2">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                Get in touch
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">
                Planning a unit for your farm or college project?
              </h2>
              <p className="mt-3 text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
                Send a message with your questions about the hardware, the adaptive watering logic,
                or deploying the dashboard. Messages appear in the admin alerts so nothing gets
                missed.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-stone-600 dark:text-stone-300">
                <li className="flex items-start gap-2.5">
                  <Cpu className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
                  Hardware: ESP32, DHT22, HC-SR04, 5V relay + pump
                </li>
                <li className="flex items-start gap-2.5">
                  <Waves className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
                  Software: React + Express on Vercel serverless, Supabase Postgres
                </li>
                <li className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
                  Designed for smallholder dairy farms in Tamil Nadu
                </li>
              </ul>
              <div className="mt-6 rounded-2xl bg-earth-50 dark:bg-emerald-950/40 border border-earth-100 dark:border-emerald-950 p-4 text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Already have an account?{' '}
                <Link to="/login" className="font-bold text-brand-700 dark:text-brand-400 hover:underline">
                  Sign in
                </Link>{' '}
                to open your live dashboard.
              </div>
            </div>

            <div className="lg:col-span-3">
              <Card className="p-5 sm:p-6">
                {sent && (
                  <div
                    role="status"
                    className="mb-5 rounded-2xl border border-brand-200 dark:border-emerald-800 bg-brand-50 dark:bg-emerald-950/50 p-4 flex items-start gap-3"
                  >
                    <CheckCircle2 className="w-5 h-5 text-brand-700 dark:text-brand-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-brand-900 dark:text-brand-200">
                        Thank you — your message is in.
                      </p>
                      <p className="text-xs text-brand-800 dark:text-brand-300 mt-0.5">
                        We&apos;ll get back to you at the email address you shared. You can send
                        another message any time.
                      </p>
                    </div>
                  </div>
                )}

                <form onSubmit={submitContact} className="space-y-4" noValidate>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="label-text">
                        Your name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        autoComplete="name"
                        value={contact.name}
                        onChange={(e) => setContactField('name', e.target.value)}
                        placeholder="e.g. Murugan S."
                        aria-invalid={Boolean(contactErrors.name)}
                        className={`input-field ${contactErrors.name ? 'border-red-400 dark:border-red-700' : ''}`}
                      />
                      {contactErrors.name && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">{contactErrors.name}</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="label-text">
                        Email address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                        <input
                          id="contact-email"
                          type="email"
                          autoComplete="email"
                          value={contact.email}
                          onChange={(e) => setContactField('email', e.target.value)}
                          placeholder="you@example.com"
                          aria-invalid={Boolean(contactErrors.email)}
                          className={`input-field pl-10 ${contactErrors.email ? 'border-red-400 dark:border-red-700' : ''}`}
                        />
                      </div>
                      {contactErrors.email && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">{contactErrors.email}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-subject" className="label-text">
                      Subject
                    </label>
                    <input
                      id="contact-subject"
                      type="text"
                      value={contact.subject}
                      onChange={(e) => setContactField('subject', e.target.value)}
                      placeholder="e.g. Question about the ESP32 firmware"
                      aria-invalid={Boolean(contactErrors.subject)}
                      className={`input-field ${contactErrors.subject ? 'border-red-400 dark:border-red-700' : ''}`}
                    />
                    {contactErrors.subject && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{contactErrors.subject}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="label-text">
                      Message
                    </label>
                    <textarea
                      id="contact-message"
                      rows={5}
                      value={contact.message}
                      onChange={(e) => setContactField('message', e.target.value)}
                      placeholder="Tell us about your farm, your setup, or what you'd like to know…"
                      aria-invalid={Boolean(contactErrors.message)}
                      className={`input-field resize-y ${contactErrors.message ? 'border-red-400 dark:border-red-700' : ''}`}
                    />
                    {contactErrors.message && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{contactErrors.message}</p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      We only use your email to reply to this message.
                    </p>
                    <Button type="submit" loading={sending}>
                      <Send className="w-4 h-4" />
                      {sending ? 'Sending…' : 'Send Message'}
                    </Button>
                  </div>
                </form>
              </Card>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-earth-200/70 dark:border-emerald-950 bg-earth-50 dark:bg-[#0b120e]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-700 text-white flex items-center justify-center">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <p className="font-extrabold text-sm text-brand-900 dark:text-brand-200">Fodder Sense</p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Adaptive, water-efficient indoor fodder cultivation
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-xs font-semibold text-stone-500 dark:text-stone-400">
            <a href="#how-it-works" className="px-2 py-1 rounded-lg hover:text-brand-700 dark:hover:text-brand-400">
              How it works
            </a>
            <a href="#features" className="px-2 py-1 rounded-lg hover:text-brand-700 dark:hover:text-brand-400">
              Features
            </a>
            <a href="#contact" className="px-2 py-1 rounded-lg hover:text-brand-700 dark:hover:text-brand-400">
              Contact
            </a>
            <Link
              to={isAuthenticated ? '/' : '/login'}
              className="px-2 py-1 rounded-lg text-brand-700 dark:text-brand-400 hover:underline"
            >
              {isAuthenticated ? 'Dashboard' : 'Sign in'}
            </Link>
          </div>
        </div>
        <div className="border-t border-earth-200/60 dark:border-emerald-950">
          <p className="max-w-6xl mx-auto px-4 sm:px-6 py-4 text-[11px] text-stone-400 dark:text-stone-500 text-center sm:text-left">
            © {new Date().getFullYear()} Fodder Sense · Smart Hydroponic Fodder · An IoT & serverless web project
          </p>
        </div>
      </footer>
    </div>
  );
}
