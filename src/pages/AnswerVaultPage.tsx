import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  Play,
  Printer,
  X,
} from 'lucide-react'
import { useAnswerVault, type AnswerVaultEntry } from '../hooks/useAnswerVault'
import type { AttemptAnswerValue } from '../hooks/useExamSession'
import { getAnswerReleaseStatusText } from '../lib/answerRelease'
import type { ExamQuestionSnapshotItem } from '../lib/examAllocation'
import { scoreAttempt } from '../lib/scoringEngine'
import type { Json } from '../types/database'

type ReviewFilter = 'all' | 'incorrect' | 'unanswered' | 'bookmarked'

function extractResponses(
  raw: Json | undefined,
): Record<string, AttemptAnswerValue> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const rec = raw as Record<string, unknown>
  if (rec.responses && typeof rec.responses === 'object' && !Array.isArray(rec.responses)) {
    return rec.responses as Record<string, AttemptAnswerValue>
  }
  return {}
}

function asStringArray(value: Json | undefined): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string')
  }
  return []
}

function formatStudentAnswer(
  question: ExamQuestionSnapshotItem,
  response: AttemptAnswerValue | undefined,
): string {
  if (response === undefined || response === null) return 'Not answered'
  if (question.questionType === 'mcq' && typeof response === 'number') {
    const opts = asStringArray(question.payload.options)
    return opts[response] ?? `Option ${response + 1}`
  }
  if (question.questionType === 'multiple_select' && Array.isArray(response)) {
    const opts = asStringArray(question.payload.options)
    if (response.length === 0) return 'Not answered'
    return response.map((i) => opts[i] ?? `Option ${i + 1}`).join(', ')
  }
  if (question.questionType === 'true_false' && typeof response === 'boolean') {
    return response ? 'True' : 'False'
  }
  if (typeof response === 'string') {
    return response.trim() || 'Not answered'
  }
  if (typeof response === 'object') {
    return JSON.stringify(response)
  }
  return String(response)
}

function PracticeModal({
  entry,
  questions,
  onClose,
}: {
  entry: AnswerVaultEntry
  questions: ExamQuestionSnapshotItem[]
  onClose: () => void
}) {
  const [index, setIndex] = useState(0)
  const [practiceResponses, setPracticeResponses] = useState<
    Record<string, AttemptAnswerValue>
  >({})
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({})

  const current = questions[index]
  const currentResponse = current ? practiceResponses[current.questionId] : undefined
  const isChecked = current ? Boolean(checkedMap[current.questionId]) : false

  const practiceResult = useMemo(() => {
    if (!current || !isChecked || !entry.answersReleased || !entry.releasedKeys) {
      return null
    }
    return scoreAttempt({
      snapshot: {
        version: 1,
        generatedAt: new Date().toISOString(),
        totalPoints: current.points,
        questions: [current],
      },
      answersState: {
        currentIndex: 0,
        markedForReview: [],
        responses: { [current.questionId]: currentResponse as AttemptAnswerValue },
      },
      answerKeysByQuestionId: entry.releasedKeys,
    })
  }, [current, currentResponse, entry.answersReleased, entry.releasedKeys, isChecked])

  if (!current) return null

  const setCurrentPracticeAnswer = (val: AttemptAnswerValue) => {
    setPracticeResponses((prev) => ({
      ...prev,
      [current.questionId]: val,
    }))
    setCheckedMap((prev) => ({
      ...prev,
      [current.questionId]: false,
    }))
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Practice mode"
      className="fixed inset-0 z-40 flex items-center justify-center bg-midnight-navy/85 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-blue bg-deep-blue p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-blue/70 pb-4">
          <div>
            <span className="inline-flex rounded-full border border-coral/50 bg-coral/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-coral">
              Practice Mode Only — Official scores are never modified
            </span>
            <h2 className="mt-2 text-lg font-bold text-warm-white">
              Question {index + 1} of {questions.length}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close practice mode"
            className="rounded-lg border border-slate-blue bg-midnight-navy p-1.5 text-steel-blue hover:text-warm-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <p className="text-base font-medium text-warm-white">
            {current.prompt}
          </p>

          {(current.questionType === 'mcq' ||
            current.questionType === 'multiple_select') && (
            <div className="space-y-2">
              {asStringArray(current.payload.options).map((opt, idx) => {
                const isMcq = current.questionType === 'mcq'
                const selected = isMcq
                  ? currentResponse === idx
                  : Array.isArray(currentResponse) && currentResponse.includes(idx)

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (isMcq) {
                        setCurrentPracticeAnswer(idx)
                      } else {
                        const prevArr = Array.isArray(currentResponse)
                          ? currentResponse
                          : []
                        const nextArr = prevArr.includes(idx)
                          ? prevArr.filter((i) => i !== idx)
                          : [...prevArr, idx]
                        setCurrentPracticeAnswer(nextArr)
                      }
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-sm ${
                      selected
                        ? 'border-coral bg-coral/15 text-warm-white'
                        : 'border-slate-blue bg-midnight-navy text-warm-white'
                    }`}
                  >
                    <span className="font-bold text-coral">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    <span>{opt}</span>
                  </button>
                )
              })}
            </div>
          )}

          {current.questionType === 'true_false' && (
            <div className="grid grid-cols-2 gap-3">
              {[true, false].map((val) => (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => setCurrentPracticeAnswer(val)}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                    currentResponse === val
                      ? 'border-coral bg-coral/15 text-warm-white'
                      : 'border-slate-blue bg-midnight-navy text-steel-blue'
                  }`}
                >
                  {val ? 'True' : 'False'}
                </button>
              ))}
            </div>
          )}

          {(current.questionType === 'numerical' ||
            current.questionType === 'one_word' ||
            current.questionType === 'assertion_reason') && (
            <input
              type={current.questionType === 'numerical' ? 'number' : 'text'}
              value={typeof currentResponse === 'string' ? currentResponse : ''}
              onChange={(e) => setCurrentPracticeAnswer(e.target.value)}
              placeholder={
                current.questionType === 'assertion_reason'
                  ? 'Enter A, B, C, or D'
                  : 'Enter your practice answer...'
              }
              className="w-full rounded-xl border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
            />
          )}

          {current.questionType === 'case_study' && (
            <p className="rounded-lg border border-slate-blue bg-midnight-navy p-3 text-xs text-steel-blue">
              Reviewing case study passage:{' '}
              {typeof current.payload.passage === 'string'
                ? current.payload.passage
                : ''}
            </p>
          )}

          {isChecked && (
            <div className="rounded-xl border border-slate-blue bg-midnight-navy p-4 text-xs">
              {entry.answersReleased && practiceResult ? (
                <p className="font-semibold text-warm-white">
                  Practice Feedback:{' '}
                  <span className="capitalize text-coral">
                    {practiceResult.breakdown[0]?.status ?? 'checked'}
                  </span>{' '}
                  ({practiceResult.score} / {practiceResult.max_score} pts)
                </p>
              ) : (
                <p className="text-steel-blue">
                  Official answer key is currently withheld for this exam, so local
                  answer verification is disabled.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-blue/70 pt-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-xs font-semibold text-warm-white disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={index >= questions.length - 1}
              onClick={() =>
                setIndex((i) => Math.min(questions.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-xs font-semibold text-warm-white disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              setCheckedMap((prev) => ({
                ...prev,
                [current.questionId]: true,
              }))
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-coral px-4 py-2 text-xs font-semibold text-warm-white"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Check Practice Answer</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export function AnswerVaultPage() {
  const { entries, isLoading, error, bookmarks, toggleBookmark } = useAnswerVault()
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null)
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const [practiceOpen, setPracticeOpen] = useState(false)

  useEffect(() => {
    if (!selectedAttemptId && entries.length > 0) {
      setSelectedAttemptId(entries[0].attempt.id)
    }
  }, [entries, selectedAttemptId])

  const selectedEntry = useMemo(
    () =>
      entries.find((e) => e.attempt.id === selectedAttemptId) ??
      entries[0] ??
      null,
    [entries, selectedAttemptId],
  )

  const selectedBookmarks = useMemo(() => {
    if (!selectedEntry) return []
    return bookmarks[selectedEntry.attempt.id] ?? []
  }, [bookmarks, selectedEntry])

  const filteredQuestions = useMemo(() => {
    if (!selectedEntry?.snapshot) return []
    const responses = extractResponses(selectedEntry.attempt.answers_json)

    return selectedEntry.snapshot.questions.filter((q) => {
      const breakdown = selectedEntry.scoreResult?.breakdown.find(
        (b) => b.questionId === q.questionId,
      )
      const isBookmarked = selectedBookmarks.includes(q.questionId)
      const hasResponse = responses[q.questionId] !== undefined

      if (filter === 'bookmarked') return isBookmarked
      if (filter === 'unanswered') {
        return breakdown ? breakdown.status === 'unanswered' : !hasResponse
      }
      if (filter === 'incorrect') {
        return breakdown
          ? breakdown.status === 'wrong' || breakdown.status === 'partial'
          : false
      }
      return true
    })
  }, [filter, selectedBookmarks, selectedEntry])

  return (
    <div className="min-h-screen overflow-x-hidden bg-midnight-navy text-warm-white">
      <header className="border-b border-slate-blue/70 bg-midnight-navy/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-steel-blue transition-colors hover:text-warm-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to QUIZORA</span>
          </Link>
          <span className="text-sm font-bold tracking-widest text-warm-white">
            ANSWER VAULT
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-warm-white">
            Student Answer Vault
          </h1>
          <p className="mt-1 text-sm text-steel-blue">
            Review your submitted attempts, bookmark tricky questions, and practice without altering official scores.
          </p>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-blue bg-deep-blue py-16 text-sm text-steel-blue">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-coral" />
            <span>Loading your attempt history...</span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-coral/60 bg-coral/15 px-4 py-3 text-sm text-warm-white"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
            <span>{error}</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-blue bg-deep-blue/60 px-6 py-14 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-steel-blue" />
            <h2 className="mt-4 text-base font-semibold text-warm-white">
              No exam attempts yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-steel-blue">
              Once you join and submit an exam, your attempt history and released answers will appear here.
            </p>
            <Link
              to="/join"
              className="mt-6 inline-flex items-center rounded-lg bg-coral px-5 py-2.5 text-sm font-semibold text-warm-white"
            >
              Join an Exam
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <aside className="no-print space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-steel-blue">
                Your Attempts ({entries.length})
              </h2>
              <ul className="space-y-2.5">
                {entries.map((entry) => {
                  const isSelected =
                    selectedEntry?.attempt.id === entry.attempt.id
                  const displayScore =
                    entry.scoreResult?.score ?? entry.attempt.score
                  const displayMax =
                    entry.scoreResult?.max_score ?? entry.attempt.max_score
                  const displayPct =
                    entry.scoreResult?.percentage ?? entry.attempt.percentage

                  return (
                    <li key={entry.attempt.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAttemptId(entry.attempt.id)
                          setFilter('all')
                        }}
                        className={`w-full rounded-xl border p-4 text-left transition-colors ${
                          isSelected
                            ? 'border-coral bg-deep-blue'
                            : 'border-slate-blue bg-deep-blue/60 hover:border-steel-blue'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-warm-white">
                            {entry.exam?.title ?? 'Exam Attempt'}
                          </span>
                          <span className="rounded-full border border-slate-blue bg-midnight-navy px-2 py-0.5 text-[10px] capitalize text-steel-blue">
                            {entry.attempt.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-steel-blue">
                          Score:{' '}
                          <strong className="text-warm-white">
                            {displayScore !== null && displayMax !== null
                              ? `${displayScore} / ${displayMax}`
                              : 'Pending'}
                          </strong>
                          {displayPct !== null ? ` (${displayPct}%)` : ''}
                        </p>
                        <p className="mt-1 text-[11px] text-steel-blue">
                          {entry.answersReleased
                            ? 'Answers released'
                            : 'Answers withheld'}
                        </p>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </aside>

            {selectedEntry && (
              <section className="space-y-5 rounded-2xl border border-slate-blue bg-deep-blue p-6 lg:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-blue/70 pb-4">
                  <div>
                    <h2 className="text-xl font-bold text-warm-white">
                      {selectedEntry.exam?.title ?? 'Attempt Review'}
                    </h2>
                    <p className="mt-1 text-xs text-steel-blue">
                      {selectedEntry.exam
                        ? getAnswerReleaseStatusText(selectedEntry.exam)
                        : 'Status unavailable'}
                    </p>
                  </div>

                  <div className="no-print flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-3.5 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Print View</span>
                    </button>
                    {filteredQuestions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPracticeOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-coral px-3.5 py-2 text-xs font-semibold text-warm-white transition-opacity hover:opacity-90"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>
                          Practice Filtered ({filteredQuestions.length})
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {!selectedEntry.answersReleased && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-slate-blue bg-midnight-navy p-4 text-xs text-steel-blue">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
                    <div>
                      <p className="font-semibold text-warm-white">
                        Answer Keys Not Yet Released
                      </p>
                      <p className="mt-0.5">
                        You can review your own submitted responses and bookmark questions,
                        while official answer keys remain hidden until released by your teacher.
                      </p>
                    </div>
                  </div>
                )}

                <div className="no-print flex flex-wrap gap-2">
                  {(
                    [
                      { key: 'all', label: 'All' },
                      { key: 'incorrect', label: 'Incorrect' },
                      { key: 'unanswered', label: 'Unanswered' },
                      { key: 'bookmarked', label: 'Bookmarked' },
                    ] as Array<{ key: ReviewFilter; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilter(tab.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        filter === tab.key
                          ? 'bg-coral text-warm-white'
                          : 'border border-slate-blue bg-midnight-navy text-steel-blue hover:text-warm-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {filteredQuestions.length === 0 ? (
                  <p className="py-10 text-center text-xs text-steel-blue">
                    No questions match the &ldquo;{filter}&rdquo; filter.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {filteredQuestions.map((q, idx) => {
                      const responses = extractResponses(
                        selectedEntry.attempt.answers_json,
                      )
                      const studentVal = responses[q.questionId]
                      const breakdown = selectedEntry.scoreResult?.breakdown.find(
                        (b) => b.questionId === q.questionId,
                      )
                      const isBookmarked = selectedBookmarks.includes(q.questionId)
                      const releasedKey = selectedEntry.answersReleased
                        ? selectedEntry.releasedKeys?.[q.questionId]
                        : undefined

                      return (
                        <li
                          key={q.questionId}
                          className="rounded-xl border border-slate-blue bg-midnight-navy p-4 text-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-warm-white">
                              Q{idx + 1}. {q.prompt}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                toggleBookmark(
                                  selectedEntry.attempt.id,
                                  q.questionId,
                                )
                              }
                              aria-pressed={isBookmarked}
                              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                                isBookmarked
                                  ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                                  : 'border-slate-blue bg-deep-blue text-steel-blue hover:text-warm-white'
                              }`}
                            >
                              <Bookmark className="h-3 w-3" />
                              <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
                            </button>
                          </div>

                          <p className="mt-2 text-steel-blue">
                            Your Answer:{' '}
                            <strong className="text-warm-white">
                              {formatStudentAnswer(q, studentVal)}
                            </strong>
                          </p>

                          {selectedEntry.answersReleased && breakdown && (
                            <p className="mt-1 text-steel-blue">
                              Result:{' '}
                              <strong className="capitalize text-warm-white">
                                {breakdown.status}
                              </strong>{' '}
                              ({breakdown.earnedPoints} / {breakdown.maxPoints} pts)
                            </p>
                          )}

                          {selectedEntry.answersReleased && releasedKey && (
                            <div className="mt-2 rounded-lg border border-slate-blue/70 bg-deep-blue p-2.5">
                              <span className="text-[11px] font-semibold text-emerald-300">
                                Released Answer Key:
                              </span>
                              <pre className="mt-1 overflow-x-auto font-mono text-[11px] text-warm-white">
                                {JSON.stringify(releasedKey)}
                              </pre>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )}
          </div>
        )}
      </main>

      {practiceOpen && selectedEntry && filteredQuestions.length > 0 && (
        <PracticeModal
          entry={selectedEntry}
          questions={filteredQuestions}
          onClose={() => setPracticeOpen(false)}
        />
      )}
    </div>
  )
}
