import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Monitor,
  Play,
} from 'lucide-react'
import { ArchitecturalScene3D } from '../components/ArchitecturalScene3D'
import { useAuth } from '../hooks/useAuth'
import { useExamAttemptAllocation } from '../hooks/useExamAttemptAllocation'
import { useIsDesktopAttemptAllowed } from '../lib/deviceGuard'
import { normalizeJoinCode } from '../lib/examLink'
import type { ExamRow } from '../types/database'

export function JoinExamPage() {
  const { joinCode: routeJoinCode } = useParams<{ joinCode?: string }>()
  const navigate = useNavigate()
  const isDesktopAllowed = useIsDesktopAttemptAllowed()

  const { profile, isConfigured } = useAuth()
  const { lookupExamByJoinCode, startOrResumeAttempt, isAllocating } =
    useExamAttemptAllocation()

  const [codeInput, setCodeInput] = useState(
    routeJoinCode ? normalizeJoinCode(routeJoinCode) : '',
  )
  const [exam, setExam] = useState<ExamRow | null>(null)
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)

  const [studentName, setStudentName] = useState(profile?.full_name ?? '')
  const [studentIdentifier, setStudentIdentifier] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (profile?.full_name && !studentName) {
      setStudentName(profile.full_name)
    }
  }, [profile?.full_name, studentName])

  const runLookup = async (rawCode: string) => {
    const normalized = normalizeJoinCode(rawCode)
    setCodeInput(normalized)
    setLookupError(null)
    setFormError(null)
    setExam(null)

    if (!normalized) {
      setLookupError('Please enter an exam join code.')
      return
    }

    setLookupLoading(true)
    try {
      const found = await lookupExamByJoinCode(normalized)
      setExam(found)
    } catch (err) {
      setLookupError(
        err instanceof Error ? err.message : 'Unable to find exam.',
      )
    } finally {
      setLookupLoading(false)
    }
  }

  useEffect(() => {
    if (routeJoinCode) {
      void runLookup(routeJoinCode)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeJoinCode])

  const handleLookupSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await runLookup(codeInput)
  }

  const handleStartExam = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!exam || !isDesktopAllowed) return

    setFormError(null)
    const trimmedName = studentName.trim()
    const trimmedId = studentIdentifier.trim()

    if (trimmedName.length < 2) {
      setFormError('Please enter your full name (at least 2 characters).')
      return
    }
    if (!trimmedId) {
      setFormError('Please enter your student ID or roll number.')
      return
    }

    try {
      const result = await startOrResumeAttempt({
        joinCode: exam.join_code,
        studentName: trimmedName,
        studentIdentifier: trimmedId,
      })

      navigate(`/exam/${encodeURIComponent(exam.join_code)}/take`, {
        state: {
          attemptId: result.attempt.id,
          examId: result.exam.id,
          resumed: result.resumed,
        },
      })
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to start or resume exam.',
      )
    }
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-midnight-navy text-warm-white">
      <ArchitecturalScene3D
        mode="guard"
        subtle
        className="fixed inset-0 z-0 opacity-25"
      />
      <header className="relative z-10 border-b border-slate-blue/70 bg-midnight-navy/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-steel-blue transition-colors hover:text-warm-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to QUIZORA</span>
          </Link>
          <span className="text-sm font-bold tracking-widest text-warm-white">
            QUIZORA
          </span>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-warm-white">
            Enter an Exam
          </h1>
          <p className="mt-1 text-sm text-steel-blue">
            Enter your exam code to read instructions and start or resume your test on a desktop or laptop PC.
          </p>
        </div>

        {!isDesktopAllowed && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-coral/60 bg-coral/15 p-5 text-sm text-warm-white"
          >
            <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-coral" />
            <div>
              <p className="font-bold">Desktop / PC Only</p>
              <p className="mt-1 text-xs leading-relaxed text-steel-blue">
                Student exam attempts are restricted to desktop or laptop computers. Please open this exam link on a PC or widen your desktop browser window (at least 1024px) to begin.
              </p>
            </div>
          </div>
        )}

        <section className="rounded-2xl border border-slate-blue bg-deep-blue p-6">
          <form onSubmit={handleLookupSubmit} noValidate className="space-y-4">
            <label
              htmlFor="join-code-input"
              className="block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Exam Code
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-blue" />
                <input
                  id="join-code-input"
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="e.g. A7K9M2PX"
                  className="w-full rounded-lg border border-slate-blue bg-midnight-navy py-2.5 pl-10 pr-3.5 font-mono text-sm uppercase tracking-wider text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={lookupLoading}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-coral px-5 py-2.5 text-sm font-semibold text-warm-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {lookupLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Find Exam</span>
              </button>
            </div>
          </form>

          {!isConfigured && (
            <div
              role="status"
              className="mt-4 rounded-lg border border-slate-blue bg-midnight-navy px-4 py-3 text-xs text-steel-blue"
            >
              Note: Supabase cloud keys are not set in <code>.env.local</code>; local browser exams remain available.
            </div>
          )}

          {lookupError && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2.5 rounded-lg border border-coral/60 bg-coral/15 px-4 py-3 text-xs text-warm-white"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
              <span>{lookupError}</span>
            </div>
          )}
        </section>

        {exam && (
          <section className="space-y-6 rounded-2xl border border-slate-blue bg-deep-blue p-6 sm:p-8">
            <div className="border-b border-slate-blue/70 pb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Published Exam Found</span>
                </span>
                <span className="font-mono text-xs text-steel-blue">
                  Code: <strong className="text-warm-white">{exam.join_code}</strong>
                </span>
              </div>

              <h2 className="mt-3 text-2xl font-bold text-warm-white">
                {exam.title}
              </h2>
              {exam.description && (
                <p className="mt-2 text-sm leading-relaxed text-steel-blue">
                  {exam.description}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-4 text-xs text-steel-blue">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-coral" />
                  <span>Duration: {exam.duration_minutes} minutes</span>
                </span>
                <span>Max attempts: {exam.max_attempts}</span>
                {exam.starts_at && (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="h-3.5 w-3.5 text-coral" />
                    <span>Opens: {new Date(exam.starts_at).toLocaleString()}</span>
                  </span>
                )}
                {exam.ends_at && (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="h-3.5 w-3.5 text-coral" />
                    <span>Closes: {new Date(exam.ends_at).toLocaleString()}</span>
                  </span>
                )}
              </div>
            </div>

            {exam.instructions && (
              <div className="rounded-xl border border-slate-blue bg-midnight-navy/70 p-4 text-sm leading-relaxed text-warm-white">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-coral">
                  Instructions
                </p>
                <p className="text-steel-blue">{exam.instructions}</p>
              </div>
            )}

            <form onSubmit={handleStartExam} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="student-name"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
                  >
                    Student Name *
                  </label>
                  <input
                    id="student-name"
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="student-identifier"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
                  >
                    Student ID / Roll Number *
                  </label>
                  <input
                    id="student-identifier"
                    type="text"
                    value={studentIdentifier}
                    onChange={(e) => setStudentIdentifier(e.target.value)}
                    placeholder="e.g. STU-2026-042"
                    className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
                  />
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-coral/60 bg-coral/15 px-3.5 py-2.5 text-xs text-warm-white"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isAllocating || !isDesktopAllowed}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-coral px-5 py-3 text-sm font-semibold text-warm-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isAllocating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                <span>
                  {!isDesktopAllowed
                    ? 'Desktop / PC Required to Start'
                    : isAllocating
                      ? 'Preparing Attempt...'
                      : 'Start / Resume Exam'}
                </span>
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  )
}
