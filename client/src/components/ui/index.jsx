import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useEffect } from 'react';
import { useToast } from '../../context/ToastContext';

export function Card({ children, className = '', hover = false, ...props }) {
  return (
    <div
      className={`card-surface ${hover ? 'card-hover' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

const BADGE_STYLES = {
  green: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800',
  yellow: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800',
  red: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/70 dark:text-red-300 dark:border-red-800',
  blue: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800',
  earth: 'bg-earth-100 text-earth-800 border-earth-200 dark:bg-stone-800 dark:text-earth-200 dark:border-stone-700',
  stone: 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
};

export function Badge({ children, color = 'green', className = '', dot = false }) {
  const dotColor = {
    green: 'bg-emerald-500',
    yellow: 'bg-amber-500',
    red: 'bg-red-500',
    blue: 'bg-sky-500',
    earth: 'bg-earth-600',
    stone: 'bg-stone-400',
  }[color];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${BADGE_STYLES[color] || BADGE_STYLES.stone} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />}
      {children}
    </span>
  );
}

const BTN_VARIANTS = {
  primary:
    'bg-brand-700 hover:bg-brand-800 text-white shadow-sm disabled:bg-stone-300 dark:disabled:bg-stone-700 dark:disabled:text-stone-400',
  secondary:
    'bg-earth-100 hover:bg-earth-200 text-stone-800 border border-earth-200 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-stone-100 dark:border-emerald-900',
  danger:
    'bg-red-600 hover:bg-red-700 text-white shadow-sm disabled:bg-stone-300',
  ghost:
    'hover:bg-stone-100 dark:hover:bg-emerald-950/60 text-stone-700 dark:text-stone-300',
  outline:
    'border border-brand-600 text-brand-700 hover:bg-brand-50 dark:border-brand-500 dark:text-brand-400 dark:hover:bg-brand-950/40',
};

const BTN_SIZES = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-6 py-3.5 text-base rounded-2xl gap-2.5',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  disabled = false,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 ${BTN_VARIANTS[variant] || BTN_VARIANTS.primary} ${BTN_SIZES[size] || BTN_SIZES.md} ${className}`}
      {...props}
    >
      {loading && (
        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
      )}
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, disabled = false, label, size = 'md' }) {
  const trackSize = size === 'lg' ? 'w-16 h-9' : 'w-12 h-7';
  const thumbSize = size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';
  const shift = size === 'lg' ? 'translate-x-7' : 'translate-x-5';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${trackSize} ${
        checked ? 'bg-brand-600' : 'bg-stone-300 dark:bg-stone-700'
      }`}
    >
      <span
        className={`pointer-events-none inline-block rounded-full bg-white shadow transform transition duration-200 ${thumbSize} ${
          checked ? shift : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function Skeleton({ className = '' }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-stone-200/80 dark:bg-emerald-950/60 ${className}`}
    />
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      {Icon && (
        <div className="w-14 h-14 rounded-2xl bg-brand-50 dark:bg-emerald-950/80 text-brand-700 dark:text-brand-400 flex items-center justify-center mb-4">
          <Icon className="w-7 h-7" />
        </div>
      )}
      <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">{title}</h3>
      {description && (
        <p className="mt-1.5 text-sm text-stone-500 dark:text-stone-400 max-w-sm">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className={`relative z-10 w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121c16] border border-earth-200 dark:border-emerald-900 shadow-2xl p-6`}
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 id="modal-title" className="text-lg font-bold text-stone-900 dark:text-stone-100">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:bg-emerald-950"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function ToastContainer() {
  const { toasts, dismiss } = useToast();

  const iconMap = {
    critical: <XCircle className="w-5 h-5 text-red-500 shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
    success: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />,
    info: <Info className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />,
  };

  const borderMap = {
    critical: 'border-red-300 dark:border-red-800',
    warning: 'border-amber-300 dark:border-amber-800',
    success: 'border-emerald-300 dark:border-emerald-800',
    info: 'border-earth-200 dark:border-emerald-800',
  };

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-[60] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, x: 40, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.95 }}
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-2xl bg-white/95 dark:bg-[#142219]/95 backdrop-blur border shadow-lg ${borderMap[toast.severity] || borderMap.info}`}
          >
            {iconMap[toast.severity] || iconMap.info}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-snug">
                {toast.title}
              </p>
              {toast.message && (
                <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5 leading-relaxed">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm sm:text-base text-stone-500 dark:text-stone-400 mt-1">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}
