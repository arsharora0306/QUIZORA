import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Printer,
  Trophy,
  Users,
} from 'lucide-react'
import { ExamLeaderboard } from '../components/ExamLeaderboard'
import { useAuth } from '../hooks/useAuth'
import { useTeacherExam, useTeacherWorkspace } from '../hooks/useTeacherWorkspace'
import {
  canReleaseAnswers,
  getAnswerReleaseStatusText,
} from '../lib/answerRelease'
import { parseQuestionSnapshot } from '../lib/examAllocation'
import { copyTextToClipboard } from '../lib/examLink'
import { getLocalAttemptsForExam } from '../lib/localExamStore'
import {
  buildResultsTsv,
  downloadResultsCsv,
  downloadResultsXlsx,
} from '../lib/exportResults'
import { scoreAttempt } from '../lib/scoringEngine'
import { supabase } from '../lib/supabase'
import type { ExamAttemptRow, Json } from '../types/database'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function ExamResultsPage() {
  const { examId } = useParams<{ examId: string }>()
  const { user, profile, role } = useAuth()
  const queryClient = useQueryClient()
  const teacherId =
    user?.id ?? (role === 'teacher' ? profile?.id ?? null : null)
  const isLocalTeacherSession = Boolean(
    !user?.id && teacherId && teacherId.startsWith('local-'),
  )

  const examQuery = useTeacherExam(examId)
  const { questions } = useTeacherWorkspace()

  const [expandedAttemptId, setExpandedAttemptId] = useState<string | null>(null)
  const [releaseFeedback, setReleaseFeedback] = useState<string | null>(null)
  const [releaseError, setReleaseError] = useState<string | null>(null)
  const [showLeaderboard, setShowLeaderboard] = useState(true)
  const [sheetsCopied, setSheetsCopied] = useState(false)

  const attemptsQuery = useQuery<ExamAttemptRow[], Error>({
    queryKey: ['teacher', 'exam-attempts', examId],
    enabled: Boolean(teacherId && examId && (supabase || isLocalTeacherSession)),
    queryFn: async () => {
      if (!examId) return []
      if (isLocalTeacherSession) {
        return getLocalAttemptsForExam(examId)
      }
      if (!supabase) return []

      const { data, error } = await supabase
        .from('exam_attempts')
        .select('*')
        .eq('exam_id', examId)
        .order('created_at', { ascending: false })

      if (error) {
        throw new Error(error.message)
      }

      return (data as ExamAttemptRow[]) ?? []
    },
  })

  const toggleReleaseMutation = useMutation<void, Error, boolean>({
    mutationFn: async (releaseNow) => {
      if (!teacherId || !examId) {
        throw new Error('Missing teacher session or exam ID.')
      }

      const nextReleaseAt = releaseNow ? new Date().toISOString() : null

      if (isLocalTeacherSession) {
        const storageKey = `quizora_local_workspace_${teacherId}`
        const raw = window.localStorage.getItem(storageKey)
        if (!raw) throw new Error('Local teacher workspace not found.')
        const parsed = JSON.parse(raw) as {
          exams?: Array<Record<string, unknown>>
          questions?: unknown[]
        }
        const exams = Array.isArray(parsed.exams) ? parsed.exams : []
        const updatedExams = exams.map((ex) =>
          ex.id === examId
            ? {
                ...ex,
                answer_release_mode: 'manual',
                answer_release_at: nextReleaseAt,
              }
            : ex,
        )
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({ ...parsed, exams: updatedExams }),
        )
        return
      }

      if (!supabase || !user?.id) {
        throw new Error('Supabase session is required.')
      }

      const { error } = await supabase
        .from('exams')
        .update({
          answer_release_mode: 'manual',
          answer_release_at: nextReleaseAt,
        })
        .eq('id', examId)
        .eq('teacher_id', user.id)

      if (error) {
        throw new Error(error.message)
      }
    },
    onSuccess: (_data, releaseNow) => {
      setReleaseError(null)
      setReleaseFeedback(
        releaseNow
          ? 'Answers released to students.'
          : 'Answers hidden from student review.',
      )
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exam', teacherId, examId],
      })
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exams', teacherId],
      })
    },
    onError: (err) => {
      setReleaseFeedback(null)
      setReleaseError(err.message)
    },
  })

  const answerKeysByQuestionId = useMemo(() => {
    const map: Record<string, Json> = {}
    for (const q of questions) {
      map[q.id] = q.answer_key_json
    }
    return map
  }, [questions])

  const attempts = attemptsQuery.data ?? []

  const scoredAttempts = useMemo(() => {
    return attempts.map((attempt) => {
      const snapshot = parseQuestionSnapshot(attempt.question_snapshot_json)
      const computed =
        snapshot && snapshot.questions.length > 0
          ? scoreAttempt({
              snapshot,
              answersState: attempt.answers_json,
              answerKeysByQuestionId,
            })
          : null

      const score = attempt.score ?? computed?.score ?? 0
      const maxScore = attempt.max_score ?? computed?.max_score ?? 0
      const percentage = attempt.percentage ?? computed?.percentage ?? 0
      const accuracy = attempt.accuracy ?? computed?.accuracy ?? 0

      return {
        attempt,
        snapshot,
        computed,
        score,
        maxScore,
        percentage,
        accuracy,
      }
    })
  }, [answerKeysByQuestionId, attempts])

  const metrics = useMemo(() => {
    const finalized = scoredAttempts.filter(
      (item) => item.attempt.status !== 'in_progress',
    )
    if (finalized.length === 0) {
      return {
        attemptCount: 0,
        avgScore: 0,
        avgPercentage: 0,
        highestScore: 0,
        lowestScore: 0,
        avgAccuracy: 0,
      }
    }

    const scores = finalized.map((f) => f.score)
    const totalScore = scores.reduce((a, b) => a + b, 0)
    const totalPct = finalized.reduce((a, b) => a + b.percentage, 0)
    const totalAcc = finalized.reduce((a, b) => a + b.accuracy, 0)

    return {
      attemptCount: finalized.length,
      avgScore: round2(totalScore / finalized.length),
      avgPercentage: round2(totalPct / finalized.length),
      highestScore: Math.max(...scores),
      lowestScore: Math.min(...scores),
      avgAccuracy: round2(totalAcc / finalized.length),
    }
  }, [scoredAttempts])

  const topicAnalytics = useMemo(() => {
    const byTopic: Record<
      string,
      { topic: string; total: number; correct: number }
    > = {}
    for (const item of scoredAttempts) {
      if (item.attempt.status === 'in_progress' || !item.snapshot || !item.computed) {
        continue
      }
      for (const q of item.snapshot.questions) {
        const b = item.computed.breakdown.find((x) => x.questionId === q.questionId)
        if (!byTopic[q.topic]) {
          byTopic[q.topic] = { topic: q.topic, total: 0, correct: 0 }
        }
        byTopic[q.topic].total += 1
        if (b?.status === 'correct') {
          byTopic[q.topic].correct += 1
        }
      }
    }
    return Object.values(byTopic).map((row) => ({
      ...row,
      accuracy: row.total > 0 ? round2((row.correct / row.total) * 100) : 0,
    }))
  }, [scoredAttempts])

  const exportRows = useMemo(
    () =>
      scoredAttempts.map((item) => ({
        studentName: item.attempt.student_name,
        studentIdentifier: item.attempt.student_identifier,
        status: item.attempt.status,
        score: item.score,
        maxScore: item.maxScore,
        percentage: item.percentage,
        accuracy: item.accuracy,
        startedAt: item.attempt.started_at,
        submittedAt: item.attempt.submitted_at,
      })),
    [scoredAttempts],
  )

  const handleGoogleSheetsHandoff = async () => {
    if (!exam || exportRows.length === 0) return
    const tsv = buildResultsTsv(exam, exportRows)
    const copied = await copyTextToClipboard(tsv)
    if (copied) {
      setSheetsCopied(true)
      window.setTimeout(() => setSheetsCopied(false), 3000)
    }
    window.open('https://sheets.new', '_blank', 'noopener,noreferrer')
  }

  const isLoading = examQuery.isLoading || attemptsQuery.isLoading
  const error = examQuery.error?.message || attemptsQuery.error?.message

  const exam = examQuery.data
  const currentlyReleased = exam ? canReleaseAnswers(exam, 'submitted') : false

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
            <span>Loading exam results...</span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-coral/60 bg-coral/15 px-4 py-3 text-sm text-warm-white"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
            <span>{error}</span>
          </div>
        ) : !exam ? (
          <div className="rounded-2xl border border-slate-blue bg-deep-blue p-10 text-center">
            <p className="text-base font-semibold text-warm-white">
              Exam not found
            </p>
            <Link
              to="/teacher"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-coral px-4 py-2 text-sm font-semibold text-warm-white"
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
                  Results: {exam.title}
                </h1>
                <p className="mt-1 text-xs text-steel-blue">
                  Exam code:{' '}
                  <span className="font-mono text-warm-white">{exam.join_code}</span>{' '}
                  &middot; {getAnswerReleaseStatusText(exam)}
                </p>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={scoredAttempts.length === 0}
                  onClick={() => downloadResultsCsv(exam, exportRows)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-deep-blue px-3 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  disabled={scoredAttempts.length === 0}
                  onClick={() => void downloadResultsXlsx(exam, exportRows)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-deep-blue px-3 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Export .xlsx</span>
                </button>
                <button
                  type="button"
                  disabled={scoredAttempts.length === 0}
                  onClick={() => void handleGoogleSheetsHandoff()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-deep-blue px-3 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-coral" />
                  <span>
                    {sheetsCopied ? 'Copied TSV → Sheets!' : 'Open in Sheets'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={scoredAttempts.length === 0}
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-deep-blue px-3 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowLeaderboard((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-deep-blue px-3 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral"
                >
                  <Trophy className="h-3.5 w-3.5 text-coral" />
                  <span>{showLeaderboard ? 'Hide Board' : 'Leaderboard'}</span>
                </button>
                <button
                  type="button"
                  disabled={toggleReleaseMutation.isPending}
                  onClick={() =>
                    void toggleReleaseMutation.mutateAsync(!currentlyReleased)
                  }
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-60 ${
                    currentlyReleased
                      ? 'border border-slate-blue bg-deep-blue text-warm-white'
                      : 'bg-coral text-warm-white'
                  }`}
                >
                  {toggleReleaseMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : currentlyReleased ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {currentlyReleased
                      ? 'Hide Answers (Manual)'
                      : 'Release Answers Now'}
                  </span>
                </button>
              </div>
            </div>

            {releaseError && (
              <div
                role="alert"
                className="rounded-lg border border-coral/60 bg-coral/15 px-4 py-3 text-xs text-warm-white"
              >
                {releaseError}
              </div>
            )}

            {releaseFeedback && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{releaseFeedback}</span>
              </div>
            )}

            <section
              aria-label="Exam analytics summary"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
            >
              {[
                { label: 'Submitted Attempts', value: metrics.attemptCount },
                { label: 'Average Score', value: metrics.avgScore },
                { label: 'Average %', value: `${metrics.avgPercentage}%` },
                {
                  label: 'High / Low Score',
                  value: `${metrics.highestScore} / ${metrics.lowestScore}`,
                },
                { label: 'Average Accuracy', value: `${metrics.avgAccuracy}%` },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-xl border border-slate-blue bg-deep-blue p-4"
                >
                  <div className="flex items-center justify-between text-xs text-steel-blue">
                    <span>{card.label}</span>
                    <BarChart3 className="h-3.5 w-3.5 text-coral" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-warm-white">
                    {card.value}
                  </p>
                </div>
              ))}
            </section>

            {showLeaderboard && <ExamLeaderboard entries={scoredAttempts} />}

            {topicAnalytics.length > 0 && (
              <section
                aria-label="Topic breakdown analytics"
                className="rounded-2xl border border-slate-blue bg-deep-blue p-6"
              >
                <h2 className="mb-3 text-base font-semibold text-warm-white">
                  Topic Accuracy Breakdown
                </h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  {topicAnalytics.map((t) => (
                    <div
                      key={t.topic}
                      className="rounded-xl border border-slate-blue bg-midnight-navy p-3.5 text-xs"
                    >
                      <p className="font-semibold text-warm-white">{t.topic}</p>
                      <p className="mt-1 text-steel-blue">
                        {t.correct} / {t.total} correct ({t.accuracy}%)
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-2xl border border-slate-blue bg-deep-blue p-6">
              <div className="mb-4 flex items-center gap-2">
                <Users className="h-4 w-4 text-coral" />
                <h2 className="text-base font-semibold text-warm-white">
                  Student Attempts ({scoredAttempts.length})
                </h2>
              </div>

              {scoredAttempts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-blue bg-midnight-navy/60 px-6 py-12 text-center">
                  <p className="text-sm font-semibold text-warm-white">
                    No student attempts recorded yet
                  </p>
                  <p className="mt-1 text-xs text-steel-blue">
                    Share the exam code ({exam.join_code}) with students to start collecting answers.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-blue/60">
                  {scoredAttempts.map(
                    ({
                      attempt,
                      snapshot,
                      computed,
                      score,
                      maxScore,
                      percentage,
                      accuracy,
                    }) => {
                      const isExpanded = expandedAttemptId === attempt.id
                      return (
                        <li key={attempt.id} className="py-4 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-warm-white">
                                  {attempt.student_name}
                                </span>
                                <span className="font-mono text-xs text-steel-blue">
                                  ({attempt.student_identifier})
                                </span>
                                <span className="rounded-full border border-slate-blue bg-midnight-navy px-2.5 py-0.5 text-[11px] capitalize text-warm-white">
                                  {attempt.status.replace('_', ' ')}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-steel-blue">
                                Score:{' '}
                                <strong className="text-warm-white">
                                  {score} / {maxScore}
                                </strong>{' '}
                                &middot; {percentage}% &middot; Accuracy:{' '}
                                {accuracy}%
                                {attempt.submitted_at
                                  ? ` · Submitted ${new Date(attempt.submitted_at).toLocaleString()}`
                                  : ''}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedAttemptId((prev) =>
                                  prev === attempt.id ? null : attempt.id,
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-3 py-1.5 text-xs font-semibold text-warm-white hover:border-coral"
                            >
                              <span>{isExpanded ? 'Hide Details' : 'Inspect'}</span>
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          {isExpanded && computed && snapshot && (
                            <div className="mt-4 space-y-2 rounded-xl border border-slate-blue bg-midnight-navy p-4">
                              {snapshot.questions.map((q, idx) => {
                                const b = computed.breakdown.find(
                                  (item) => item.questionId === q.questionId,
                                )
                                return (
                                  <div
                                    key={q.questionId}
                                    className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-blue/40 pb-2 text-xs last:border-b-0 last:pb-0"
                                  >
                                    <span className="text-warm-white">
                                      Q{idx + 1}. {q.prompt}
                                    </span>
                                    <span className="font-mono text-steel-blue">
                                      {b?.status ?? 'unanswered'} &middot;{' '}
                                      <strong className="text-warm-white">
                                        {b?.earnedPoints ?? 0} / {q.points}
                                      </strong>
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </li>
                      )
                    },
                  )}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}
