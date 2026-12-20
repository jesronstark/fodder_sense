import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Sprout } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import AppShell from './components/layout/AppShell';
import DashboardPage from './pages/DashboardPage';
import GrowthPage from './pages/GrowthPage';
import AutomationPage from './pages/AutomationPage';
import SensorsPage from './pages/SensorsPage';
import WaterPage from './pages/WaterPage';
import NotificationsPage from './pages/NotificationsPage';
import AboutPage from './pages/AboutPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import NotFoundPage from './pages/NotFoundPage';

function FullPageLoader({ label = 'Loading Fodder Sense…' }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-earth-50 dark:bg-[#0b120e]">
      <div className="w-14 h-14 rounded-2xl bg-brand-700 text-white flex items-center justify-center shadow-glow animate-pulse">
        <Sprout className="w-8 h-8" />
      </div>
      <p className="text-sm font-semibold text-stone-500 dark:text-stone-400">{label}</p>
    </div>
  );
}

function ProtectedRoute() {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

function AdminRoute({ children }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/" replace />;
  return children;
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader label="Checking your session…" />;
  if (isAuthenticated) {
    const to = location.state?.from?.pathname || '/';
    return <Navigate to={to} replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route path="/about" element={<AboutPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="growth" element={<GrowthPage />} />
          <Route path="automation" element={<AutomationPage />} />
          <Route path="sensors" element={<SensorsPage />} />
          <Route path="water" element={<WaterPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route
            path="register"
            element={
              <AdminRoute>
                <RegisterPage />
              </AdminRoute>
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
