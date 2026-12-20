import { useState } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Droplets,
  Info,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  SlidersHorizontal,
  Sprout,
  Sun,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import NotificationBell from './NotificationBell';
import { Badge } from '../ui';

export default function AppShell() {
  const { user, isAdmin, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useLanguage();
  const { connected, settings, unreadCount } = useSocket();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);

  const navItems = [
    { to: '/', label: t('navDashboard'), icon: LayoutDashboard, end: true },
    { to: '/growth', label: t('navGrowth'), icon: Sprout },
    { to: '/automation', label: t('navAutomation'), icon: SlidersHorizontal },
    { to: '/sensors', label: t('navSensors'), icon: Activity },
    { to: '/water', label: t('navWater'), icon: Droplets },
    { to: '/notifications', label: t('navNotifications'), icon: Bell, badge: unreadCount },
    { to: '/about', label: t('navAbout'), icon: Info },
  ];

  const secondaryItems = [
    { to: '/profile', label: t('navProfile'), icon: User },
    { to: '/settings', label: t('navSettings'), icon: Settings },
    ...(isAdmin ? [{ to: '/register', label: t('navUsers'), icon: Users }] : []),
  ];

  const mobileTabs = [
    { to: '/', label: t('navDashboard'), icon: LayoutDashboard, end: true },
    { to: '/growth', label: t('navGrowth'), icon: Sprout },
    { to: '/automation', label: t('navAutomation'), icon: SlidersHorizontal },
    { to: '/sensors', label: t('navSensors'), icon: Activity },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-earth-50 dark:bg-[#0b120e] text-stone-900 dark:text-stone-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-earth-200 dark:border-emerald-950 bg-white dark:bg-[#0f1813] sticky top-0 h-screen">
        <div className="p-5 border-b border-earth-100 dark:border-emerald-950">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-white flex items-center justify-center shadow-glow">
              <Sprout className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="font-extrabold text-lg leading-tight text-brand-900 dark:text-brand-200 truncate">
                {t('appName')}
              </div>
              <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400 truncate">
                {t('appSubtitle')}
              </div>
            </div>
          </Link>
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-brand-700 text-white shadow-sm'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-earth-100 dark:hover:bg-emerald-950/70'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="w-5 h-5 shrink-0" />
                <span>{label}</span>
              </span>
              {badge > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-500 text-white">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </NavLink>
          ))}

          <div className="pt-4 mt-4 border-t border-earth-100 dark:border-emerald-950 space-y-1">
            {secondaryItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-brand-700 text-white shadow-sm'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-earth-100 dark:hover:bg-emerald-950/70'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="p-4 border-t border-earth-100 dark:border-emerald-950">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-brand-100 dark:bg-emerald-900 text-brand-800 dark:text-brand-200 font-bold flex items-center justify-center shrink-0">
              {(user?.name || 'F').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold truncate">{user?.name}</p>
              <p className="text-xs text-stone-500 dark:text-stone-400 capitalize">{user?.role}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-red-700 dark:text-red-400 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/70 transition"
          >
            <LogOut className="w-4 h-4" />
            {t('navLogout')}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white/85 dark:bg-[#0f1813]/85 backdrop-blur-md border-b border-earth-200/80 dark:border-emerald-950">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="lg:hidden flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-brand-700 text-white flex items-center justify-center">
                <Sprout className="w-5 h-5" />
              </div>
              <span className="font-extrabold text-base text-brand-900 dark:text-brand-200">
                {t('appName')}
              </span>
            </Link>

            <div className="hidden sm:flex items-center gap-2">
              <Badge color={connected ? 'green' : 'yellow'} dot>
                {connected ? (
                  <span className="inline-flex items-center gap-1">
                    <Wifi className="w-3 h-3" /> Live
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <WifiOff className="w-3 h-3" /> Reconnecting
                  </span>
                )}
              </Badge>
              {settings?.demoMode && (
                <Badge color="earth">{t('demoMode')}</Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language between English and Tamil"
              title="English / தமிழ்"
              className="px-2.5 py-2 rounded-xl text-xs font-bold bg-earth-100 hover:bg-earth-200 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/70 text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 transition"
            >
              <Languages className="w-4 h-4" />
              <span>{lang === 'en' ? 'தமிழ்' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2.5 rounded-xl bg-earth-100 hover:bg-earth-200 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/70 text-stone-700 dark:text-stone-200 transition"
            >
              {isDark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
            </button>

            <NotificationBell />
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 dark:bg-[#0f1813]/95 backdrop-blur-md border-t border-earth-200 dark:border-emerald-950 grid grid-cols-5"
      >
        {mobileTabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
                isActive
                  ? 'text-brand-700 dark:text-brand-400'
                  : 'text-stone-500 dark:text-stone-400'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span className="truncate max-w-[64px]">{label}</span>
          </NavLink>
        ))}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="Open more menu"
          className="relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-stone-500 dark:text-stone-400"
        >
          <Menu className="w-5 h-5" />
          <span>{t('navMore')}</span>
          {unreadCount > 0 && (
            <span className="absolute top-2 right-4 w-2 h-2 rounded-full bg-red-500" />
          )}
        </button>
      </nav>

      {/* Mobile More Drawer */}
      <AnimatePresence>
        {moreOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex items-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMoreOpen(false)}
              className="fixed inset-0 bg-black/50"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-full rounded-t-3xl bg-white dark:bg-[#121c16] border-t border-earth-200 dark:border-emerald-900 p-5 pb-8"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="font-bold text-base">{user?.name}</p>
                  <p className="text-xs text-stone-500 capitalize">{user?.role}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  className="p-2 rounded-xl hover:bg-stone-100 dark:hover:bg-emerald-950"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { to: '/water', label: t('navWater'), icon: Droplets },
                  { to: '/notifications', label: t('navNotifications'), icon: Bell, badge: unreadCount },
                  { to: '/about', label: t('navAbout'), icon: Info },
                  { to: '/profile', label: t('navProfile'), icon: User },
                  { to: '/settings', label: t('navSettings'), icon: Settings },
                  ...(isAdmin ? [{ to: '/register', label: t('navUsers'), icon: Users }] : []),
                ].map(({ to, label, icon: Icon, badge }) => (
                  <Link
                    key={to}
                    to={to}
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-3 p-3.5 rounded-2xl bg-earth-50 dark:bg-emerald-950/60 border border-earth-200/70 dark:border-emerald-900 font-semibold text-sm"
                  >
                    <Icon className="w-5 h-5 text-brand-700 dark:text-brand-400" />
                    <span className="truncate">{label}</span>
                    {badge > 0 && (
                      <span className="ml-auto px-1.5 py-0.5 text-[10px] rounded-full bg-red-600 text-white">
                        {badge}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  handleLogout();
                }}
                className="mt-4 w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 font-bold text-sm"
              >
                <LogOut className="w-4 h-4" />
                {t('navLogout')}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
