import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Droplets,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sprout,
  Sun,
  Waves,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui';

const DEMO_ACCOUNTS = [
  {
    label: 'Farm Admin',
    email: 'admin@foddersense.io',
    password: 'Admin@12345',
    hint: 'Full access — settings, users & pump control',
  },
  {
    label: 'Farmer',
    email: 'farmer@foddersense.io',
    password: 'Farmer@12345',
    hint: 'Day-to-day monitoring, growth & watering',
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { lang, toggleLang } = useLanguage();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const redirectTo = location.state?.from?.pathname || '/';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const user = await login(email.trim().toLowerCase(), password);
      addToast({
        title: `Welcome back, ${user.name.split(' ')[0]}!`,
        message: 'Your farm dashboard is live.',
        severity: 'success',
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.friendlyMessage || 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setError('');
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-earth-50 dark:bg-[#0b120e]">
      {/* Brand panel */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-emerald-900 text-white p-10 xl:p-14">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-emerald-400/20 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-32 -left-20 w-96 h-96 rounded-full bg-lime-300/10 blur-3xl" aria-hidden="true" />
        <div className="absolute inset-0 opacity-[0.07]" aria-hidden="true" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '26px 26px' }} />

        <Link to="/about" className="relative z-10 flex items-center gap-3 w-fit">
          <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center border border-white/20">
            <Sprout className="w-7 h-7" />
          </div>
          <div>
            <p className="font-extrabold text-xl leading-tight">Fodder Sense</p>
            <p className="text-xs text-emerald-100/80 font-medium">Smart Hydroponic Fodder</p>
          </div>
        </Link>

        <div className="relative z-10 max-w-lg">
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-4xl xl:text-5xl font-extrabold leading-[1.1] tracking-tight"
          >
            Fresh green fodder every day, using up to 90% less water.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12 }}
            className="mt-5 text-emerald-50/90 text-base xl:text-lg leading-relaxed"
          >
            Monitor temperature, humidity and tank level live. Let the adaptive
            controller mist on schedule — and skip or boost watering when the
            weather changes.
          </motion.p>

          <motion.ul
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.22 }}
            className="mt-8 space-y-3.5 text-sm font-medium text-emerald-50"
          >
            {[
              { icon: Waves, text: 'Live ESP32 sensor telemetry over Socket.io' },
              { icon: Droplets, text: 'Water savings vs traditional flood irrigation' },
              { icon: CheckCircle2, text: '7–8 day tray growth cycles with harvest tracking' },
              { icon: ShieldCheck, text: 'Safety locks: no dry running, capped pump runtime' },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                {text}
              </li>
            ))}
          </motion.ul>
        </div>

        <p className="relative z-10 text-xs text-emerald-100/70">
          Indoor hydroponic fodder cultivation · Designed for small & marginal dairy farms
        </p>
      </aside>

      {/* Form panel */}
      <main className="relative flex flex-col min-h-screen">
        <div className="flex items-center justify-between p-4 sm:p-6">
          <Link to="/about" className="lg:hidden flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-brand-700 text-white flex items-center justify-center shadow-glow">
              <Sprout className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-lg text-brand-900 dark:text-brand-200">Fodder Sense</span>
          </Link>
          <div className="flex items-center gap-2 ml-auto">
            <Link
              to="/about"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-earth-100 dark:hover:bg-emerald-950/70 transition"
            >
              <Info className="w-4 h-4" />
              About the project
            </Link>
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
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center px-4 pb-10">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="w-full max-w-md"
          >
            <div className="mb-7">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">
                Sign in to your farm
              </h2>
              <p className="text-sm text-stone-500 dark:text-stone-400 mt-1.5">
                Use your Fodder Sense account to view live sensors and control the pump.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="card-surface p-6 space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="label-text">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@farm.com"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="label-text">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="input-field pl-10 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-emerald-950"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" size="lg" loading={submitting} className="w-full mt-2">
                {submitting ? 'Signing in…' : 'Sign In'}
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </Button>
            </form>

            <div className="mt-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-2.5">
                Demo accounts — tap to fill
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => fillDemo(account)}
                    className="text-left p-3.5 rounded-2xl border border-earth-200 dark:border-emerald-900 bg-white dark:bg-[#121c16] hover:border-brand-400 dark:hover:border-brand-500 hover:shadow-soft transition"
                  >
                    <span className="flex items-center justify-between">
                      <span className="text-sm font-bold text-stone-900 dark:text-stone-100">
                        {account.label}
                      </span>
                      <ArrowRight className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    </span>
                    <span className="block text-xs text-stone-500 dark:text-stone-400 mt-0.5 break-all">
                      {account.email}
                    </span>
                    <span className="block text-[11px] text-stone-400 dark:text-stone-500 mt-1 leading-snug">
                      {account.hint}
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-3 leading-relaxed">
                Demo passwords are shown in the project README. Change them and your
                secrets before deploying to production.
              </p>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
