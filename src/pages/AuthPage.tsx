import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react'
import { ArchitecturalScene3D } from '../components/ArchitecturalScene3D'
import { useAuth } from '../hooks/useAuth'

export function AuthPage() {
  const {
    isAuthenticated,
    isConfigured,
    isLoading: authLoading,
    role,
    signIn,
    signOut,
  } = useAuth()
  const location = useLocation()
  const redirectTo =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
    '/teacher'

  const [teacherId, setTeacherId] = useState('')
  const [password, setPassword] = useState('')
  const [showResetNotice, setShowResetNotice] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)

  if (!authLoading && isAuthenticated && role === 'teacher') {
    return <Navigate to={redirectTo} replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)
    setFormSuccess(null)

    if (!isConfigured) {
      setFormError(
        'Supabase environment variables are not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.',
      )
      return
    }

    const trimmedId = teacherId.trim()
    if (trimmedId.length < 2) {
      setFormError('Please enter your Teacher ID.')
      return
    }
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.')
      return
    }

    setSubmitting(true)
    try {
      const result = await signIn(trimmedId, password)
      if (result.error) {
        setFormError(result.error)
      } else {
        setFormSuccess('Signed in successfully. Redirecting to Teacher Workspace...')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-midnight-navy text-warm-white">
      <ArchitecturalScene3D
        mode="ambient"
        subtle
        className="fixed inset-0 z-0 opacity-25"
      />
      <header className="relative z-10 border-b border-slate-blue/70 bg-midnight-navy/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-steel-blue transition-colors hover:text-warm-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to QUIZORA</span>
          </Link>
          <span className="text-sm font-bold tracking-widest text-warm-white">
            QUIZORA TEACHER PORTAL
          </span>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-blue bg-deep-blue p-6 shadow-xl sm:p-8">
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-coral/15 text-coral">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-warm-white">
              Teacher Sign In
            </h1>
            <p className="mt-1.5 text-sm text-steel-blue">
              Enter your administrator-issued Teacher ID and password.
            </p>
          </div>

          {!isConfigured && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-lg border border-coral/50 bg-coral/10 p-3.5 text-xs leading-relaxed text-warm-white"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
              <div>
                <p className="font-semibold">Supabase Not Configured</p>
                <p className="mt-0.5 text-steel-blue">
                  Set <code className="text-warm-white">VITE_SUPABASE_URL</code> and{' '}
                  <code className="text-warm-white">VITE_SUPABASE_ANON_KEY</code> in{' '}
                  <code className="text-warm-white">.env.local</code>.
                </p>
              </div>
            </div>
          )}

          {isAuthenticated ? (
            <div className="space-y-4 rounded-xl border border-slate-blue bg-midnight-navy p-5 text-center">
              <p className="text-sm text-warm-white">
                You are currently signed in{role ? ` as ${role}` : ''}.
              </p>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-coral px-4 py-2.5 text-sm font-semibold text-warm-white"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="teacher-id-input"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
                >
                  Teacher ID
                </label>
                <input
                  id="teacher-id-input"
                  type="text"
                  autoComplete="username"
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                  placeholder="Enter your Teacher ID"
                  className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="teacher-password-input"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
                >
                  Password
                </label>
                <input
                  id="teacher-password-input"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-coral/60 bg-coral/15 px-3.5 py-2.5 text-xs text-warm-white"
                >
                  {formError}
                </div>
              )}

              {formSuccess && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{formSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !isConfigured}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-coral px-4 py-2.5 text-sm font-semibold text-warm-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Sign In</span>
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setShowResetNotice((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-steel-blue hover:text-warm-white"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Forgot password?</span>
                </button>
              </div>

              {showResetNotice && (
                <div className="rounded-lg border border-slate-blue bg-midnight-navy p-3 text-xs text-steel-blue">
                  Teacher accounts and password resets are administrator-controlled. Contact our administrator on WhatsApp to reset your credentials.
                </div>
              )}
            </form>
          )}

          <div className="rounded-xl border border-slate-blue bg-midnight-navy/80 p-4 text-center text-xs">
            <p className="font-medium text-warm-white">
              Want to become a QUIZORA teacher? Contact our administrator on WhatsApp.
            </p>
            <a
              href="https://wa.me/919888988642"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp +91 9888988642</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  )
}
