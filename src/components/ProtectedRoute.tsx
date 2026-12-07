import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { Loader2, ShieldAlert } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import type { UserRole } from '../types/auth'

interface ProtectedRouteProps {
  children?: ReactNode
  requiredRole?: UserRole
}

export function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { isLoading, isAuthenticated, role } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-midnight-navy px-4 text-warm-white">
        <div className="flex items-center gap-3 rounded-xl border border-slate-blue bg-deep-blue px-6 py-4">
          <Loader2 className="h-5 w-5 animate-spin text-coral" />
          <span className="text-sm font-medium">Verifying session...</span>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace state={{ from: location }} />
  }

  if (requiredRole && role !== requiredRole) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-midnight-navy px-4 text-warm-white">
        <div className="max-w-md rounded-xl border border-slate-blue bg-deep-blue p-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-coral/15 text-coral">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold text-warm-white">Access Restricted</h1>
          <p className="mt-2 text-sm text-steel-blue">
            This area requires a <span className="font-semibold text-warm-white">{requiredRole}</span> account.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center rounded-lg bg-coral px-4 py-2.5 text-sm font-semibold text-warm-white transition-opacity hover:opacity-90"
          >
            Return to Home
          </Link>
        </div>
      </div>
    )
  }

  return children ? <>{children}</> : <Outlet />
}
