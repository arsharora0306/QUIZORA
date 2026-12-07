import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  GraduationCap,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react'
import { ArchitecturalScene3D } from '../components/ArchitecturalScene3D'
import { useAuth } from '../hooks/useAuth'

const TEACHER_STEPS = [
  { step: '01', title: 'Sign in with Teacher ID', detail: 'Use your teacher account' },
  { step: '02', title: 'Add or Paste Questions', detail: '7 auto-gradable formats' },
  { step: '03', title: 'Configure Rules', detail: 'Timer, shuffle & release' },
  { step: '04', title: 'Publish Link & QR', detail: 'Share with students' },
]

const STUDENT_STEPS = [
  'Open the shared exam link, QR code, or enter the join code on a desktop/PC',
  'Enter your full name and student ID—no account registration required',
  'Complete your randomized exam with live timer and automatic saving',
  'Submit once and review scores according to teacher release settings',
]

export function HomePage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const {
    profile,
    role,
    isAuthenticated,
    isLoading: authLoading,
    signOut,
  } = useAuth()

  const appName = import.meta.env.VITE_APP_NAME || 'QUIZORA'
  const displayName = profile?.full_name || 'Teacher'

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#04070D] text-slate-100">
      <ArchitecturalScene3D
        mode="ambient"
        subtle
        className="fixed inset-0 z-0 opacity-35"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#04070D]/80 via-[#04070D]/45 to-[#04070D]/95"
      />

      <header className="sticky top-0 z-20 border-b border-sky-400/15 bg-[#04070D]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-slate-100 no-underline"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-400/50 bg-sky-500/15 font-mono text-sm font-bold text-sky-300 shadow-[0_0_16px_rgba(56,189,248,0.2)]">
              Q
            </span>
            <span className="font-mono text-sm font-bold uppercase tracking-[0.22em]">
              {appName}
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
            <Link
              to="/join"
              className="text-xs font-semibold uppercase tracking-wider text-slate-300 transition-colors hover:text-sky-300"
            >
              Join Exam
            </Link>
            <Link
              to="/hero"
              className="text-xs font-semibold uppercase tracking-wider text-slate-300 transition-colors hover:text-sky-300"
            >
              3D Showcase
            </Link>

            {authLoading ? (
              <span className="text-xs text-slate-400">Loading...</span>
            ) : isAuthenticated ? (
              <div className="flex items-center gap-3">
                {role === 'teacher' && (
                  <Link
                    to="/teacher"
                    className="quizora-tactile-btn rounded-full bg-sky-400 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-300"
                  >
                    Teacher Dashboard
                  </Link>
                )}
                <Link
                  to="/answer-vault"
                  className="rounded-full border border-sky-400/30 bg-[#08111E] px-3.5 py-1.5 text-xs font-medium text-slate-100 hover:border-sky-300"
                >
                  Answer Vault
                </Link>
                <span className="text-xs text-slate-400">{displayName}</span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1 rounded-full border border-sky-400/25 bg-[#08111E] px-3 py-1.5 text-xs text-slate-200 hover:border-sky-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <>
                <Link
                  to="/teacher"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-300 transition-colors hover:text-sky-300"
                >
                  Teacher Dashboard
                </Link>
                <Link
                  to="/answer-vault"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-300 transition-colors hover:text-sky-300"
                >
                  Answer Vault
                </Link>
                <Link
                  to="/auth"
                  className="quizora-tactile-btn inline-flex items-center gap-1.5 rounded-full bg-sky-400 px-4 py-2 text-xs font-semibold text-slate-950 shadow-[0_0_18px_rgba(56,189,248,0.3)] hover:bg-sky-300"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Teacher Sign In</span>
                </Link>
              </>
            )}
          </nav>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="inline-flex items-center justify-center rounded-lg border border-sky-400/25 bg-[#08111E] p-2 text-slate-100 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile"
            className="border-t border-sky-400/15 bg-[#08111E] px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-2 text-sm">
              <Link
                to="/join"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 font-medium text-slate-100"
              >
                Join Exam
              </Link>
              <Link
                to="/hero"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 font-medium text-slate-100"
              >
                3D Showcase
              </Link>
              <Link
                to="/answer-vault"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 font-medium text-slate-100"
              >
                Answer Vault
              </Link>
              {isAuthenticated ? (
                <>
                  {role === 'teacher' && (
                    <Link
                      to="/teacher"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-lg bg-sky-400 px-3 py-2 font-semibold text-slate-950"
                    >
                      Teacher Dashboard
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      void signOut()
                    }}
                    className="rounded-lg px-3 py-2 text-left font-medium text-sky-300"
                  >
                    Sign Out ({displayName})
                  </button>
                </>
              ) : (
                <Link
                  to="/auth"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg bg-sky-400 px-3 py-2 font-semibold text-slate-950"
                >
                  Teacher Sign In
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className="relative z-10 flex-1">
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="quizora-reveal max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-[#08111E]/90 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-300">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
              <span>Focused Online Assessments</span>
            </div>

            <h1 className="mt-6 text-4xl font-extrabold uppercase tracking-tight text-white sm:text-6xl lg:text-7xl">
              {appName} <span className="text-sky-400">Studio</span>
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-xl">
              Create smarter tests. Challenge every mind. Turn every attempt
              into clear learning.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <Link
                to={isAuthenticated && role === 'teacher' ? '/teacher' : '/auth'}
                className="quizora-tactile-btn inline-flex items-center gap-2 rounded-full bg-sky-400 px-6 py-3.5 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:bg-sky-300"
              >
                <span>
                  {isAuthenticated && role === 'teacher'
                    ? 'Open Teacher Dashboard'
                    : 'Teacher Sign In'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/join"
                className="quizora-tactile-btn inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-[#08111E]/85 px-6 py-3.5 text-sm font-semibold text-slate-100 hover:border-sky-300"
              >
                <span>Join Exam</span>
              </Link>
              <Link
                to="/hero"
                className="quizora-tactile-btn inline-flex items-center gap-2 rounded-full border border-slate-700 bg-[#04070D]/80 px-5 py-3.5 text-sm font-medium text-sky-300 hover:border-sky-400/60"
              >
                <span>Open 3D Hero</span>
              </Link>
            </div>
          </div>

          <div className="quizora-reveal mt-16 grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-sky-400/20 bg-[#08111E]/85 p-6 backdrop-blur-md sm:p-7">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-sky-400" />
                <h2 className="text-lg font-bold tracking-tight text-white">
                  Teacher Workflow (Phone &amp; PC)
                </h2>
              </div>
              <ol className="mt-5 grid gap-3 sm:grid-cols-2">
                {TEACHER_STEPS.map((item) => (
                  <li
                    key={item.step}
                    className="rounded-xl border border-sky-400/15 bg-[#04070D]/80 p-3.5"
                  >
                    <span className="font-mono text-xs font-bold text-sky-400">
                      {item.step}
                    </span>
                    <p className="mt-1 text-sm font-semibold text-slate-100">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {item.detail}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            <section className="rounded-2xl border border-sky-400/20 bg-[#08111E]/85 p-6 backdrop-blur-md sm:p-7">
              <div className="flex items-center gap-2.5">
                <GraduationCap className="h-5 w-5 text-sky-400" />
                <h2 className="text-lg font-bold tracking-tight text-white">
                  Student Workflow (Desktop / PC Only)
                </h2>
              </div>
              <ol className="mt-5 space-y-3">
                {STUDENT_STEPS.map((step, idx) => (
                  <li key={step} className="flex items-start gap-3 text-sm">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-sky-400/35 bg-sky-500/15 font-mono text-xs font-bold text-sky-300">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed text-slate-200">{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-sky-400/15 bg-[#04070D]/90 py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-400 sm:px-6 lg:px-8">
          <span>{appName} &mdash; Assessment &amp; Learning Platform</span>
          <span>Create on Phone &amp; PC &middot; Attempt on Desktop/PC</span>
        </div>
      </footer>
    </div>
  )
}
