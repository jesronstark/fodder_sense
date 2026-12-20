import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, PageHeader } from '../components/ui';
import { formatDateTime, formatRelativeTime } from '../utils/formatters';

const ROLE_META = {
  admin: { color: 'green', label: 'Administrator', hint: 'Can manage users, farm settings and the device.' },
  farmer: { color: 'earth', label: 'Farmer', hint: 'Can monitor sensors, growth, watering and alerts.' },
};

export default function ProfilePage() {
  const { t } = useLanguage();
  const { user, updateUserState } = useAuth();
  const { addToast } = useToast();

  const [profile, setProfile] = useState({ name: '', phone: '', preferredLanguage: 'en', avatarUrl: '' });
  const [profileErrors, setProfileErrors] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [showPw, setShowPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (!user) return;
    setProfile({
      name: user.name || '',
      phone: user.phone || '',
      preferredLanguage: user.preferredLanguage || 'en',
      avatarUrl: user.avatarUrl || '',
    });
  }, [user]);

  const setProfileField = (key, value) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
    setProfileErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const setPwField = (key, value) => {
    setPw((prev) => ({ ...prev, [key]: value }));
    setPwErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    const errors = {};
    if (profile.name.trim().length < 2) errors.name = 'Name must be at least 2 characters.';
    if (profile.phone && profile.phone.trim().length > 30) errors.phone = 'Phone number is too long.';
    if (profile.avatarUrl && !/^https?:\/\/.+/i.test(profile.avatarUrl.trim())) {
      errors.avatarUrl = 'Enter a full image URL starting with http(s)://';
    }
    setProfileErrors(errors);
    if (Object.keys(errors).length) return;

    setSavingProfile(true);
    try {
      const res = await api.patch('/auth/profile', {
        name: profile.name.trim(),
        phone: profile.phone.trim(),
        preferredLanguage: profile.preferredLanguage,
        avatarUrl: profile.avatarUrl.trim(),
      });
      updateUserState(res.data.data.user);
      addToast({ title: 'Profile updated', message: 'Your details have been saved.', severity: 'success' });
    } catch (err) {
      const details = err.response?.data?.details;
      if (Array.isArray(details)) {
        const map = {};
        details.forEach((d) => {
          map[d.field] = d.message;
        });
        setProfileErrors(map);
      }
      addToast({ title: 'Could not save profile', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!pw.currentPassword) errors.currentPassword = 'Enter your current password.';
    if (pw.newPassword.length < 8) errors.newPassword = 'New password must be at least 8 characters.';
    if (pw.newPassword && pw.newPassword === pw.currentPassword) {
      errors.newPassword = 'Choose a password different from the current one.';
    }
    if (pw.confirmPassword !== pw.newPassword) errors.confirmPassword = 'Passwords do not match.';
    setPwErrors(errors);
    if (Object.keys(errors).length) return;

    setSavingPw(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: pw.currentPassword,
        newPassword: pw.newPassword,
      });
      setPw({ currentPassword: '', newPassword: '', confirmPassword: '' });
      addToast({
        title: 'Password changed',
        message: 'Use your new password the next time you sign in.',
        severity: 'success',
      });
    } catch (err) {
      addToast({ title: 'Could not change password', message: err.friendlyMessage, severity: 'critical' });
    } finally {
      setSavingPw(false);
    }
  };

  const roleMeta = ROLE_META[user?.role] || { color: 'stone', label: user?.role || 'User', hint: '' };
  const initial = (user?.name || 'F').charAt(0).toUpperCase();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navProfile')}
        subtitle="Manage your personal details, language and sign-in password."
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Identity card */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-6 h-full">
            <div className="flex flex-col items-center text-center">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt=""
                  className="w-20 h-20 rounded-full object-cover border-2 border-brand-200 dark:border-emerald-800"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-brand-600 to-brand-800 text-white flex items-center justify-center text-3xl font-extrabold shadow-glow">
                  {initial}
                </div>
              )}
              <h2 className="mt-4 text-lg font-extrabold text-stone-900 dark:text-stone-50 break-words max-w-full">
                {user?.name}
              </h2>
              <p className="text-sm text-stone-500 dark:text-stone-400 break-all">{user?.email}</p>
              <div className="mt-3">
                <Badge color={roleMeta.color} dot>
                  {roleMeta.label}
                </Badge>
              </div>
              <p className="mt-3 text-xs text-stone-500 dark:text-stone-400 leading-relaxed max-w-xs">
                {roleMeta.hint}
              </p>
            </div>

            <dl className="mt-6 pt-5 border-t border-earth-100 dark:border-emerald-950 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="flex items-center gap-2 text-stone-500 dark:text-stone-400">
                  <Mail className="w-4 h-4" /> Email
                </dt>
                <dd className="font-semibold text-right break-all text-stone-800 dark:text-stone-200">
                  {user?.email}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="flex items-center gap-2 text-stone-500 dark:text-stone-400">
                  <Phone className="w-4 h-4" /> Phone
                </dt>
                <dd className="font-semibold text-right text-stone-800 dark:text-stone-200">
                  {user?.phone || 'Not added'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="flex items-center gap-2 text-stone-500 dark:text-stone-400">
                  <CalendarDays className="w-4 h-4" /> Joined
                </dt>
                <dd className="font-semibold text-right text-stone-800 dark:text-stone-200">
                  {formatDateTime(user?.createdAt)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="flex items-center gap-2 text-stone-500 dark:text-stone-400">
                  <ShieldCheck className="w-4 h-4" /> Last sign-in
                </dt>
                <dd className="font-semibold text-right text-stone-800 dark:text-stone-200">
                  {user?.lastLoginAt ? formatRelativeTime(user.lastLoginAt) : 'This session'}
                </dd>
              </div>
            </dl>

            <div className="mt-5 rounded-2xl bg-brand-50 dark:bg-emerald-950/40 border border-brand-100 dark:border-emerald-900 p-3.5 flex gap-2.5">
              <BadgeCheck className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0 mt-0.5" />
              <p className="text-xs text-brand-900 dark:text-brand-200 leading-relaxed">
                Your password is stored as a one-way bcrypt hash. Nobody — including
                administrators — can read it.
              </p>
            </div>
          </Card>
        </motion.div>

        {/* Forms */}
        <div className="xl:col-span-2 space-y-6">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}>
            <Card className="p-5 sm:p-6">
              <div className="flex items-center gap-3 mb-5">
                <span className="w-10 h-10 rounded-2xl bg-brand-100 dark:bg-emerald-950 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0">
                  <UserIcon className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-bold text-base text-stone-900 dark:text-stone-100">Personal details</h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Shown in activity logs and alerts.
                  </p>
                </div>
              </div>

              <form onSubmit={handleProfileSave} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profile-name" className="label-text">
                      Full name
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      autoComplete="name"
                      value={profile.name}
                      onChange={(e) => setProfileField('name', e.target.value)}
                      aria-invalid={Boolean(profileErrors.name)}
                      className="input-field"
                    />
                    {profileErrors.name && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{profileErrors.name}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="profile-phone" className="label-text">
                      Phone
                    </label>
                    <input
                      id="profile-phone"
                      type="tel"
                      autoComplete="tel"
                      value={profile.phone}
                      onChange={(e) => setProfileField('phone', e.target.value)}
                      placeholder="+91 98765 43210"
                      aria-invalid={Boolean(profileErrors.phone)}
                      className="input-field"
                    />
                    {profileErrors.phone && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{profileErrors.phone}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profile-email" className="label-text">
                      Email address
                    </label>
                    <input
                      id="profile-email"
                      type="email"
                      value={user?.email || ''}
                      disabled
                      className="input-field opacity-70 cursor-not-allowed"
                    />
                    <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                      Email is used to sign in and cannot be changed here.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="profile-language" className="label-text">
                      Preferred language
                    </label>
                    <select
                      id="profile-language"
                      value={profile.preferredLanguage}
                      onChange={(e) => setProfileField('preferredLanguage', e.target.value)}
                      className="input-field"
                    >
                      <option value="en">English</option>
                      <option value="ta">தமிழ் (Tamil)</option>
                    </select>
                    <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                      You can switch the interface language any time from the top bar.
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="profile-avatar" className="label-text">
                    Profile photo URL <span className="font-normal text-stone-400">(optional)</span>
                  </label>
                  <input
                    id="profile-avatar"
                    type="url"
                    value={profile.avatarUrl}
                    onChange={(e) => setProfileField('avatarUrl', e.target.value)}
                    placeholder="https://example.com/photo.jpg"
                    aria-invalid={Boolean(profileErrors.avatarUrl)}
                    className="input-field"
                  />
                  {profileErrors.avatarUrl && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{profileErrors.avatarUrl}</p>
                  )}
                </div>

                <div className="flex justify-end pt-1">
                  <Button type="submit" loading={savingProfile}>
                    <Save className="w-4 h-4" />
                    {savingProfile ? 'Saving…' : t('save')}
                  </Button>
                </div>
              </form>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
            <Card className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="font-bold text-base text-stone-900 dark:text-stone-100">Change password</h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      Use at least 8 characters. Avoid passwords you use elsewhere.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 px-2 py-1.5 rounded-lg hover:bg-earth-100 dark:hover:bg-emerald-950 transition"
                  aria-label={showPw ? 'Hide passwords' : 'Show passwords'}
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>

              <form onSubmit={handlePasswordSave} className="space-y-4" noValidate>
                <input
                  type="email"
                  autoComplete="username"
                  value={user?.email || ''}
                  readOnly
                  hidden
                  aria-hidden="true"
                />
                <div>
                  <label htmlFor="pw-current" className="label-text">
                    Current password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                    <input
                      id="pw-current"
                      type={showPw ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={pw.currentPassword}
                      onChange={(e) => setPwField('currentPassword', e.target.value)}
                      aria-invalid={Boolean(pwErrors.currentPassword)}
                      className="input-field pl-10"
                    />
                  </div>
                  {pwErrors.currentPassword && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{pwErrors.currentPassword}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pw-new" className="label-text">
                      New password
                    </label>
                    <input
                      id="pw-new"
                      type={showPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={pw.newPassword}
                      onChange={(e) => setPwField('newPassword', e.target.value)}
                      aria-invalid={Boolean(pwErrors.newPassword)}
                      className="input-field"
                    />
                    {pwErrors.newPassword && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{pwErrors.newPassword}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="pw-confirm" className="label-text">
                      Confirm new password
                    </label>
                    <input
                      id="pw-confirm"
                      type={showPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={pw.confirmPassword}
                      onChange={(e) => setPwField('confirmPassword', e.target.value)}
                      aria-invalid={Boolean(pwErrors.confirmPassword)}
                      className="input-field"
                    />
                    {pwErrors.confirmPassword && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{pwErrors.confirmPassword}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-stone-500 dark:text-stone-400 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                    Existing sessions stay signed in until the token expires.
                  </p>
                  <Button type="submit" variant="secondary" loading={savingPw}>
                    <KeyRound className="w-4 h-4" />
                    {savingPw ? 'Updating…' : 'Update Password'}
                  </Button>
                </div>
              </form>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
