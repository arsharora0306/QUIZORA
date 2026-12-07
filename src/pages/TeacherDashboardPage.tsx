import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Archive,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  FilePlus2,
  Link2,
  Loader2,
  LogOut,
  Pencil,
  QrCode,
  Radio,
  Send,
  User,
} from 'lucide-react'
import { QrCodeCard } from '../components/QrCodeCard'
import { useAuth } from '../hooks/useAuth'
import { useTeacherWorkspace } from '../hooks/useTeacherWorkspace'
import { buildExamJoinUrl, copyTextToClipboard } from '../lib/examLink'
import type { ExamRow, ExamStatus } from '../types/database'

const STATUS_BADGE_CLASSES: Record<ExamStatus, string> = {
  draft: 'border-slate-blue bg-midnight-navy text-steel-blue',
  published: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
  completed: 'border-sky-400/50 bg-sky-400/15 text-sky-200',
  archived: 'border-coral/40 bg-coral/10 text-coral',
}

export function TeacherDashboardPage() {
  const { signOut } = useAuth()
  const {
    user,
    profile,
    exams,
    summary,
    isLoading,
    examsError,
    questionsError,
    updateProfileName,
    isSavingProfile,
    duplicateExam,
    isDuplicatingExam,
    updateExamStatus,
    isUpdatingExamStatus,
  } = useTeacherWorkspace()

  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null)

  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null)
  const [busyExamId, setBusyExamId] = useState<string | null>(null)
  const [copiedExamId, setCopiedExamId] = useState<string | null>(null)
  const [qrOpenExamId, setQrOpenExamId] = useState<string | null>(null)

  useEffect(() => {
    if (profile?.full_name !== undefined) {
      setFullName(profile.full_name)
    }
  }, [profile?.full_name])

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setProfileError(null)
    setProfileSuccess(null)

    const trimmed = fullName.trim()
    if (trimmed.length < 2) {
      setProfileError('Full name must be at least 2 characters.')
      return
    }

    try {
      await updateProfileName(trimmed)
      setProfileSuccess('Profile name updated.')
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to update profile.',
      )
    }
  }

  const handleDuplicate = async (exam: ExamRow) => {
    setActionError(null)
    setActionSuccess(null)
    setBusyExamId(exam.id)
    try {
      const copy = await duplicateExam(exam)
      setActionSuccess(
        `Duplicated "${exam.title}" as "${copy.title}" (join code: ${copy.join_code}).`,
      )
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to duplicate exam.',
      )
    } finally {
      setBusyExamId(null)
    }
  }

  const handleCopyShareLink = async (exam: ExamRow) => {
    const shareUrl = buildExamJoinUrl(exam.join_code)
    const copied = await copyTextToClipboard(shareUrl)
    if (copied) {
      setCopiedExamId(exam.id)
      window.setTimeout(() => {
        setCopiedExamId((prev) => (prev === exam.id ? null : prev))
      }, 2000)
    } else {
      setActionError('Unable to copy link to clipboard.')
    }
  }

  const handleStatusChange = async (exam: ExamRow, status: ExamStatus) => {
    setActionError(null)
    setActionSuccess(null)
    setBusyExamId(exam.id)
    try {
      await updateExamStatus({ examId: exam.id, status })
      setConfirmArchiveId(null)
      setActionSuccess(`Updated "${exam.title}" status to ${status}.`)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update exam status.',
      )
    } finally {
      setBusyExamId(null)
    }
  }

  const summaryCards = [
    {
      label: 'Total Exams',
      value: summary.totalExams,
      icon: ClipboardList,
    },
    {
      label: 'Published Exams',
      value: summary.publishedExams,
      icon: Radio,
    },
    {
      label: 'Question Bank Count',
      value: summary.questionBankCount,
      icon: BookOpen,
    },
  ]

  const fetchError = examsError || questionsError
  const isMutatingExam = isDuplicatingExam || isUpdatingExamStatus

  return (
    <div className="min-h-screen overflow-x-hidden bg-midnight-navy text-warm-white">
      <header className="border-b border-slate-blue/70 bg-midnight-navy/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link
              to="/"
              className="flex items-center gap-2.5 text-warm-white no-underline"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-coral text-xs font-bold tracking-wider text-warm-white">
                Q
              </span>
              <span className="text-base font-bold tracking-widest">QUIZORA</span>
            </Link>
            <span className="hidden rounded-md border border-slate-blue bg-deep-blue px-2.5 py-1 text-xs font-medium text-steel-blue sm:inline-block">
              Teacher Workspace
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/teacher/questions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-deep-blue px-3.5 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral"
            >
              <BookOpen className="h-3.5 w-3.5 text-coral" />
              <span>Question Bank</span>
            </Link>
            <Link
              to="/teacher/exams/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-coral px-3.5 py-2 text-xs font-semibold text-warm-white transition-opacity hover:opacity-90"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>New Exam</span>
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-deep-blue px-3 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-warm-white">
            Teacher Dashboard
          </h1>
          <p className="mt-1 text-sm text-steel-blue">
            Manage your profile, inspect your exam and question bank totals, and configure assessments.
          </p>
        </div>

        {fetchError && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-coral/60 bg-coral/15 px-4 py-3 text-sm text-warm-white"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
            <span>{fetchError}</span>
          </div>
        )}

        <section
          aria-label="Workspace summary"
          className="grid gap-4 sm:grid-cols-3"
        >
          {summaryCards.map((card) => {
            const Icon = card.icon
            return (
              <div
                key={card.label}
                className="rounded-xl border border-slate-blue bg-deep-blue p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-steel-blue">
                    {card.label}
                  </span>
                  <Icon className="h-4 w-4 text-coral" />
                </div>
                <div className="mt-3 text-3xl font-bold text-warm-white">
                  {isLoading ? (
                    <Loader2 className="h-6 w-6 animate-spin text-steel-blue" />
                  ) : (
                    card.value
                  )}
                </div>
              </div>
            )
          })}
        </section>

        <div className="grid gap-6 lg:grid-cols-3">
          <section
            aria-label="Teacher profile"
            className="rounded-xl border border-slate-blue bg-deep-blue p-6 self-start"
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-blue/70 text-coral">
                <User className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-warm-white">
                  Teacher Profile
                </h2>
                <p className="text-xs text-steel-blue">
                  {user?.email ?? 'Authenticated teacher'}
                </p>
              </div>
            </div>

            <form onSubmit={handleProfileSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="teacher-full-name"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
                >
                  Full Name
                </label>
                <input
                  id="teacher-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
                />
              </div>

              {profileError && (
                <div
                  role="alert"
                  className="rounded-lg border border-coral/60 bg-coral/15 px-3 py-2 text-xs text-warm-white"
                >
                  {profileError}
                </div>
              )}

              {profileSuccess && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{profileSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSavingProfile}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-coral px-4 py-2.5 text-sm font-semibold text-warm-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSavingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isSavingProfile ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </form>
          </section>

          <section
            aria-label="Your exams"
            className="rounded-xl border border-slate-blue bg-deep-blue p-6 lg:col-span-2"
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-warm-white">
                  Your Exams
                </h2>
                <p className="text-xs text-steel-blue">
                  Assessments owned by your teacher account.
                </p>
              </div>
              <Link
                to="/teacher/exams/new"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral"
              >
                <FilePlus2 className="h-3.5 w-3.5 text-coral" />
                <span>Create Exam</span>
              </Link>
            </div>

            {actionError && (
              <div
                role="alert"
                className="mb-4 flex items-center gap-2 rounded-lg border border-coral/60 bg-coral/15 px-3.5 py-2.5 text-xs text-warm-white"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
                <span>{actionError}</span>
              </div>
            )}

            {actionSuccess && (
              <div
                role="status"
                className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{actionSuccess}</span>
              </div>
            )}

            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-sm text-steel-blue">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-coral" />
                <span>Loading your exams...</span>
              </div>
            ) : exams.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-blue bg-midnight-navy/60 px-6 py-12 text-center">
                <ClipboardList className="mx-auto h-10 w-10 text-steel-blue" />
                <h3 className="mt-4 text-base font-semibold text-warm-white">
                  No exams yet
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-steel-blue">
                  Create your first exam to set the timer, exam code, and questions.
                </p>
                <Link
                  to="/teacher/exams/new"
                  className="mt-6 inline-flex items-center gap-2 rounded-lg bg-coral px-5 py-2.5 text-sm font-semibold text-warm-white transition-opacity hover:opacity-90"
                >
                  <FilePlus2 className="h-4 w-4" />
                  <span>Create Your First Exam</span>
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-slate-blue/60">
                {exams.map((exam) => {
                  const isBusy = isMutatingExam && busyExamId === exam.id
                  const confirmingArchive = confirmArchiveId === exam.id

                  return (
                    <li
                      key={exam.id}
                      className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <p className="text-sm font-semibold text-warm-white">
                              {exam.title}
                            </p>
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${STATUS_BADGE_CLASSES[exam.status]}`}
                            >
                              {exam.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-steel-blue">
                            Exam code:{' '}
                            <span className="font-mono text-warm-white">
                              {exam.join_code}
                            </span>{' '}
                            &middot; {exam.duration_minutes} min &middot; Max attempts:{' '}
                            {exam.max_attempts}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/teacher/exams/${exam.id}/edit`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-2.5 py-1.5 text-xs font-medium text-warm-white transition-colors hover:border-steel-blue"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </Link>

                          <Link
                            to={`/teacher/exams/${exam.id}/preview`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-2.5 py-1.5 text-xs font-medium text-warm-white transition-colors hover:border-coral"
                          >
                            <Eye className="h-3.5 w-3.5 text-coral" />
                            <span>Preview</span>
                          </Link>

                          <Link
                            to={`/teacher/exams/${exam.id}/results`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-2.5 py-1.5 text-xs font-medium text-warm-white transition-colors hover:border-steel-blue"
                          >
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>Results</span>
                          </Link>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDuplicate(exam)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-2.5 py-1.5 text-xs font-medium text-warm-white transition-colors hover:border-steel-blue disabled:opacity-50"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>Duplicate</span>
                          </button>

                          {exam.status !== 'published' &&
                            exam.status !== 'archived' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleStatusChange(exam, 'published')
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
                              >
                                <Send className="h-3.5 w-3.5" />
                                <span>Publish</span>
                              </button>
                            )}

                          {exam.status === 'published' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleStatusChange(exam, 'completed')
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-400/10 px-2.5 py-1.5 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-400/20 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Mark Completed</span>
                            </button>
                          )}

                          {exam.status !== 'archived' && !confirmingArchive && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmArchiveId(exam.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-coral/40 bg-coral/10 px-2.5 py-1.5 text-xs font-medium text-coral transition-colors hover:bg-coral/20 disabled:opacity-50"
                            >
                              <Archive className="h-3.5 w-3.5" />
                              <span>Archive</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {exam.status === 'published' && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
                            <div className="flex min-w-0 items-center gap-2 text-emerald-200">
                              <Link2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                              <span className="truncate font-mono">
                                {buildExamJoinUrl(exam.join_code)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setQrOpenExamId((prev) =>
                                    prev === exam.id ? null : exam.id,
                                  )
                                }
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/40 bg-midnight-navy px-2.5 py-1 text-xs font-semibold text-warm-white transition-colors hover:border-emerald-400"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                                <span>
                                  {qrOpenExamId === exam.id ? 'Hide QR' : 'QR Code'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyShareLink(exam)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/40 bg-midnight-navy px-2.5 py-1 text-xs font-semibold text-warm-white transition-colors hover:border-emerald-400"
                              >
                                {copiedExamId === exam.id ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    <span>Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Copy Link</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                          {qrOpenExamId === exam.id && (
                            <div className="pt-1">
                              <QrCodeCard
                                value={buildExamJoinUrl(exam.join_code)}
                                label={`Join: ${exam.join_code}`}
                                filename={`quizora-${exam.join_code}-qr.svg`}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {confirmingArchive && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-coral/40 bg-coral/10 px-3.5 py-2.5 text-xs">
                          <span className="text-warm-white">
                            Archive <strong>{exam.title}</strong>? Archived exams are hidden from active delivery.
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmArchiveId(null)}
                              className="rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1 font-medium text-warm-white"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleStatusChange(exam, 'archived')
                              }
                              className="inline-flex items-center gap-1.5 rounded-md bg-coral px-2.5 py-1 font-semibold text-warm-white disabled:opacity-60"
                            >
                              {isBusy && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              <span>Confirm Archive</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
