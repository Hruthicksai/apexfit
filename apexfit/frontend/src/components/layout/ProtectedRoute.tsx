import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { getToken, clearToken } from '@/utils/session'
import { useUser } from '@/hooks/useApexData'

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const location = useLocation()
  const token    = getToken()
  const { data: user, isLoading, error } = useUser()

  // No token at all — go to login
  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  // Only clear token and redirect on explicit 401 (invalid/expired token)
  // Do NOT redirect on network errors or other API failures — user may just
  // have a slow connection or the backend may be starting up
  const status = (error as any)?.response?.status
  if (status === 401) {
    clearToken()
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  // Still loading on first mount — show spinner
  if (isLoading && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-apex-dark text-white">
        <div className="card max-w-sm text-center">
          <div className="w-8 h-8 border-2 border-apex-lime/30 border-t-apex-lime rounded-full animate-spin mx-auto mb-4" />
          <p className="font-display font-bold text-lg">Loading your data…</p>
          <p className="text-sm text-apex-muted mt-2">Fetching your live ApexFit profile.</p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
