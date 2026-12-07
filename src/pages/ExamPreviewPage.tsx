import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  Save,
  SlidersHorizontal,
} from 'lucide-react'
import {
  evaluatePoolEligibility,
  parseExamPoolConfig,
  serializeExamPoolConfig,
  type ExamPoolConfig,
} from '../lib/examPool'
import {
  useTeacherExam,
  useTeacherWorkspace,
} from '../hooks/useTeacherWorkspace'
import type {
  Json,
  QuestionDifficulty,
  QuestionRow,
  QuestionType,
} from '../types/database'

const TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'MCQ',
  multiple_select: 'Multiple Select',
  numerical: 'Numerical',
  true_false: 'True / False',
  assertion_reason: 'Assertion & Reason',
  case_study: 'Case Study',
  one_word: 'One Word',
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

function QuestionStudentPreview({
  question,
  showTeacherReview,
}: {
  question: QuestionRow
  showTeacherReview: boolean
}) {
  const payload = asRecord(question.payload_json)
  const answerKey = asRecord(question.answer_key_json)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1 text-xs font-medium text-warm-white">
          {TYPE_LABELS[question.question_type]}
        </span>
        <span className="text-xs text-steel-blue">
          {question.points} pt{question.points === 1 ? '' : 's'}
          {question.negative_marks > 0
            ? ` · -${question.negative_marks} negative`
            : ''}
        </span>
      </div>

      <p className="text-base font-medium leading-relaxed text-warm-white">
        {question.prompt}
      </p>

      {(question.question_type === 'mcq' ||
        question.question_type === 'multiple_select') && (
        <ul className="space-y-2">
          {asStringArray(payload.options).map((opt, idx) => (
            <li
              key={idx}
              className="flex items-center gap-3 rounded-lg border border-slate-blue bg-midnight-navy px-4 py-3 text-sm text-warm-white"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-blue text-xs font-semibold text-steel-blue">
                {String.fromCharCode(65 + idx)}
              </span>
              <span>{opt}</span>
            </li>
          ))}
        </ul>
      )}

      {question.question_type === 'true_false' && (
        <div className="grid grid-cols-2 gap-3">
          {['True', 'False'].map((label) => (
            <div
              key={label}
              className="rounded-lg border border-slate-blue bg-midnight-navy px-4 py-3 text-center text-sm font-medium text-warm-white"
            >
              {label}
            </div>
          ))}
        </div>
      )}

      {question.question_type === 'numerical' && (
        <div className="rounded-lg border border-slate-blue bg-midnight-navy px-4 py-3 text-sm text-steel-blue">
          Numeric answer input
          {typeof payload.unit === 'string' && payload.unit
            ? ` (Unit: ${payload.unit})`
            : ''}
        </div>
      )}

      {question.question_type === 'one_word' && (
        <div className="rounded-lg border border-slate-blue bg-midnight-navy px-4 py-3 text-sm text-steel-blue">
          One-word text input (case-insensitive)
        </div>
      )}

      {question.question_type === 'assertion_reason' && (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-blue bg-midnight-navy p-3.5 text-sm text-warm-white">
            <p>
              <strong className="text-coral">Assertion (A):</strong>{' '}
              {typeof payload.assertion === 'string' ? payload.assertion : ''}
            </p>
            <p className="mt-2">
              <strong className="text-coral">Reason (R):</strong>{' '}
              {typeof payload.reason === 'string' ? payload.reason : ''}
            </p>
          </div>
          <ul className="space-y-2">
            {asStringArray(payload.options).map((opt, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-lg border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-xs text-warm-white"
              >
                <span className="font-bold text-coral">
                  {String.fromCharCode(65 + idx)}.
                </span>
                <span>{opt}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {question.question_type === 'case_study' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-blue bg-midnight-navy p-4 text-sm leading-relaxed text-warm-white">
            {typeof payload.passage === 'string' ? payload.passage : ''}
          </div>
          <div className="space-y-2.5">
            {(Array.isArray(payload.subquestions) ? payload.subquestions : []).map(
              (rawSq, idx) => {
                const sq = asRecord(rawSq)
                return (
                  <div
                    key={typeof sq.id === 'string' ? sq.id : idx}
                    className="rounded-lg border border-slate-blue bg-midnight-navy/70 p-3.5 text-xs text-warm-white"
                  >
                    <p className="font-semibold">
                      Q{idx + 1}. {typeof sq.prompt === 'string' ? sq.prompt : ''}
                    </p>
                    {Array.isArray(sq.options) && (
                      <ul className="mt-2 space-y-1 text-steel-blue">
                        {asStringArray(sq.options).map((opt, oi) => (
                          <li key={oi}>
                            {String.fromCharCode(65 + oi)}. {opt}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              },
            )}
          </div>
        </div>
      )}

      {showTeacherReview && (
        <div className="rounded-xl border border-coral/40 bg-coral/10 p-4 text-xs">
          <p className="font-semibold uppercase tracking-wider text-coral">
            Teacher Review Metadata
          </p>
          <p className="mt-1.5 text-warm-white">
            Topic: <strong>{question.topic}</strong> &middot; Difficulty:{' '}
            <strong className="capitalize">{question.difficulty}</strong>
          </p>
          <pre className="mt-2 overflow-x-auto rounded-md bg-midnight-navy p-2.5 font-mono text-[11px] text-warm-white">
            {JSON.stringify(answerKey, null, 2)}
          </pre>
        </div>
      )}
    </div>
  )
}

export function ExamPreviewPage() {
  const { examId } = useParams<{ examId: string }>()
  const examQuery = useTeacherExam(examId)
  const {
    questions,
    isLoading: questionsLoading,
    questionsError,
    updateExamPool,
    isUpdatingExamPool,
  } = useTeacherWorkspace()

  const [poolConfig, setPoolConfig] = useState<ExamPoolConfig>({
    selectedQuestionIds: [],
    targetDifficultyCounts: {},
    targetTopicCounts: {},
  })
  const [topicFilter, setTopicFilter] = useState('all')
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | QuestionDifficulty>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | QuestionType>('all')

  const [activeTab, setActiveTab] = useState<'pool' | 'preview'>('pool')
  const [previewIndex, setPreviewIndex] = useState(0)
  const [showTeacherReview, setShowTeacherReview] = useState(false)

  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (examQuery.data) {
      setPoolConfig(parseExamPoolConfig(examQuery.data.pool_config_json))
    }
  }, [examQuery.data])

  const allTopics = useMemo(
    () => [...new Set(questions.map((q) => q.topic))].sort(),
    [questions],
  )

  const filteredQuestions = useMemo(
    () =>
      questions.filter((q) => {
        if (topicFilter !== 'all' && q.topic !== topicFilter) return false
        if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) {
          return false
        }
        if (typeFilter !== 'all' && q.question_type !== typeFilter) return false
        return true
      }),
    [questions, topicFilter, difficultyFilter, typeFilter],
  )

  const eligibility = useMemo(() => {
    if (!examQuery.data) return null
    return evaluatePoolEligibility(examQuery.data, questions, poolConfig)
  }, [examQuery.data, questions, poolConfig])

  useEffect(() => {
    if (!eligibility) return
    if (previewIndex >= eligibility.eligibleQuestions.length) {
      setPreviewIndex(0)
    }
  }, [eligibility, previewIndex])

  const toggleQuestion = (questionId: string) => {
    setSaveSuccess(null)
    setPoolConfig((prev) => {
      const exists = prev.selectedQuestionIds.includes(questionId)
      return {
        ...prev,
        selectedQuestionIds: exists
          ? prev.selectedQuestionIds.filter((id) => id !== questionId)
          : [...prev.selectedQuestionIds, questionId],
      }
    })
  }

  const selectAllFiltered = () => {
    setSaveSuccess(null)
    const filteredIds = filteredQuestions.map((q) => q.id)
    setPoolConfig((prev) => ({
      ...prev,
      selectedQuestionIds: [...new Set([...prev.selectedQuestionIds, ...filteredIds])],
    }))
  }

  const clearSelection = () => {
    setSaveSuccess(null)
    setPoolConfig((prev) => ({
      ...prev,
      selectedQuestionIds: [],
    }))
  }

  const handleSavePool = async () => {
    if (!examId) return
    setSaveError(null)
    setSaveSuccess(null)
    try {
      await updateExamPool({
        examId,
        poolConfig: serializeExamPoolConfig(poolConfig),
      })
      setSaveSuccess('Exam question bank settings saved.')
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save pool configuration.',
      )
    }
  }

  const isLoading = examQuery.isLoading || questionsLoading
  const error = examQuery.error?.message || questionsError

  return (
    <div className="min-h-screen overflow-x-hidden bg-midnight-navy text-warm-white">
      <header className="border-b border-slate-blue/70 bg-midnight-navy/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/teacher"
            className="inline-flex items-center gap-2 text-sm font-medium text-steel-blue transition-colors hover:text-warm-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Teacher Dashboard</span>
          </Link>
          <span className="text-sm font-bold tracking-widest text-warm-white">
            QUIZORA
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        {isLoading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-blue bg-deep-blue py-16 text-sm text-steel-blue">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-coral" />
            <span>Loading exam &amp; question bank...</span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-coral/60 bg-coral/15 px-4 py-3 text-sm text-warm-white"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
            <span>{error}</span>
          </div>
        ) : !examQuery.data ? (
          <div className="rounded-2xl border border-slate-blue bg-deep-blue p-10 text-center">
            <p className="text-base font-semibold text-warm-white">Exam not found</p>
            <p className="mt-1 text-sm text-steel-blue">
              This exam does not exist or belongs to another teacher account.
            </p>
            <Link
              to="/teacher"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-coral px-4 py-2 text-sm font-semibold text-warm-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Return to Dashboard</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-warm-white sm:text-3xl">
                  {examQuery.data.title}
                </h1>
                <p className="mt-1 text-xs text-steel-blue">
                  Exam code:{' '}
                  <span className="font-mono text-warm-white">
                    {examQuery.data.join_code}
                  </span>{' '}
                  &middot; Duration: {examQuery.data.duration_minutes} min &middot;
                  Questions per attempt:{' '}
                  {examQuery.data.questions_per_attempt ?? 'All selected'}
                </p>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-slate-blue bg-deep-blue p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('pool')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                    activeTab === 'pool'
                      ? 'bg-coral text-warm-white'
                      : 'text-steel-blue hover:text-warm-white'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Pool &amp; Rules</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                    activeTab === 'preview'
                      ? 'bg-coral text-warm-white'
                      : 'text-steel-blue hover:text-warm-white'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>
                    Student Preview ({eligibility?.eligibleCount ?? 0})
                  </span>
                </button>
              </div>
            </div>

            {eligibility && (
              <div
                className={`rounded-xl border p-4 text-xs ${
                  eligibility.hasEnoughQuestions
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-coral/50 bg-coral/10 text-warm-white'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    {eligibility.hasEnoughQuestions ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-coral" />
                    )}
                    <span>
                      {eligibility.eligibleCount} eligible question
                      {eligibility.eligibleCount === 1 ? '' : 's'} selected
                      {eligibility.requiredCount !== null
                        ? ` (target per attempt: ${eligibility.requiredCount})`
                        : ''}
                    </span>
                  </div>
                  <span>
                    Easy: {eligibility.difficultyBreakdown.easy} &middot; Medium:{' '}
                    {eligibility.difficultyBreakdown.medium} &middot; Hard:{' '}
                    {eligibility.difficultyBreakdown.hard}
                  </span>
                </div>
                {!eligibility.hasEnoughQuestions && (
                  <p className="mt-1.5 text-coral">
                    {eligibility.requiredCount === null
                      ? 'Select at least 1 question to preview or deliver this exam.'
                      : `Not enough eligible questions selected: need ${eligibility.shortfall} more to reach ${eligibility.requiredCount} questions per attempt.`}
                  </p>
                )}
                {eligibility.targetWarnings.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-coral">
                    {eligibility.targetWarnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {saveError && (
              <div
                role="alert"
                className="rounded-lg border border-coral/60 bg-coral/15 px-4 py-3 text-xs text-warm-white"
              >
                {saveError}
              </div>
            )}

            {saveSuccess && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{saveSuccess}</span>
              </div>
            )}

            {activeTab === 'pool' ? (
              <div className="grid gap-6 lg:grid-cols-3">
                <section className="space-y-4 rounded-xl border border-slate-blue bg-deep-blue p-5 self-start">
                  <h2 className="text-base font-semibold text-warm-white">
                    Target Distribution
                  </h2>
                  <p className="text-xs text-steel-blue">
                    Optional target counts per difficulty. Counts are checked directly against your selected pool.
                  </p>

                  {(['easy', 'medium', 'hard'] as QuestionDifficulty[]).map(
                    (diff) => (
                      <div key={diff} className="flex items-center justify-between gap-3">
                        <label
                          htmlFor={`target-${diff}`}
                          className="text-xs font-medium capitalize text-warm-white"
                        >
                          {diff} questions
                        </label>
                        <input
                          id={`target-${diff}`}
                          type="number"
                          min={0}
                          step={1}
                          value={poolConfig.targetDifficultyCounts[diff] ?? ''}
                          onChange={(e) => {
                            const val = e.target.value
                            setSaveSuccess(null)
                            setPoolConfig((prev) => ({
                              ...prev,
                              targetDifficultyCounts: {
                                ...prev.targetDifficultyCounts,
                                [diff]: val === '' ? undefined : Math.max(0, Number(val)),
                              },
                            }))
                          }}
                          placeholder="0"
                          className="w-24 rounded-lg border border-slate-blue bg-midnight-navy px-3 py-1.5 text-xs text-warm-white focus:border-coral focus:outline-none"
                        />
                      </div>
                    ),
                  )}

                  <button
                    type="button"
                    disabled={isUpdatingExamPool}
                    onClick={() => void handleSavePool()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-coral px-4 py-2.5 text-sm font-semibold text-warm-white transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {isUpdatingExamPool ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>Save Pool Configuration</span>
                  </button>
                </section>

                <section className="space-y-4 rounded-xl border border-slate-blue bg-deep-blue p-5 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-base font-semibold text-warm-white">
                      Select Eligible Questions
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={selectAllFiltered}
                        className="rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1 text-xs font-medium text-warm-white hover:border-coral"
                      >
                        Select Filtered
                      </button>
                      <button
                        type="button"
                        onClick={clearSelection}
                        className="rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1 text-xs font-medium text-steel-blue hover:text-warm-white"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <select
                      value={topicFilter}
                      onChange={(e) => setTopicFilter(e.target.value)}
                      aria-label="Filter by topic"
                      className="rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-xs text-warm-white"
                    >
                      <option value="all">All Topics</option>
                      {allTopics.map((topic) => (
                        <option key={topic} value={topic}>
                          {topic}
                        </option>
                      ))}
                    </select>

                    <select
                      value={difficultyFilter}
                      onChange={(e) =>
                        setDifficultyFilter(
                          e.target.value as 'all' | QuestionDifficulty,
                        )
                      }
                      aria-label="Filter by difficulty"
                      className="rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-xs text-warm-white"
                    >
                      <option value="all">All Difficulties</option>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>

                    <select
                      value={typeFilter}
                      onChange={(e) =>
                        setTypeFilter(e.target.value as 'all' | QuestionType)
                      }
                      aria-label="Filter by type"
                      className="rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-xs text-warm-white"
                    >
                      <option value="all">All Types</option>
                      {(Object.keys(TYPE_LABELS) as QuestionType[]).map((type) => (
                        <option key={type} value={type}>
                          {TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {questions.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-blue bg-midnight-navy/60 px-6 py-10 text-center">
                      <BookOpen className="mx-auto h-8 w-8 text-steel-blue" />
                      <p className="mt-3 text-sm font-semibold text-warm-white">
                        No questions in your bank yet
                      </p>
                      <Link
                        to="/teacher/questions"
                        className="mt-4 inline-flex items-center rounded-lg bg-coral px-4 py-2 text-xs font-semibold text-warm-white"
                      >
                        Go to Question Bank
                      </Link>
                    </div>
                  ) : filteredQuestions.length === 0 ? (
                    <p className="py-8 text-center text-xs text-steel-blue">
                      No questions match the current filters.
                    </p>
                  ) : (
                    <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                      {filteredQuestions.map((q) => {
                        const checked = poolConfig.selectedQuestionIds.includes(q.id)
                        return (
                          <li key={q.id}>
                            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-blue bg-midnight-navy p-3.5 transition-colors hover:border-steel-blue">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleQuestion(q.id)}
                                className="mt-0.5 h-4 w-4 accent-coral"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-warm-white">
                                  {q.prompt}
                                </p>
                                <p className="mt-1 text-xs text-steel-blue">
                                  {TYPE_LABELS[q.question_type]} &middot;{' '}
                                  <span className="capitalize">{q.difficulty}</span>{' '}
                                  &middot; {q.topic} &middot; {q.points} pt
                                </p>
                              </div>
                            </label>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              </div>
            ) : (
              <section className="space-y-6 rounded-2xl border border-slate-blue bg-deep-blue p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-blue/70 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-3 py-1.5 font-mono text-xs text-warm-white">
                      <Clock className="h-3.5 w-3.5 text-coral" />
                      <span>
                        {String(examQuery.data.duration_minutes).padStart(2, '0')}:00
                      </span>
                    </span>
                    <span className="text-xs text-steel-blue">
                      Student Preview Mode (no submission)
                    </span>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-warm-white">
                    <input
                      type="checkbox"
                      checked={showTeacherReview}
                      onChange={(e) => setShowTeacherReview(e.target.checked)}
                      className="h-4 w-4 accent-coral"
                    />
                    <span>Teacher Review Toggle</span>
                  </label>
                </div>

                {examQuery.data.instructions && (
                  <div className="rounded-xl border border-slate-blue bg-midnight-navy/70 p-4 text-xs leading-relaxed text-steel-blue">
                    <strong className="text-warm-white">Instructions: </strong>
                    {examQuery.data.instructions}
                  </div>
                )}

                {!eligibility || eligibility.eligibleQuestions.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm font-semibold text-warm-white">
                      No eligible questions selected for preview
                    </p>
                    <p className="mt-1 text-xs text-steel-blue">
                      Switch to &ldquo;Pool &amp; Rules&rdquo; and select at least one question.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center gap-2">
                      {eligibility.eligibleQuestions.map((q, idx) => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setPreviewIndex(idx)}
                          className={`h-8 w-8 rounded-lg text-xs font-semibold transition-colors ${
                            previewIndex === idx
                              ? 'bg-coral text-warm-white'
                              : 'border border-slate-blue bg-midnight-navy text-steel-blue hover:text-warm-white'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      ))}
                    </div>

                    <div className="rounded-xl border border-slate-blue bg-midnight-navy/40 p-5">
                      <QuestionStudentPreview
                        question={eligibility.eligibleQuestions[previewIndex]}
                        showTeacherReview={showTeacherReview}
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        disabled={previewIndex === 0}
                        onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-4 py-2 text-xs font-semibold text-warm-white disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        <span>Previous</span>
                      </button>
                      <span className="text-xs text-steel-blue">
                        Question {previewIndex + 1} of{' '}
                        {eligibility.eligibleQuestions.length}
                      </span>
                      <button
                        type="button"
                        disabled={
                          previewIndex >= eligibility.eligibleQuestions.length - 1
                        }
                        onClick={() =>
                          setPreviewIndex((i) =>
                            Math.min(
                              eligibility.eligibleQuestions.length - 1,
                              i + 1,
                            ),
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-coral px-4 py-2 text-xs font-semibold text-warm-white disabled:opacity-40"
                      >
                        <span>Next</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  )
}
