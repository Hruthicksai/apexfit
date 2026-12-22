import { useState, useEffect } from 'react'
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { getToken } from '@/utils/session'
import AppShell        from '@/components/layout/AppShell'
import ProtectedRoute  from '@/components/layout/ProtectedRoute'
import DashboardPage   from '@/pages/DashboardPage'
import WorkoutsPage    from '@/pages/WorkoutsPage'
import ProgressPage    from '@/pages/ProgressPage'
import NutritionPage   from '@/pages/NutritionPage'
import CoachPage       from '@/pages/CoachPage'
import SettingsPage    from '@/pages/SettingsPage'
import ProfilePage     from '@/pages/ProfilePage'
import PricingPage     from '@/pages/PricingPage'
import PaymentPage     from '@/pages/PaymentPage'
import LoginPage       from '@/pages/LoginPage'
import RegisterPage    from '@/pages/RegisterPage'

function AppRoutes() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Routes>
          <Route path="/"          element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/workouts"  element={<WorkoutsPage />} />
          <Route path="/progress"  element={<ProgressPage />} />
          <Route path="/nutrition" element={<NutritionPage />} />
          <Route path="/coach"     element={<CoachPage />} />
          <Route path="/settings"  element={<SettingsPage />} />
          <Route path="/profile"   element={<ProfilePage />} />
          <Route path="/pricing"   element={<PricingPage />} />
          <Route path="/payment"   element={<PaymentPage />} />
          <Route path="*"          element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AppShell>
    </ProtectedRoute>
  )
}

export default function App() {
  // Use state so React re-renders when token changes (fixes login redirect)
  const [hasToken, setHasToken] = useState(() => Boolean(getToken()))

  useEffect(() => {
    // Poll for token changes (e.g. after login/logout)
    const interval = setInterval(() => {
      const current = Boolean(getToken())
      setHasToken(prev => prev !== current ? current : prev)
    }, 200)
    return () => clearInterval(interval)
  }, [])

  return (
    <Routes>
      <Route path="/login"    element={hasToken ? <Navigate to="/dashboard" replace /> : <LoginPage   onLogin={() => setHasToken(true)} />} />
      <Route path="/register" element={hasToken ? <Navigate to="/dashboard" replace /> : <RegisterPage onLogin={() => setHasToken(true)} />} />
      <Route path="/*"        element={hasToken ? <AppRoutes /> : <Navigate to="/login" replace />} />
    </Routes>
  )
}
