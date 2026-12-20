import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Mail,
  Phone,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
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
} from '../components/ui';
import { formatRelativeTime } from '../utils/formatters';

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  role: 'farmer',
  preferredLanguage: 'en',
};

const ROLE_BADGE = {
  admin: { color: 'green', label: 'Administrator' },
  farmer: { color: 'earth', label: 'Farmer' },
};

export default function RegisterPage() {
  const { t } = useLanguage();
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [form, setForm] = useState(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [creating, setCreating] = useState(false);
  const [lastCreated, setLastCreated] = useState(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [actionId, setActionId] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.get('/auth/users');
      setUsers(res.data.data.users || []);
    } catch (err) {
      setLoadError(err.friendlyMessage || 'Could not load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const errors = {};
    if (form.name.trim().length < 2) errors.name = 'Enter the full name (at least 2 characters).';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Enter a valid email address.';
    if (form.password.length < 8) errors.password = 'Password must be at least 8 characters.';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setCreating(true);
    try {
      const res = await api.post('/auth/register', {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        phone: form.phone.trim(),
        role: form.role,
        preferredLanguage: form.preferredLanguage,
      });
      const created = res.data.data.user;
      setLastCreated(created);
      setForm(EMPTY_FORM);
      addToast({
        title: 'Account created',
        message: `${created.name} can now sign in as ${created.role === 'admin' ? 'an administrator' : 'a farmer'}.`,
        severity: 'success',
      });
      await loadUsers();
    } catch (err) {
      const details = err.response?.data?.details;
      if (Array.isArray(details) && details.length) {
        const map = {};
        details.forEach((d) => {
          map[d.field] = d.message;
        });
        setFieldErrors(map);
      }
      addToast({
        title: 'Could not create account',
        message: err.friendlyMessage,
        severity: 'critical',
      });
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (target) => {
    setActionId(target.id);
    setConfirmBusy(true);
    try {
      const next = !target.isActive;
      await api.patch(`/auth/users/${target.id}`, { isActive: next });
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, isActive: next } : u))
      );
      addToast({
        title: next ? 'Account re-activated' : 'Account disabled',
        message: `${target.name} ${next ? 'can sign in again.' : 'will no longer be able to sign in.'}`,
        severity: next ? 'success' : 'warning',
      });
    } catch (err) {
      addToast({ title: 'Could not update account', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setActionId('');
      setConfirmTarget(null);
      setConfirmBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!needle) return true;
      return (
        u.name?.toLowerCase().includes(needle) ||
        u.email?.toLowerCase().includes(needle) ||
        (u.phone || '').toLowerCase().includes(needle)
      );
    });
  }, [users, search, roleFilter]);

  const stats = useMemo(() => {
    return {
      total: users.length,
      admins: users.filter((u) => u.role === 'admin').length,
      farmers: users.filter((u) => u.role === 'farmer').length,
      active: users.filter((u) => u.isActive).length,
    };
  }, [users]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navUsers')}
        subtitle="Create farm accounts for your team and control who can sign in."
        actions={
          <Badge color="green" dot>
            {stats.active} active of {stats.total}
          </Badge>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total accounts', value: stats.total, icon: Users, tone: 'bg-earth-100 text-earth-800 dark:bg-emerald-950/60 dark:text-brand-300' },
          { label: 'Administrators', value: stats.admins, icon: ShieldCheck, tone: 'bg-brand-100 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300' },
          { label: 'Farmers', value: stats.farmers, icon: UserCheck, tone: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300' },
          { label: 'Active now', value: stats.active, icon: CheckCircle2, tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' },
        ].map(({ label, value, icon: Icon, tone }) => (
          <Card key={label} className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-stone-500 dark:text-stone-400">{label}</p>
                <p className="text-2xl font-extrabold tabular-nums mt-1 text-stone-900 dark:text-stone-50">
                  {loading ? '—' : value}
                </p>
              </div>
              <span className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${tone}`}>
                <Icon className="w-5 h-5" />
              </span>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Create account */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="xl:col-span-2">
          <Card className="p-5 sm:p-6 h-full">
            <div className="flex items-center gap-3 mb-5">
              <span className="w-11 h-11 rounded-2xl bg-brand-700 text-white flex items-center justify-center shadow-sm shrink-0">
                <UserPlus className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-bold text-base text-stone-900 dark:text-stone-100">Add a team member</h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  New accounts can sign in immediately.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreate} className="space-y-4" noValidate>
              <div>
                <label htmlFor="register-name" className="label-text">
                  Full name
                </label>
                <input
                  id="register-name"
                  type="text"
                  autoComplete="off"
                  value={form.name}
                  onChange={(e) => setField('name', e.target.value)}
                  placeholder="e.g. Selvi Kumar"
                  aria-invalid={Boolean(fieldErrors.name)}
                  className="input-field"
                />
                {fieldErrors.name && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.name}</p>}
              </div>

              <div>
                <label htmlFor="register-email" className="label-text">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                  <input
                    id="register-email"
                    type="email"
                    autoComplete="off"
                    value={form.email}
                    onChange={(e) => setField('email', e.target.value)}
                    placeholder="name@farm.com"
                    aria-invalid={Boolean(fieldErrors.email)}
                    className="input-field pl-10"
                  />
                </div>
                {fieldErrors.email && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.email}</p>}
              </div>

              <div>
                <label htmlFor="register-phone" className="label-text">
                  Phone <span className="font-normal text-stone-400">(optional)</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                  <input
                    id="register-phone"
                    type="tel"
                    autoComplete="off"
                    value={form.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    placeholder="+91 98765 43210"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="register-password" className="label-text">
                  Temporary password
                </label>
                <div className="relative">
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => setField('password', e.target.value)}
                    placeholder="At least 8 characters"
                    aria-invalid={Boolean(fieldErrors.password)}
                    className="input-field pr-11"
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
                {fieldErrors.password ? (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.password}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400">
                    Share it securely; ask them to change it from Profile after first sign-in.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="register-role" className="label-text">
                    Role
                  </label>
                  <select
                    id="register-role"
                    value={form.role}
                    onChange={(e) => setField('role', e.target.value)}
                    className="input-field"
                  >
                    <option value="farmer">Farmer — monitor & operate</option>
                    <option value="admin">Administrator — full access</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="register-language" className="label-text">
                    Preferred language
                  </label>
                  <select
                    id="register-language"
                    value={form.preferredLanguage}
                    onChange={(e) => setField('preferredLanguage', e.target.value)}
                    className="input-field"
                  >
                    <option value="en">English</option>
                    <option value="ta">தமிழ் (Tamil)</option>
                  </select>
                </div>
              </div>

              <Button type="submit" loading={creating} className="w-full">
                <UserPlus className="w-4 h-4" />
                {creating ? 'Creating account…' : 'Create Account'}
              </Button>
            </form>

            {lastCreated && (
              <div className="mt-4 rounded-2xl border border-brand-200 dark:border-emerald-800 bg-brand-50 dark:bg-emerald-950/50 p-3.5 text-xs text-brand-900 dark:text-brand-200 leading-relaxed">
                <span className="font-bold">{lastCreated.name}</span> was added as{' '}
                {ROLE_BADGE[lastCreated.role]?.label || lastCreated.role}. Share the email and temporary
                password with them privately.
              </div>
            )}
          </Card>
        </motion.div>

        {/* Account list */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="xl:col-span-3">
          <Card className="p-5 sm:p-6 h-full">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h2 className="font-bold text-base text-stone-900 dark:text-stone-100">Team accounts</h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Disable an account to block sign-in immediately.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-44">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or email"
                    aria-label="Search accounts"
                    className="input-field pl-9 py-2 text-xs"
                  />
                </div>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  aria-label="Filter by role"
                  className="input-field py-2 text-xs w-auto"
                >
                  <option value="all">All roles</option>
                  <option value="admin">Admins</option>
                  <option value="farmer">Farmers</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : loadError ? (
              <EmptyState
                icon={UserX}
                title="Could not load accounts"
                description={loadError}
                action={
                  <Button variant="secondary" onClick={loadUsers}>
                    Try again
                  </Button>
                }
              />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={Users}
                title={users.length === 0 ? 'No accounts yet' : 'No matching accounts'}
                description={
                  users.length === 0
                    ? 'Create the first team account using the form.'
                    : 'Try a different name, email, or role filter.'
                }
              />
            ) : (
              <ul className="divide-y divide-earth-100 dark:divide-emerald-950/70">
                {filtered.map((account) => {
                  const isSelf = account.id === currentUser?.id;
                  const roleMeta = ROLE_BADGE[account.role] || { color: 'stone', label: account.role };
                  return (
                    <li key={account.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                            account.isActive
                              ? 'bg-brand-100 dark:bg-emerald-900 text-brand-800 dark:text-brand-200'
                              : 'bg-stone-200 dark:bg-stone-800 text-stone-500 dark:text-stone-400'
                          }`}
                        >
                          {(account.name || 'F').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                            {account.name}
                            {isSelf && (
                              <span className="ml-2 text-[11px] font-semibold text-brand-700 dark:text-brand-400">
                                (you)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                            {account.email}
                            {account.phone ? ` · ${account.phone}` : ''}
                          </p>
                          <p className="text-[11px] text-stone-400 dark:text-stone-500 mt-0.5">
                            {account.lastLoginAt
                              ? `Last sign-in ${formatRelativeTime(account.lastLoginAt)}`
                              : 'Never signed in'}
                            {' · '}
                            Joined {formatRelativeTime(account.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:justify-end shrink-0 pl-13 sm:pl-0">
                        <Badge color={roleMeta.color}>{roleMeta.label}</Badge>
                        <Badge color={account.isActive ? 'green' : 'red'} dot>
                          {account.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                        <Button
                          variant={account.isActive ? 'ghost' : 'outline'}
                          size="sm"
                          disabled={isSelf || actionId === account.id}
                          loading={actionId === account.id}
                          onClick={() => setConfirmTarget(account)}
                          aria-label={
                            account.isActive
                              ? `Disable account for ${account.name}`
                              : `Re-activate account for ${account.name}`
                          }
                          title={isSelf ? 'You cannot disable your own account' : undefined}
                        >
                          {account.isActive ? (
                            <>
                              <UserX className="w-3.5 h-3.5" /> Disable
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5" /> Activate
                            </>
                          )}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <p className="mt-4 pt-4 border-t border-earth-100 dark:border-emerald-950 text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
              For security, only administrators can create or disable accounts. Prefer one
              account per person so activity is easy to trace.
            </p>
          </Card>
        </motion.div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => {
          if (!confirmBusy) setConfirmTarget(null);
        }}
        onConfirm={() => confirmTarget && toggleActive(confirmTarget)}
        loading={confirmBusy}
        danger={Boolean(confirmTarget?.isActive)}
        title={confirmTarget?.isActive ? 'Disable this account?' : 'Re-activate this account?'}
        message={
          confirmTarget?.isActive
            ? `${confirmTarget?.name} will be signed out and blocked from signing in until re-activated.`
            : `${confirmTarget?.name} will be able to sign in again with their existing password.`
        }
        confirmLabel={confirmTarget?.isActive ? 'Disable Account' : 'Re-activate'}
      />
    </div>
  );
}
