import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Flag,
  Loader2,
  Monitor,
  Palette,
  Send,
  ShieldAlert,
} from 'lucide-react'
import {
  isQuestionAnswered,
  MAX_INTEGRITY_VIOLATIONS,
  useExamSession,
  type AttemptAnswerValue,
  type SaveStatus,
} from '../hooks/useExamSession'
import { canReleaseAnswers, getAnswerReleaseStatusText } from '../lib/answerRelease'
import { useIsDesktopAttemptAllowed } from '../lib/deviceGuard'
import type { StudentSnapshotQuestion } from '../lib/examAllocation'
import type { Json } from '../types/database'

type TestThemeId = 'daylight' | 'paper' | 'night'

interface TestThemeTokens {
  id: TestThemeId
  label: string
  pageBg: string
  headerBg: string
  cardBg: string
  subCardBg: string
  border: string
  textPrimary: string
  textSecondary: string
  accentBtn: string
  optionIdle: string
  optionSelected: string
  badgeIdle: string
  badgeSelected: string
  inputBg: string
  paletteUnanswered: string
  paletteAnswered: string
  paletteMarked: string
}

const TEST_THEMES: Record<TestThemeId, TestThemeTokens> = {
  daylight: {
    id: 'daylight',
    label: 'Crisp Daylight',
    pageBg: 'bg-slate-50 text-slate-900',
    headerBg: 'bg-white/95 border-slate-200',
    cardBg: 'bg-white border-slate-200 shadow-sm',
    subCardBg: 'bg-slate-50 border-slate-200',
    border: 'border-slate-200',
    textPrimary: 'text-slate-900',
    textSecondary: 'text-slate-600',
    accentBtn: 'bg-[#F15B65] text-white',
    optionIdle: 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-400',
    optionSelected: 'bg-rose-50 border-[#F15B65] text-slate-900',
    badgeIdle: 'border-slate-300 text-slate-600',
    badgeSelected: 'border-[#F15B65] bg-[#F15B65] text-white',
    inputBg: 'bg-white border-slate-300 text-slate-900',
    paletteUnanswered: 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900',
    paletteAnswered: 'border-emerald-500/50 bg-emerald-50 text-emerald-700',
    paletteMarked: 'border-amber-500/60 bg-amber-50 text-amber-800',
  },
  paper: {
    id: 'paper',
    label: 'Warm Paper',
    pageBg: 'bg-[#FAF6EE] text-[#1E2433]',
    headerBg: 'bg-[#FFFDF8]/95 border-[#E6DEC8]',
    cardBg: 'bg-[#FFFDF8] border-[#E6DEC8] shadow-sm',
    subCardBg: 'bg-[#F5EFE2] border-[#E6DEC8]',
    border: 'border-[#E6DEC8]',
    textPrimary: 'text-[#1E2433]',
    textSecondary: 'text-[#5E6678]',
    accentBtn: 'bg-[#F15B65] text-white',
    optionIdle: 'bg-[#FAF6EE] border-[#DFD5BE] text-[#1E2433] hover:border-[#B8AA8E]',
    optionSelected: 'bg-[#FDECEF] border-[#F15B65] text-[#1E2433]',
    badgeIdle: 'border-[#CFC3A8] text-[#5E6678]',
    badgeSelected: 'border-[#F15B65] bg-[#F15B65] text-white',
    inputBg: 'bg-[#FFFDF8] border-[#CFC3A8] text-[#1E2433]',
    paletteUnanswered: 'border-[#DFD5BE] bg-[#FAF6EE] text-[#5E6678] hover:text-[#1E2433]',
    paletteAnswered: 'border-emerald-600/40 bg-emerald-50 text-emerald-800',
    paletteMarked: 'border-amber-600/50 bg-amber-50 text-amber-900',
  },
  night: {
    id: 'night',
    label: 'Calm Night',
    pageBg: 'bg-midnight-navy text-warm-white',
    headerBg: 'bg-midnight-navy/95 border-slate-blue/70',
    cardBg: 'bg-deep-blue border-slate-blue',
    subCardBg: 'bg-midnight-navy border-slate-blue',
    border: 'border-slate-blue/70',
    textPrimary: 'text-warm-white',
    textSecondary: 'text-steel-blue',
    accentBtn: 'bg-coral text-warm-white',
    optionIdle: 'bg-midnight-navy border-slate-blue text-warm-white hover:border-steel-blue',
    optionSelected: 'bg-coral/15 border-coral text-warm-white',
    badgeIdle: 'border-slate-blue text-steel-blue',
    badgeSelected: 'border-coral bg-coral text-warm-white',
    inputBg: 'bg-midnight-navy border-slate-blue text-warm-white',
    paletteUnanswered: 'border-slate-blue bg-midnight-navy text-steel-blue hover:text-warm-white',
    paletteAnswered: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
    paletteMarked: 'border-amber-400/60 bg-amber-400/15 text-amber-200',
  },
}

const THEME_ORDER: TestThemeId[] = ['daylight', 'paper', 'night']
const THEME_STORAGE_KEY = 'quizora_test_theme'

function getInitialTestTheme(): TestThemeId {
  if (typeof window === 'undefined') return 'daylight'
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'daylight' || saved === 'paper' || saved === 'night') {
      return saved
    }
  } catch {
    // Ignore storage errors
  }
  return 'daylight'
}

function formatCountdown(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
  }
  return `${pad(mins)}:${pad(secs)}`
}

function asRecord(value: Json | undefined): Record<string, Json | undefined> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>
  }
  return {}
}

function asStringArray(value: Json | undefined): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string')
  }
  return []
}

function SaveStatusBadge({
  status,
  theme,
}: {
  status: SaveStatus
  theme: TestThemeTokens
}) {
  if (status === 'saving') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${theme.subCardBg} ${theme.textSecondary}`}
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin text-coral" />
        <span>Saving...</span>
      </span>
    )
  }
  if (status === 'saved') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-300">
        <Cloud className="h-3.5 w-3.5" />
        <span>Saved</span>
      </span>
    )
  }
  if (status === 'offline_queued') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700">
        <CloudOff className="h-3.5 w-3.5" />
        <span>Offline queued</span>
      </span>
    )
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-coral/50 bg-coral/15 px-3 py-1 text-xs font-medium text-coral">
        <AlertCircle className="h-3.5 w-3.5" />
        <span>Save failed</span>
      </span>
    )
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${theme.subCardBg} ${theme.textSecondary}`}
    >
      <Cloud className="h-3.5 w-3.5" />
      <span>Ready</span>
    </span>
  )
}

function QuestionRenderer({
  question,
  value,
  theme,
  onChange,
}: {
  question: StudentSnapshotQuestion
  value: AttemptAnswerValue | undefined
  theme: TestThemeTokens
  onChange: (next: AttemptAnswerValue) => void
}) {
  const payload = asRecord(question.payload)

  if (question.questionType === 'mcq') {
    const options = asStringArray(payload.options)
    const selected = typeof value === 'number' ? value : null

    return (
      <div className="space-y-3">
        {options.map((opt, idx) => {
          const isSelected = selected === idx
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onChange(idx)}
              className={`quizora-tactile-btn flex min-h-[58px] w-full items-center gap-4 rounded-xl border px-5 py-4 text-left text-base font-medium ${
                isSelected ? theme.optionSelected : theme.optionIdle
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${
                  isSelected ? theme.badgeSelected : theme.badgeIdle
                }`}
              >
                {String.fromCharCode(65 + idx)}
              </span>
              <span>{opt}</span>
            </button>
          )
        })}
      </div>
    )
  }

  if (question.questionType === 'multiple_select') {
    const options = asStringArray(payload.options)
    const selected = Array.isArray(value) ? value : []

    const toggle = (idx: number) => {
      const next = selected.includes(idx)
        ? selected.filter((i) => i !== idx)
        : [...selected, idx].sort((a, b) => a - b)
      onChange(next)
    }

    return (
      <div className="space-y-3">
        <p className={`text-xs font-medium ${theme.textSecondary}`}>
          Select all that apply.
        </p>
        {options.map((opt, idx) => {
          const isSelected = selected.includes(idx)
          return (
            <button
              key={idx}
              type="button"
              onClick={() => toggle(idx)}
              className={`quizora-tactile-btn flex min-h-[58px] w-full items-center gap-4 rounded-xl border px-5 py-4 text-left text-base font-medium ${
                isSelected ? theme.optionSelected : theme.optionIdle
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border text-sm font-bold ${
                  isSelected ? theme.badgeSelected : theme.badgeIdle
                }`}
              >
                {isSelected ? '✓' : ''}
              </span>
              <span>{opt}</span>
            </button>
          )
        })}
      </div>
    )
  }

  if (question.questionType === 'true_false') {
    return (
      <div className="grid grid-cols-2 gap-3.5">
        {[true, false].map((boolVal) => {
          const isSelected = value === boolVal
          return (
            <button
              key={String(boolVal)}
              type="button"
              onClick={() => onChange(boolVal)}
              className={`quizora-tactile-btn min-h-[60px] rounded-xl border px-5 py-4 text-base font-bold ${
                isSelected ? theme.optionSelected : theme.optionIdle
              }`}
            >
              {boolVal ? 'True' : 'False'}
            </button>
          )
        })}
      </div>
    )
  }

  if (question.questionType === 'numerical') {
    const unit = typeof payload.unit === 'string' ? payload.unit : ''
    return (
      <div className="space-y-2">
        <label
          className={`block text-xs font-semibold uppercase tracking-wider ${theme.textSecondary}`}
        >
          Your Numerical Answer {unit ? `(${unit})` : ''}
        </label>
        <input
          type="number"
          step="any"
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Enter numeric value..."
          className={`w-full max-w-xs rounded-xl border px-4 py-3.5 text-base font-semibold focus:border-coral focus:outline-none ${theme.inputBg}`}
        />
      </div>
    )
  }

  if (question.questionType === 'one_word') {
    return (
      <div className="space-y-2">
        <label
          className={`block text-xs font-semibold uppercase tracking-wider ${theme.textSecondary}`}
        >
          Your Answer
        </label>
        <input
          type="text"
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your one-word answer..."
          className={`w-full max-w-md rounded-xl border px-4 py-3.5 text-base font-medium focus:border-coral focus:outline-none ${theme.inputBg}`}
        />
      </div>
    )
  }

  if (question.questionType === 'assertion_reason') {
    const options = asStringArray(payload.options)
    const selected = typeof value === 'string' ? value : ''
    const keys = ['A', 'B', 'C', 'D']

    return (
      <div className="space-y-4">
        <div className={`space-y-2 rounded-xl border p-4 text-sm ${theme.subCardBg}`}>
          <p>
            <strong className="text-coral">Assertion (A):</strong>{' '}
            {typeof payload.assertion === 'string' ? payload.assertion : ''}
          </p>
          <p>
            <strong className="text-coral">Reason (R):</strong>{' '}
            {typeof payload.reason === 'string' ? payload.reason : ''}
          </p>
        </div>

        <div className="space-y-2.5">
          {options.map((label, idx) => {
            const key = keys[idx] ?? String(idx)
            const isSelected = selected === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange(key)}
                className={`quizora-tactile-btn flex min-h-[52px] w-full items-start gap-3 rounded-xl border px-4 py-3.5 text-left text-sm leading-relaxed ${
                  isSelected ? theme.optionSelected : theme.optionIdle
                }`}
              >
                <span className="font-bold text-coral">{key}.</span>
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // Case study
  const subquestions = Array.isArray(payload.subquestions)
    ? payload.subquestions
    : []
  const subResponses =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, number | boolean | string>)
      : {}

  const updateSub = (sqId: string, val: number | boolean | string) => {
    onChange({ ...subResponses, [sqId]: val })
  }

  return (
    <div className="space-y-5">
      <div className={`rounded-xl border p-4 text-base leading-relaxed ${theme.subCardBg}`}>
        {typeof payload.passage === 'string' ? payload.passage : ''}
      </div>

      <div className="space-y-4">
        {subquestions.map((rawSq, idx) => {
          const sq = asRecord(rawSq)
          const sqId = typeof sq.id === 'string' ? sq.id : `sq-${idx}`
          const sqType = typeof sq.type === 'string' ? sq.type : 'mcq'
          const sqVal = subResponses[sqId]

          return (
            <div
              key={sqId}
              className={`space-y-3 rounded-xl border p-4 ${theme.subCardBg}`}
            >
              <p className="text-base font-semibold">
                Q{idx + 1}. {typeof sq.prompt === 'string' ? sq.prompt : ''}
              </p>

              {sqType === 'mcq' && (
                <div className="space-y-2">
                  {asStringArray(sq.options).map((opt, optIdx) => (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => updateSub(sqId, optIdx)}
                      className={`flex w-full items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-sm ${
                        sqVal === optIdx ? theme.optionSelected : theme.optionIdle
                      }`}
                    >
                      <span className="font-bold text-coral">
                        {String.fromCharCode(65 + optIdx)}.
                      </span>
                      <span>{opt}</span>
                    </button>
                  ))}
                </div>
              )}

              {sqType === 'true_false' && (
                <div className="flex gap-2">
                  {[true, false].map((b) => (
                    <button
                      key={String(b)}
                      type="button"
                      onClick={() => updateSub(sqId, b)}
                      className={`rounded-lg border px-4 py-2 text-sm font-semibold ${
                        sqVal === b ? theme.optionSelected : theme.optionIdle
                      }`}
                    >
                      {b ? 'True' : 'False'}
                    </button>
                  ))}
                </div>
              )}

              {sqType === 'numerical' && (
                <input
                  type="number"
                  step="any"
                  value={typeof sqVal === 'string' ? sqVal : ''}
                  onChange={(e) => updateSub(sqId, e.target.value)}
                  placeholder="Enter numeric value..."
                  className={`w-full max-w-xs rounded-lg border px-3 py-2 text-sm focus:border-coral focus:outline-none ${theme.inputBg}`}
                />
              )}

              {sqType === 'one_word' && (
                <input
                  type="text"
                  value={typeof sqVal === 'string' ? sqVal : ''}
                  onChange={(e) => updateSub(sqId, e.target.value)}
                  placeholder="Type one-word answer..."
                  className={`w-full max-w-sm rounded-lg border px-3 py-2 text-sm focus:border-coral focus:outline-none ${theme.inputBg}`}
                />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function TakeExamPage() {
  const { joinCode } = useParams<{ joinCode: string }>()
  const location = useLocation()
  const state = location.state as { attemptId?: string } | null
  const isDesktopAllowed = useIsDesktopAttemptAllowed()

  const [themeId, setThemeId] = useState<TestThemeId>(() => getInitialTestTheme())
  const theme = TEST_THEMES[themeId]

  const cycleTheme = () => {
    const nextIdx = (THEME_ORDER.indexOf(themeId) + 1) % THEME_ORDER.length
    const nextId = THEME_ORDER[nextIdx]
    setThemeId(nextId)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextId)
    } catch {
      // Ignore storage errors
    }
  }

  const {
    exam,
    attempt,
    questions,
    answersState,
    stats,
    isLoading,
    loadError,
    saveStatus,
    saveError,
    isSubmitting,
    remainingSeconds,
    scoreResult,
    releasedAnswerKeys,
    setResponse,
    toggleMarkForReview,
    setCurrentIndex,
    recordIntegrityViolation,
    saveNow,
    submitAttempt,
  } = useExamSession(joinCode, state?.attemptId)

  const [reviewOpen, setReviewOpen] = useState(false)
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false)
  const violations = answersState.integrityViolations ?? []
  const integrityWarnings = violations.length
  const latestViolation = violations[violations.length - 1] ?? null

  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return

    let lastStrikeAt = 0
    const triggerViolation = (reason: string) => {
      const now = Date.now()
      if (now - lastStrikeAt < 1000) return
      lastStrikeAt = now
      recordIntegrityViolation(reason)
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        triggerViolation('Tab switch detected')
      }
    }

    const handleBlur = () => {
      triggerViolation('Window focus lost')
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      const mod = event.ctrlKey || event.metaKey
      if (
        event.key === 'F12' ||
        (mod && (key === 'c' || key === 'v' || key === 'u' || key === 'x')) ||
        (mod && event.shiftKey && key === 'i')
      ) {
        event.preventDefault()
        triggerViolation(`Restricted shortcut (${event.key.toUpperCase()})`)
      }
    }

    window.addEventListener('blur', handleBlur)
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('blur', handleBlur)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [attempt, recordIntegrityViolation])

  if (!isDesktopAllowed) {
    return (
      <div className={`flex min-h-screen items-center justify-center px-4 ${theme.pageBg}`}>
        <div className={`max-w-md rounded-2xl border p-8 text-center ${theme.cardBg}`}>
          <Monitor className="mx-auto h-10 w-10 text-coral" />
          <h1 className="mt-4 text-xl font-bold">Desktop / PC Only</h1>
          <p className={`mt-2 text-sm leading-relaxed ${theme.textSecondary}`}>
            Student exam attempts are only supported on desktop or laptop computers. Please open this exam link on a PC browser (minimum 1024px width).
          </p>
          <Link
            to="/join"
            className={`mt-6 inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold ${theme.accentBtn}`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Join Page</span>
          </Link>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div
        className={`flex min-h-screen items-center justify-center px-4 ${theme.pageBg}`}
      >
        <div className={`flex items-center gap-3 rounded-xl border px-6 py-4 ${theme.cardBg}`}>
          <Loader2 className="h-5 w-5 animate-spin text-coral" />
          <span className="text-sm font-medium">Loading exam session...</span>
        </div>
      </div>
    )
  }

  if (loadError || !exam || !attempt) {
    return (
      <div
        className={`flex min-h-screen items-center justify-center px-4 ${theme.pageBg}`}
      >
        <div className={`max-w-md rounded-2xl border p-8 text-center ${theme.cardBg}`}>
          <AlertCircle className="mx-auto h-10 w-10 text-coral" />
          <h1 className="mt-4 text-xl font-bold">Unable to Open Exam</h1>
          <p className={`mt-2 text-sm ${theme.textSecondary}`}>
            {loadError ?? 'Exam session could not be initialized.'}
          </p>
          <Link
            to="/join"
            className={`mt-6 inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold ${theme.accentBtn}`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Join Exam</span>
          </Link>
        </div>
      </div>
    )
  }

  if (attempt.status === 'submitted' || attempt.status === 'expired') {
    const answersReleased = canReleaseAnswers(exam, attempt.status)
    const displayScore = scoreResult?.score ?? attempt.score
    const displayMaxScore = scoreResult?.max_score ?? attempt.max_score
    const displayPercentage = scoreResult?.percentage ?? attempt.percentage
    const displayAccuracy = scoreResult?.accuracy ?? attempt.accuracy

    return (
      <div className={`min-h-screen px-4 py-10 ${theme.pageBg}`}>
        <div className="mx-auto max-w-3xl space-y-6">
          <div className={`rounded-2xl border p-8 text-center ${theme.cardBg}`}>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-bold">
              {attempt.status === 'expired'
                ? 'Exam Time Expired'
                : 'Attempt Submitted'}
            </h1>
            <p className={`mt-2 text-sm ${theme.textSecondary}`}>
              Your responses for <strong>{exam.title}</strong> have been recorded.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-4">
              <div className={`rounded-xl border p-3.5 text-xs ${theme.subCardBg}`}>
                <p className={theme.textSecondary}>Answered</p>
                <p className="mt-1 text-lg font-bold">
                  {stats.answered} / {stats.total}
                </p>
              </div>
              <div className={`rounded-xl border p-3.5 text-xs ${theme.subCardBg}`}>
                <p className={theme.textSecondary}>Score</p>
                <p className="mt-1 text-lg font-bold">
                  {displayScore !== null && displayMaxScore !== null
                    ? `${displayScore} / ${displayMaxScore}`
                    : 'Pending'}
                </p>
              </div>
              <div className={`rounded-xl border p-3.5 text-xs ${theme.subCardBg}`}>
                <p className={theme.textSecondary}>Percentage</p>
                <p className="mt-1 text-lg font-bold">
                  {displayPercentage !== null ? `${displayPercentage}%` : 'Pending'}
                </p>
              </div>
              <div className={`rounded-xl border p-3.5 text-xs ${theme.subCardBg}`}>
                <p className={theme.textSecondary}>Accuracy</p>
                <p className="mt-1 text-lg font-bold">
                  {displayAccuracy !== null ? `${displayAccuracy}%` : 'Pending'}
                </p>
              </div>
            </div>

            {attempt.submitted_at && (
              <p className={`mt-4 text-xs ${theme.textSecondary}`}>
                Submitted at:{' '}
                <strong>{new Date(attempt.submitted_at).toLocaleString()}</strong>
              </p>
            )}

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/join"
                className={`rounded-lg border px-4 py-2.5 text-sm font-semibold ${theme.subCardBg}`}
              >
                Join Another Exam
              </Link>
              <Link
                to="/"
                className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${theme.accentBtn}`}
              >
                Return Home
              </Link>
            </div>
          </div>

          {!answersReleased ? (
            <div className={`rounded-xl border p-5 text-center text-xs ${theme.cardBg}`}>
              <p className="font-semibold">Answer Keys Withheld</p>
              <p className={`mt-1 ${theme.textSecondary}`}>
                {getAnswerReleaseStatusText(exam)}
              </p>
            </div>
          ) : (
            scoreResult && (
              <section className={`space-y-4 rounded-2xl border p-6 ${theme.cardBg}`}>
                <h2 className="text-base font-semibold">Released Answer Review</h2>
                <ul className="space-y-3">
                  {questions.map((q, idx) => {
                    const itemBreakdown = scoreResult.breakdown.find(
                      (b) => b.questionId === q.questionId,
                    )
                    const key = releasedAnswerKeys?.[q.questionId]
                    return (
                      <li
                        key={q.questionId}
                        className={`rounded-xl border p-4 text-xs ${theme.subCardBg}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">
                            Q{idx + 1}. {q.prompt}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 capitalize ${theme.cardBg}`}
                          >
                            {itemBreakdown?.status ?? 'unanswered'} (
                            {itemBreakdown?.earnedPoints ?? 0} / {q.points} pts)
                          </span>
                        </div>
                        {key && (
                          <pre
                            className={`mt-2 overflow-x-auto rounded-md border p-2.5 font-mono text-[11px] ${theme.cardBg} ${theme.textSecondary}`}
                          >
                            {JSON.stringify(key)}
                          </pre>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          )}
        </div>
      </div>
    )
  }

  const currentQuestion = questions[answersState.currentIndex]
  const isMarked = currentQuestion
    ? answersState.markedForReview.includes(currentQuestion.questionId)
    : false
  const isLowTime = remainingSeconds !== null && remainingSeconds < 300

  return (
    <div className={`flex min-h-screen flex-col transition-colors duration-200 ${theme.pageBg}`}>
      <header className={`sticky top-0 z-20 border-b backdrop-blur ${theme.headerBg}`}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold sm:text-lg">
              {exam.title}
            </h1>
            <p className={`text-xs ${theme.textSecondary}`}>
              {attempt.student_name} &middot; {attempt.student_identifier}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={cycleTheme}
              aria-label="Switch test theme"
              className={`quizora-tactile-btn inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${theme.subCardBg}`}
            >
              <Palette className="h-3.5 w-3.5 text-coral" />
              <span>{theme.label}</span>
            </button>

            <SaveStatusBadge status={saveStatus} theme={theme} />

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                integrityWarnings > 0
                  ? 'border-coral bg-coral/15 text-coral'
                  : `${theme.subCardBg} ${theme.textSecondary}`
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>
                Warnings: {integrityWarnings} / {MAX_INTEGRITY_VIOLATIONS}
              </span>
            </span>

            {remainingSeconds !== null && (
              <span
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 font-mono text-base font-extrabold sm:text-lg ${
                  isLowTime
                    ? 'border-coral bg-coral/15 text-coral'
                    : theme.cardBg
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>{formatCountdown(remainingSeconds)}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                void saveNow()
                setReviewOpen(true)
              }}
              className={`quizora-tactile-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${theme.accentBtn}`}
            >
              <Send className="h-3.5 w-3.5" />
              <span>Review &amp; Submit</span>
            </button>
          </div>
        </div>
      </header>

      {saveError && (
        <div className="mx-auto mt-4 w-full max-w-6xl px-4 sm:px-6 lg:px-8">
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-coral/60 bg-coral/15 px-4 py-2.5 text-xs"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
            <span>{saveError}</span>
          </div>
        </div>
      )}

      {integrityWarnings > 0 && (
        <div className="mx-auto mt-4 w-full max-w-6xl px-4 sm:px-6 lg:px-8">
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-coral bg-coral/15 px-4 py-3 text-xs font-semibold"
          >
            <ShieldAlert className="h-4 w-4 shrink-0 text-coral" />
            <span>
              Anti-Cheat Warning ({integrityWarnings} / {MAX_INTEGRITY_VIOLATIONS}):{' '}
              {latestViolation?.type ?? 'Policy violation'}. Reaching{' '}
              {MAX_INTEGRITY_VIOLATIONS} warnings will auto-submit your exam.
            </span>
          </div>
        </div>
      )}

      <main
        onCopy={(e) => {
          e.preventDefault()
          recordIntegrityViolation('Copy blocked')
        }}
        onCut={(e) => {
          e.preventDefault()
          recordIntegrityViolation('Cut blocked')
        }}
        onPaste={(e) => {
          e.preventDefault()
          recordIntegrityViolation('Paste blocked')
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          recordIntegrityViolation('Right-click menu blocked')
        }}
        className="mx-auto grid w-full max-w-6xl flex-1 select-none gap-6 px-4 py-6 sm:px-6 lg:grid-cols-4 lg:px-8"
      >
        <section
          className={`space-y-6 rounded-2xl border p-5 sm:p-8 lg:col-span-3 ${theme.cardBg}`}
        >
          {!currentQuestion ? (
            <p className={`py-12 text-center text-sm ${theme.textSecondary}`}>
              No questions found in this attempt snapshot.
            </p>
          ) : (
            <>
              <div className={`space-y-3 border-b pb-5 ${theme.border}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-baseline gap-3">
                    <span className="text-3xl font-extrabold tracking-tight text-coral sm:text-4xl">
                      Q{answersState.currentIndex + 1}
                    </span>
                    <span
                      className={`text-xs font-semibold uppercase tracking-wider ${theme.textSecondary}`}
                    >
                      of {questions.length} &middot; {currentQuestion.points} pt
                      {currentQuestion.points === 1 ? '' : 's'}
                      {currentQuestion.negativeMarks > 0
                        ? ` · -${currentQuestion.negativeMarks}`
                        : ''}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleMarkForReview(currentQuestion.questionId)}
                    aria-pressed={isMarked}
                    className={`quizora-tactile-btn inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                      isMarked ? theme.paletteMarked : theme.subCardBg
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>{isMarked ? 'Marked for Review' : 'Mark for Review'}</span>
                  </button>
                </div>

                <div className={`h-2 w-full overflow-hidden rounded-full ${theme.subCardBg}`}>
                  <div
                    className="h-full bg-coral transition-all duration-150"
                    style={{
                      width: `${questions.length > 0 ? Math.round((stats.answered / questions.length) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>

              <p className="text-xl font-bold leading-snug sm:text-2xl">
                {currentQuestion.prompt}
              </p>

              <QuestionRenderer
                question={currentQuestion}
                value={answersState.responses[currentQuestion.questionId]}
                theme={theme}
                onChange={(nextVal) =>
                  setResponse(currentQuestion.questionId, nextVal)
                }
              />

              <div className={`flex items-center justify-between border-t pt-5 ${theme.border}`}>
                <button
                  type="button"
                  disabled={answersState.currentIndex === 0}
                  onClick={() => setCurrentIndex(answersState.currentIndex - 1)}
                  className={`quizora-tactile-btn inline-flex items-center gap-1.5 rounded-lg border px-4 py-2.5 text-xs font-semibold disabled:opacity-40 ${theme.subCardBg}`}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </button>

                {answersState.currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex(answersState.currentIndex + 1)}
                    className={`quizora-tactile-btn inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-xs font-semibold ${theme.accentBtn}`}
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void saveNow()
                      setReviewOpen(true)
                    }}
                    className={`quizora-tactile-btn inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-xs font-semibold ${theme.accentBtn}`}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Review &amp; Submit</span>
                  </button>
                )}
              </div>
            </>
          )}
        </section>

        <aside
          className={`space-y-4 self-start rounded-2xl border p-5 ${theme.cardBg}`}
        >
          <div>
            <h2 className="text-sm font-semibold">Question Palette</h2>
            <p className={`mt-0.5 text-xs ${theme.textSecondary}`}>
              {stats.answered} answered &middot; {stats.unanswered} remaining
            </p>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const answered = isQuestionAnswered(
                q,
                answersState.responses[q.questionId],
              )
              const marked = answersState.markedForReview.includes(q.questionId)
              const isCurrent = answersState.currentIndex === idx

              let classes = theme.paletteUnanswered
              if (marked) {
                classes = theme.paletteMarked
              } else if (answered) {
                classes = theme.paletteAnswered
              }
              if (isCurrent) {
                classes += ' ring-2 ring-coral'
              }

              return (
                <button
                  key={q.questionId}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-9 rounded-lg border text-xs font-semibold transition-all ${classes}`}
                >
                  {idx + 1}
                </button>
              )
            })}
          </div>

          <div className={`space-y-1.5 border-t pt-3 text-[11px] ${theme.border} ${theme.textSecondary}`}>
            <div className="flex items-center gap-2">
              <span className={`h-3 w-3 rounded border ${theme.paletteAnswered}`} />
              <span>Answered ({stats.answered})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={`h-3 w-3 rounded border ${theme.paletteMarked}`} />
              <span>Marked for review ({stats.marked})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={`h-3 w-3 rounded border ${theme.paletteUnanswered}`} />
              <span>Unanswered ({stats.unanswered})</span>
            </div>
          </div>
        </aside>
      </main>

      {reviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pre-submit review"
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div className={`w-full max-w-lg rounded-2xl border p-6 shadow-2xl ${theme.cardBg}`}>
            <h2 className="text-xl font-bold">Review Before Submitting</h2>
            <p className={`mt-1 text-xs ${theme.textSecondary}`}>
              Click any question below to jump back, or proceed to final submission.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs">
              <div className={`rounded-lg border p-3 ${theme.subCardBg}`}>
                <p className="text-lg font-bold text-emerald-500">
                  {stats.answered}
                </p>
                <p className={theme.textSecondary}>Answered</p>
              </div>
              <div className={`rounded-lg border p-3 ${theme.subCardBg}`}>
                <p className="text-lg font-bold">{stats.unanswered}</p>
                <p className={theme.textSecondary}>Unanswered</p>
              </div>
              <div className={`rounded-lg border p-3 ${theme.subCardBg}`}>
                <p className="text-lg font-bold text-amber-500">{stats.marked}</p>
                <p className={theme.textSecondary}>Marked</p>
              </div>
            </div>

            <div className={`mt-4 max-h-48 overflow-y-auto rounded-xl border p-3 ${theme.subCardBg}`}>
              <div className="flex flex-wrap gap-2">
                {questions.map((q, idx) => {
                  const answered = isQuestionAnswered(
                    q,
                    answersState.responses[q.questionId],
                  )
                  const marked = answersState.markedForReview.includes(q.questionId)
                  return (
                    <button
                      key={q.questionId}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx)
                        setReviewOpen(false)
                      }}
                      className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                        marked
                          ? theme.paletteMarked
                          : answered
                            ? theme.paletteAnswered
                            : theme.paletteUnanswered
                      }`}
                    >
                      Q{idx + 1}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className={`rounded-lg border px-4 py-2 text-xs font-semibold ${theme.subCardBg}`}
              >
                Continue Exam
              </button>
              <button
                type="button"
                onClick={() => {
                  setReviewOpen(false)
                  setConfirmSubmitOpen(true)
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${theme.accentBtn}`}
              >
                Submit Attempt
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmSubmitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm submission"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${theme.cardBg}`}>
            <h2 className="text-lg font-bold">Confirm Final Submission</h2>
            <p className={`mt-2 text-sm ${theme.textSecondary}`}>
              Once submitted, you cannot change your answers for this attempt.
              {stats.unanswered > 0
                ? ` You still have ${stats.unanswered} unanswered question(s).`
                : ''}
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmSubmitOpen(false)}
                className={`rounded-lg border px-4 py-2 text-xs font-semibold ${theme.subCardBg}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void submitAttempt('submitted')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-60 ${theme.accentBtn}`}
              >
                {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirm Submit</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
