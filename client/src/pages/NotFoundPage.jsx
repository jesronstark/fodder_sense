import { Link, useLocation } from 'react-router-dom';
import { Sprout } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Button } from '../components/ui';

export default function NotFoundPage() {
  const { t } = useLanguage();
  const location = useLocation();
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center bg-earth-50 dark:bg-[#0b120e]">
      <div className="w-16 h-16 rounded-2xl bg-brand-700 text-white flex items-center justify-center shadow-glow mb-6">
        <Sprout className="w-9 h-9" />
      </div>
      <p className="text-6xl sm:text-7xl font-extrabold tracking-tight text-brand-800 dark:text-brand-300">
        404
      </p>
      <h1 className="mt-3 text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-stone-50">
        This page has not sprouted yet
      </h1>
      <p className="mt-2 text-sm text-stone-500 dark:text-stone-400 max-w-md leading-relaxed">
        We couldn&apos;t find{' '}
        <span className="font-semibold text-stone-700 dark:text-stone-300">{location.pathname}</span>.
        It may have moved, or the link might be mistyped.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link to="/">
          <Button size="lg">{t('navDashboard')}</Button>
        </Link>
        <Link to="/login">
          <Button variant="secondary" size="lg">
            Sign In
          </Button>
        </Link>
      </div>
    </div>
  );
}
