import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ClipboardCopy, Loader2, Rocket, Shuffle } from 'lucide-react'
import type { ExamUpsertInput } from '../hooks/useTeacherWorkspace'
import type { AnswerReleaseMode, ExamRow } from '../types/database'

export interface ExamReadinessStage {
  id: string
  label: string
  ready: boolean
}

export interface ExamReadinessState {
  percent: number
  stages: ExamReadinessStage[]
}

interface ExamFormProps {
  initialValues?: ExamRow | null
  isSubmitting: boolean
  submitError: string | null
  submitSuccess: string | null
  submitLabel: string
  cancelHref?: string
  onReadinessChange?: (state: ExamReadinessState) => void
  onGenerateQuiz?: (context: {
    title: string
    description: string
    durationMinutes: number
    questionsPerAttempt: number | null
  }) => void
  onSubmit: (values: ExamUpsertInput) => Promise<void> | void
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function toIsoOrNull(localValue: string): string | null {
  const trimmed = localValue.trim()
  if (!trimmed) return null
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

const RELEASE_MODE_OPTIONS: Array<{
  id: AnswerReleaseMode
  label: string
  hint: string
}> = [
  { id: 'immediate', label: 'Immediate', hint: 'On submit' },
  { id: 'manual', label: 'Manual', hint: 'Teacher toggle' },
  { id: 'scheduled', label: 'Scheduled', hint: 'Set date/time' },
]

export function ExamForm({
  initialValues,
  isSubmitting,
  submitError,
  submitSuccess,
  submitLabel,
  cancelHref = '/teacher',
  onReadinessChange,
  onGenerateQuiz,
  onSubmit,
}: ExamFormProps) {
  const [title, setTitle] = useState(initialValues?.title ?? '')
  const [description, setDescription] = useState(initialValues?.description ?? '')
  const [instructions, setInstructions] = useState(initialValues?.instructions ?? '')
  const [durationMinutes, setDurationMinutes] = useState(
    String(initialValues?.duration_minutes ?? 30),
  )
  const [startsAt, setStartsAt] = useState(toDatetimeLocalValue(initialValues?.starts_at))
  const [endsAt, setEndsAt] = useState(toDatetimeLocalValue(initialValues?.ends_at))
  const [maxAttempts, setMaxAttempts] = useState(
    String(initialValues?.max_attempts ?? 1),
  )
  const [questionsPerAttempt, setQuestionsPerAttempt] = useState(
    initialValues?.questions_per_attempt ? String(initialValues.questions_per_attempt) : '',
  )
  const [randomizeQuestions, setRandomizeQuestions] = useState(
    initialValues?.randomize_questions ?? false,
  )
  const [randomizeOptions, setRandomizeOptions] = useState(
    initialValues?.randomize_options ?? false,
  )
  const [answerReleaseMode, setAnswerReleaseMode] = useState<AnswerReleaseMode>(
    initialValues?.answer_release_mode ?? 'immediate',
  )
  const [answerReleaseAt, setAnswerReleaseAt] = useState(
    toDatetimeLocalValue(initialValues?.answer_release_at),
  )
  const [validationError, setValidationError] = useState<string | null>(null)

  useEffect(() => {
    if (!initialValues) return
    setTitle(initialValues.title)
    setDescription(initialValues.description ?? '')
    setInstructions(initialValues.instructions ?? '')
    setDurationMinutes(String(initialValues.duration_minutes))
    setStartsAt(toDatetimeLocalValue(initialValues.starts_at))
    setEndsAt(toDatetimeLocalValue(initialValues.ends_at))
    setMaxAttempts(String(initialValues.max_attempts))
    setQuestionsPerAttempt(
      initialValues.questions_per_attempt
        ? String(initialValues.questions_per_attempt)
        : '',
    )
    setRandomizeQuestions(initialValues.randomize_questions)
    setRandomizeOptions(initialValues.randomize_options)
    setAnswerReleaseMode(initialValues.answer_release_mode)
    setAnswerReleaseAt(toDatetimeLocalValue(initialValues.answer_release_at))
  }, [initialValues])

  const readiness = useMemo<ExamReadinessState>(() => {
    const titleReady = title.trim().length >= 2
    const durationNum = Number(durationMinutes)
    const durationReady = Number.isInteger(durationNum) && durationNum >= 1
    const maxAttemptsNum = Number(maxAttempts)
    const attemptsReady = Number.isInteger(maxAttemptsNum) && maxAttemptsNum >= 1
    const qpaTrimmed = questionsPerAttempt.trim()
    const qpaNum = Number(qpaTrimmed)
    const qpaReady =
      qpaTrimmed === '' || (Number.isInteger(qpaNum) && qpaNum >= 1)
    const shuffleReady = randomizeQuestions || randomizeOptions
    const releaseReady =
      answerReleaseMode !== 'scheduled' || Boolean(toIsoOrNull(answerReleaseAt))

    const stages: ExamReadinessStage[] = [
      { id: 'title', label: 'Exam Title', ready: titleReady },
      { id: 'duration', label: 'Duration', ready: durationReady },
      { id: 'attempts', label: 'Max Attempts', ready: attemptsReady },
      { id: 'qpa', label: 'Q / Attempt', ready: qpaReady },
      { id: 'shuffle', label: 'Randomization', ready: shuffleReady },
      { id: 'release', label: 'Release Mode', ready: releaseReady },
    ]

    const completed = stages.filter((s) => s.ready).length
    return {
      percent: Math.round((completed / stages.length) * 100),
      stages,
    }
  }, [
    answerReleaseAt,
    answerReleaseMode,
    durationMinutes,
    maxAttempts,
    questionsPerAttempt,
    randomizeOptions,
    randomizeQuestions,
    title,
  ])

  useEffect(() => {
    onReadinessChange?.(readiness)
  }, [onReadinessChange, readiness])

  const validate = (): ExamUpsertInput | null => {
    const trimmedTitle = title.trim()
    if (trimmedTitle.length < 2) {
      setValidationError('Exam title must be at least 2 characters.')
      return null
    }

    const parsedDuration = Number(durationMinutes)
    if (!Number.isInteger(parsedDuration) || parsedDuration < 1) {
      setValidationError('Duration must be a positive whole number of minutes.')
      return null
    }

    const parsedMaxAttempts = Number(maxAttempts)
    if (!Number.isInteger(parsedMaxAttempts) || parsedMaxAttempts < 1) {
      setValidationError('Max attempts must be a whole number of at least 1.')
      return null
    }

    let parsedQuestionsPerAttempt: number | null = null
    if (questionsPerAttempt.trim() !== '') {
      const qpa = Number(questionsPerAttempt)
      if (!Number.isInteger(qpa) || qpa < 1) {
        setValidationError('Questions per attempt must be a whole number of at least 1.')
        return null
      }
      parsedQuestionsPerAttempt = qpa
    }

    const startsIso = toIsoOrNull(startsAt)
    const endsIso = toIsoOrNull(endsAt)
    if (startsAt.trim() && !startsIso) {
      setValidationError('Start date/time is invalid.')
      return null
    }
    if (endsAt.trim() && !endsIso) {
      setValidationError('End date/time is invalid.')
      return null
    }
    if (startsIso && endsIso && new Date(endsIso) <= new Date(startsIso)) {
      setValidationError('End date/time must be after the start date/time.')
      return null
    }

    let releaseAtIso: string | null = null
    if (answerReleaseMode === 'scheduled') {
      releaseAtIso = toIsoOrNull(answerReleaseAt)
      if (!releaseAtIso) {
        setValidationError(
          'Please select a valid answer release date/time when using scheduled release.',
        )
        return null
      }
    }

    return {
      title: trimmedTitle,
      description: description.trim() || null,
      instructions: instructions.trim() || null,
      duration_minutes: parsedDuration,
      starts_at: startsIso,
      ends_at: endsIso,
      max_attempts: parsedMaxAttempts,
      questions_per_attempt: parsedQuestionsPerAttempt,
      randomize_questions: randomizeQuestions,
      randomize_options: randomizeOptions,
      answer_release_mode: answerReleaseMode,
      answer_release_at: releaseAtIso,
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setValidationError(null)

    const payload = validate()
    if (!payload) return

    await onSubmit(payload)
  }

  const errorMessage = validationError || submitError

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-slate-blue bg-midnight-navy/60 p-5">
        <div>
          <label
            htmlFor="exam-title"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
          >
            Exam Title *
          </label>
          <input
            id="exam-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Midterm Physics Assessment"
            className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-4 py-3 text-sm font-medium text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="exam-duration"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Time (Minutes) *
            </label>
            <input
              id="exam-duration"
              type="number"
              min={1}
              step={1}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-3.5 py-2.5 font-mono text-sm font-bold text-warm-white focus:border-coral focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="exam-max-attempts"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Max Attempts *
            </label>
            <input
              id="exam-max-attempts"
              type="number"
              min={1}
              step={1}
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(e.target.value)}
              className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-3.5 py-2.5 font-mono text-sm font-bold text-warm-white focus:border-coral focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="exam-instructions"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
          >
            Instructions (Optional)
          </label>
          <textarea
            id="exam-instructions"
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Read each question carefully before submitting..."
            className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-4 py-2.5 text-sm text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
          />
        </div>
      </div>

      <details className="rounded-2xl border border-slate-blue bg-midnight-navy/50 p-4">
        <summary className="cursor-pointer select-none text-xs font-semibold uppercase tracking-wider text-steel-blue hover:text-warm-white">
          More Options (Description, Shuffle, Schedule &amp; Answer Release)
        </summary>
        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="exam-description"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Description
            </label>
            <textarea
              id="exam-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of topics covered..."
              className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-4 py-2.5 text-sm text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="exam-questions-per-attempt"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
              >
                Questions / Attempt
              </label>
              <input
                id="exam-questions-per-attempt"
                type="number"
                min={1}
                step={1}
                value={questionsPerAttempt}
                onChange={(e) => setQuestionsPerAttempt(e.target.value)}
                placeholder="All"
                className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-3.5 py-2.5 font-mono text-sm font-bold text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="exam-starts-at"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
              >
                Starts At
              </label>
              <input
                id="exam-starts-at"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="exam-ends-at"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
              >
                Ends At
              </label>
              <input
                id="exam-ends-at"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setRandomizeQuestions((prev) => !prev)}
              aria-pressed={randomizeQuestions}
              className={`quizora-tactile-btn flex items-center justify-between rounded-xl border px-4 py-3 text-left ${
                randomizeQuestions
                  ? 'border-coral bg-coral/15 text-warm-white'
                  : 'border-slate-blue bg-midnight-navy text-steel-blue hover:border-steel-blue'
              }`}
            >
              <span className="inline-flex items-center gap-2 text-sm font-semibold">
                <Shuffle className="h-4 w-4 text-coral" />
                <span>Shuffle questions</span>
              </span>
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                  randomizeQuestions
                    ? 'bg-coral text-warm-white'
                    : 'bg-deep-blue text-steel-blue'
                }`}
              >
                {randomizeQuestions ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRandomizeOptions((prev) => !prev)}
              aria-pressed={randomizeOptions}
              className={`quizora-tactile-btn flex items-center justify-between rounded-xl border px-4 py-3 text-left ${
                randomizeOptions
                  ? 'border-coral bg-coral/15 text-warm-white'
                  : 'border-slate-blue bg-midnight-navy text-steel-blue hover:border-steel-blue'
              }`}
            >
              <span className="inline-flex items-center gap-2 text-sm font-semibold">
                <Shuffle className="h-4 w-4 text-coral" />
                <span>Shuffle options</span>
              </span>
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                  randomizeOptions
                    ? 'bg-coral text-warm-white'
                    : 'bg-deep-blue text-steel-blue'
                }`}
              >
                {randomizeOptions ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-semibold uppercase tracking-wider text-steel-blue">
              Answer Release
            </span>
            <div className="grid gap-3 sm:grid-cols-3">
              {RELEASE_MODE_OPTIONS.map((opt) => {
                const active = answerReleaseMode === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnswerReleaseMode(opt.id)}
                    aria-pressed={active}
                    className={`quizora-tactile-btn rounded-xl border px-3.5 py-2.5 text-left ${
                      active
                        ? 'border-coral bg-coral/15 text-warm-white'
                        : 'border-slate-blue bg-midnight-navy text-steel-blue hover:border-steel-blue'
                    }`}
                  >
                    <p className="text-sm font-bold text-warm-white">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-steel-blue">{opt.hint}</p>
                  </button>
                )
              })}
            </div>

            {answerReleaseMode === 'scheduled' && (
              <div className="pt-1">
                <label
                  htmlFor="exam-answer-release-at"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
                >
                  Answer Release At *
                </label>
                <input
                  id="exam-answer-release-at"
                  type="datetime-local"
                  value={answerReleaseAt}
                  onChange={(e) => setAnswerReleaseAt(e.target.value)}
                  className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>
      </details>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-coral/60 bg-coral/15 px-4 py-3 text-xs text-warm-white"
        >
          {errorMessage}
        </div>
      )}

      {submitSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{submitSuccess}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-blue/70 pt-5">
        <Link
          to={cancelHref}
          className="quizora-tactile-btn rounded-xl border border-slate-blue bg-midnight-navy px-4 py-2.5 text-sm font-semibold text-warm-white transition-colors hover:border-steel-blue"
        >
          Cancel
        </Link>
        {onGenerateQuiz && (
          <button
            type="button"
            onClick={() =>
              onGenerateQuiz({
                title,
                description,
                durationMinutes: Number(durationMinutes) || 30,
                questionsPerAttempt: questionsPerAttempt.trim()
                  ? Number(questionsPerAttempt) || null
                  : null,
              })
            }
            className="quizora-tactile-btn inline-flex items-center gap-2 rounded-xl border border-coral/70 bg-deep-blue px-4 py-2.5 text-sm font-semibold text-warm-white transition-colors hover:border-coral"
          >
            <ClipboardCopy className="h-4 w-4 text-coral" />
            <span>Copy Prompt &amp; Open Gemini</span>
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="quizora-tactile-btn inline-flex items-center gap-2 rounded-xl bg-coral px-6 py-3 text-sm font-black uppercase tracking-wider text-warm-white shadow-lg shadow-coral/25 transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Rocket className="h-4 w-4" />
          )}
          <span>{submitLabel}</span>
        </button>
      </div>
    </form>
  )
}
