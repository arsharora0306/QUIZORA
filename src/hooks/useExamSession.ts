import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { canReleaseAnswers } from '../lib/answerRelease'
import {
  parseQuestionSnapshot,
  toStudentSnapshotView,
  type ExamQuestionSnapshot,
  type StudentSnapshotQuestion,
} from '../lib/examAllocation'
import { normalizeJoinCode } from '../lib/examLink'
import { scoreAttempt, type AttemptScoreResult } from '../lib/scoringEngine'
import {
  findLocalAttemptById,
  findLocalPublishedExamByJoinCode,
  getLocalAttemptsForExam,
  upsertLocalAttempt,
} from '../lib/localExamStore'
import { supabase } from '../lib/supabase'
import type { ExamAttemptRow, ExamRow, Json } from '../types/database'
import { useAuth } from './useAuth'
import { getActiveAttemptStorageKey } from './useExamAttemptAllocation'

export type SaveStatus =
  | 'idle'
  | 'saving'
  | 'saved'
  | 'offline_queued'
  | 'error'

export type AttemptAnswerValue =
  | number
  | number[]
  | string
  | boolean
  | Record<string, number | boolean | string>

export interface IntegrityViolation {
  type: string
  at: string
}

export const MAX_INTEGRITY_VIOLATIONS = 3

export interface AttemptAnswersState {
  responses: Record<string, AttemptAnswerValue>
  markedForReview: string[]
  currentIndex: number
  integrityViolations?: IntegrityViolation[]
}

const EMPTY_ANSWERS_STATE: AttemptAnswersState = {
  responses: {},
  markedForReview: [],
  currentIndex: 0,
  integrityViolations: [],
}

function getLocalStorageKey(attemptId: string): string {
  return `quizora_attempt_pending_${attemptId}`
}

function parseAnswersJson(raw: Json | undefined): AttemptAnswersState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return EMPTY_ANSWERS_STATE
  }
  const rec = raw as Record<string, Json | undefined>

  const responses: Record<string, AttemptAnswerValue> = {}
  if (rec.responses && typeof rec.responses === 'object' && !Array.isArray(rec.responses)) {
    for (const [k, v] of Object.entries(rec.responses)) {
      if (v !== undefined && v !== null) {
        responses[k] = v as AttemptAnswerValue
      }
    }
  }

  const markedForReview = Array.isArray(rec.markedForReview)
    ? rec.markedForReview.filter((id): id is string => typeof id === 'string')
    : []

  const currentIndex =
    typeof rec.currentIndex === 'number' &&
    Number.isInteger(rec.currentIndex) &&
    rec.currentIndex >= 0
      ? rec.currentIndex
      : 0

  const integrityViolations: IntegrityViolation[] = Array.isArray(
    rec.integrityViolations,
  )
    ? rec.integrityViolations
        .filter(
          (item): item is { type: string; at: string } =>
            Boolean(
              item &&
                typeof item === 'object' &&
                !Array.isArray(item) &&
                typeof (item as Record<string, unknown>).type === 'string' &&
                typeof (item as Record<string, unknown>).at === 'string',
            ),
        )
        .map((item) => ({ type: item.type, at: item.at }))
    : []

  return { responses, markedForReview, currentIndex, integrityViolations }
}

export function isQuestionAnswered(
  question: StudentSnapshotQuestion,
  value: AttemptAnswerValue | undefined,
): boolean {
  if (value === undefined || value === null) return false
  if (question.questionType === 'mcq') {
    return typeof value === 'number'
  }
  if (question.questionType === 'multiple_select') {
    return Array.isArray(value) && value.length > 0
  }
  if (question.questionType === 'true_false') {
    return typeof value === 'boolean'
  }
  if (
    question.questionType === 'numerical' ||
    question.questionType === 'one_word' ||
    question.questionType === 'assertion_reason'
  ) {
    return typeof value === 'string' && value.trim().length > 0
  }
  if (question.questionType === 'case_study') {
    if (typeof value !== 'object' || Array.isArray(value)) return false
    const entries = Object.values(value)
    return entries.some((v) =>
      typeof v === 'string' ? v.trim().length > 0 : v !== undefined,
    )
  }
  return false
}

export function useExamSession(joinCode?: string, preferredAttemptId?: string) {
  const { user } = useAuth()

  const [exam, setExam] = useState<ExamRow | null>(null)
  const [attempt, setAttempt] = useState<ExamAttemptRow | null>(null)
  const [questions, setQuestions] = useState<StudentSnapshotQuestion[]>([])
  const [answersState, setAnswersState] =
    useState<AttemptAnswersState>(EMPTY_ANSWERS_STATE)

  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)
  const [scoreResult, setScoreResult] = useState<AttemptScoreResult | null>(null)
  const [releasedAnswerKeys, setReleasedAnswerKeys] = useState<Record<
    string,
    Json
  > | null>(null)

  const answersRef = useRef<AttemptAnswersState>(EMPTY_ANSWERS_STATE)
  const attemptRef = useRef<ExamAttemptRow | null>(null)
  const snapshotRef = useRef<ExamQuestionSnapshot | null>(null)
  const examRef = useRef<ExamRow | null>(null)
  const debounceTimerRef = useRef<number | null>(null)
  const isSubmittingRef = useRef(false)
  const dirtyRef = useRef(false)

  answersRef.current = answersState
  attemptRef.current = attempt
  examRef.current = exam

  const persistAnswersToSupabase = useCallback(
    async (stateToSave: AttemptAnswersState) => {
      const currentAttempt = attemptRef.current
      if (!currentAttempt || currentAttempt.status !== 'in_progress') {
        return
      }

      const currentExam = examRef.current
      if (currentExam && findLocalPublishedExamByJoinCode(currentExam.join_code)) {
        upsertLocalAttempt({
          ...currentAttempt,
          answers_json: stateToSave as unknown as Json,
        })
        dirtyRef.current = false
        setSaveStatus('saved')
        return
      }

      if (!supabase) {
        return
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        try {
          localStorage.setItem(
            getLocalStorageKey(currentAttempt.id),
            JSON.stringify(stateToSave),
          )
        } catch {
          // Ignore storage quota errors
        }
        setSaveStatus('offline_queued')
        return
      }

      setSaveStatus('saving')
      setSaveError(null)

      try {
        let updateQuery = supabase
          .from('exam_attempts')
          .update({
            answers_json: stateToSave as unknown as Json,
          })
          .eq('id', currentAttempt.id)
          .eq('status', 'in_progress')

        if (user && currentAttempt.student_id === user.id) {
          updateQuery = updateQuery.eq('student_id', user.id)
        }

        const { error } = await updateQuery

        if (error) {
          throw new Error(error.message)
        }

        dirtyRef.current = false
        try {
          localStorage.removeItem(getLocalStorageKey(currentAttempt.id))
        } catch {
          // Ignore storage errors
        }
        setSaveStatus('saved')
      } catch (err) {
        try {
          localStorage.setItem(
            getLocalStorageKey(currentAttempt.id),
            JSON.stringify(stateToSave),
          )
          setSaveStatus('offline_queued')
        } catch {
          setSaveStatus('error')
        }
        setSaveError(
          err instanceof Error ? err.message : 'Failed to autosave answers.',
        )
      }
    },
    [user],
  )

  const saveNow = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    if (!dirtyRef.current && saveStatus !== 'offline_queued') {
      return
    }
    await persistAnswersToSupabase(answersRef.current)
  }, [persistAnswersToSupabase, saveStatus])

  const scheduleAutosave = useCallback(
    (nextState: AttemptAnswersState) => {
      dirtyRef.current = true
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null
        void persistAnswersToSupabase(nextState)
      }, 800)
    },
    [persistAnswersToSupabase],
  )

  const submitAttempt = useCallback(
    async (finalStatus: 'submitted' | 'expired' = 'submitted') => {
      const currentAttempt = attemptRef.current
      if (
        !currentAttempt ||
        currentAttempt.status !== 'in_progress' ||
        isSubmittingRef.current
      ) {
        return
      }

      isSubmittingRef.current = true
      setIsSubmitting(true)
      setSaveError(null)

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }

      try {
        const submittedAt = new Date().toISOString()
        const snapshot = snapshotRef.current
        const currentExam = examRef.current
        const localMatch = currentExam
          ? findLocalPublishedExamByJoinCode(currentExam.join_code)
          : null

        let computedScoreFields: {
          score?: number
          max_score?: number
          percentage?: number
          accuracy?: number
        } = {}

        if (localMatch && snapshot && snapshot.questions.length > 0) {
          const answerKeysByQuestionId: Record<string, Json> = {}
          for (const q of localMatch.questions) {
            answerKeysByQuestionId[q.id] = q.answer_key_json
          }
          const scored = scoreAttempt({
            snapshot,
            answersState: answersRef.current,
            answerKeysByQuestionId,
          })
          computedScoreFields = {
            score: scored.score,
            max_score: scored.max_score,
            percentage: scored.percentage,
            accuracy: scored.accuracy,
          }
          if (currentExam && canReleaseAnswers(currentExam, finalStatus)) {
            setScoreResult(scored)
            setReleasedAnswerKeys(answerKeysByQuestionId)
          }

          const updatedAttempt: ExamAttemptRow = {
            ...currentAttempt,
            status: finalStatus,
            answers_json: answersRef.current as unknown as Json,
            submitted_at: submittedAt,
            score: scored.score,
            max_score: scored.max_score,
            percentage: scored.percentage,
            accuracy: scored.accuracy,
          }
          upsertLocalAttempt(updatedAttempt)
          dirtyRef.current = false
          setAttempt(updatedAttempt)
          setSaveStatus('saved')
          return
        }

        if (!supabase) {
          throw new Error('Supabase is not configured.')
        }

        if (snapshot && snapshot.questions.length > 0) {
          const questionIds = snapshot.questions.map((q) => q.questionId)
          const { data: keyRows } = await supabase
            .from('questions')
            .select('id, answer_key_json')
            .in('id', questionIds)

          if (Array.isArray(keyRows) && keyRows.length > 0) {
            const answerKeysByQuestionId: Record<string, Json> = {}
            for (const row of keyRows as Array<{
              id: string
              answer_key_json: Json
            }>) {
              answerKeysByQuestionId[row.id] = row.answer_key_json
            }

            const scored = scoreAttempt({
              snapshot,
              answersState: answersRef.current,
              answerKeysByQuestionId,
            })

            computedScoreFields = {
              score: scored.score,
              max_score: scored.max_score,
              percentage: scored.percentage,
              accuracy: scored.accuracy,
            }

            if (currentExam && canReleaseAnswers(currentExam, finalStatus)) {
              setScoreResult(scored)
              setReleasedAnswerKeys(answerKeysByQuestionId)
            }
          }
        }

        let submitQuery = supabase
          .from('exam_attempts')
          .update({
            status: finalStatus,
            answers_json: answersRef.current as unknown as Json,
            submitted_at: submittedAt,
            ...computedScoreFields,
          })
          .eq('id', currentAttempt.id)
          .eq('status', 'in_progress')

        if (user && currentAttempt.student_id === user.id) {
          submitQuery = submitQuery.eq('student_id', user.id)
        }

        const { data, error } = await submitQuery.select('*').single()

        if (error) {
          throw new Error(error.message)
        }

        dirtyRef.current = false
        try {
          localStorage.removeItem(getLocalStorageKey(currentAttempt.id))
        } catch {
          // Ignore storage errors
        }

        setAttempt(data as ExamAttemptRow)
        setSaveStatus('saved')
      } catch (err) {
        setSaveStatus('error')
        setSaveError(
          err instanceof Error ? err.message : 'Unable to submit exam attempt.',
        )
      } finally {
        isSubmittingRef.current = false
        setIsSubmitting(false)
      }
    },
    [user],
  )

  // Initial load of exam + active/latest attempt (supports local & Supabase exams)
  useEffect(() => {
    if (!joinCode) {
      setIsLoading(false)
      return
    }

    let mounted = true

    const loadSession = async () => {
      setIsLoading(true)
      setLoadError(null)

      try {
        const normalized = normalizeJoinCode(joinCode)
        let loadedExam: ExamRow | null = null
        let loadedAttempt: ExamAttemptRow | null = null
        const localMatch = findLocalPublishedExamByJoinCode(normalized)

        if (supabase) {
          const { data: examData } = await supabase
            .from('exams')
            .select('*')
            .eq('join_code', normalized)
            .maybeSingle()

          if (examData) {
            loadedExam = examData as ExamRow
          }
        }

        if (!loadedExam && localMatch) {
          loadedExam = localMatch.exam
        }

        if (!loadedExam) {
          throw new Error('Exam not found for this join code.')
        }

        let storedAttemptId: string | null = null
        try {
          storedAttemptId = localStorage.getItem(
            getActiveAttemptStorageKey(loadedExam.id),
          )
        } catch {
          storedAttemptId = null
        }

        const targetAttemptId = preferredAttemptId ?? storedAttemptId

        if (localMatch && localMatch.exam.id === loadedExam.id) {
          if (targetAttemptId) {
            loadedAttempt = findLocalAttemptById(loadedExam.id, targetAttemptId)
          }
          if (!loadedAttempt) {
            const localAttempts = getLocalAttemptsForExam(loadedExam.id)
            loadedAttempt =
              localAttempts.find((r) => r.status === 'in_progress') ??
              localAttempts[0] ??
              null
          }
        } else if (supabase) {
          if (targetAttemptId) {
            const { data: attemptById, error: attemptIdErr } = await supabase
              .from('exam_attempts')
              .select('*')
              .eq('id', targetAttemptId)
              .eq('exam_id', loadedExam.id)
              .maybeSingle()

            if (attemptIdErr) throw new Error(attemptIdErr.message)
            loadedAttempt = (attemptById as ExamAttemptRow | null) ?? null
          }

          if (!loadedAttempt && user) {
            const { data: attemptsList, error: listErr } = await supabase
              .from('exam_attempts')
              .select('*')
              .eq('exam_id', loadedExam.id)
              .eq('student_id', user.id)
              .order('created_at', { ascending: false })

            if (listErr) throw new Error(listErr.message)
            const rows = (attemptsList as ExamAttemptRow[]) ?? []
            loadedAttempt =
              rows.find((r) => r.status === 'in_progress') ?? rows[0] ?? null
          }
        }

        if (!loadedAttempt) {
          throw new Error(
            'No exam attempt found. Return to the join page to start an attempt.',
          )
        }

        const parsedSnapshot = parseQuestionSnapshot(
          loadedAttempt.question_snapshot_json,
        )
        snapshotRef.current = parsedSnapshot
        const studentQuestions = parsedSnapshot
          ? toStudentSnapshotView(parsedSnapshot)
          : []

        let restoredAnswers = parseAnswersJson(loadedAttempt.answers_json)

        // Restore any offline-queued answers from localStorage if in_progress
        if (loadedAttempt.status === 'in_progress') {
          try {
            const rawPending = localStorage.getItem(
              getLocalStorageKey(loadedAttempt.id),
            )
            if (rawPending) {
              restoredAnswers = parseAnswersJson(JSON.parse(rawPending) as Json)
              dirtyRef.current = true
              setSaveStatus('offline_queued')
            }
          } catch {
            // Ignore malformed local cache
          }
        }

        if (restoredAnswers.currentIndex >= studentQuestions.length) {
          restoredAnswers = { ...restoredAnswers, currentIndex: 0 }
        }

        if (!mounted) return
        setExam(loadedExam)
        setAttempt(loadedAttempt)
        setQuestions(studentQuestions)
        setAnswersState(restoredAnswers)

        // Only fetch answer keys after submission/expiration AND when released
        if (
          loadedAttempt.status !== 'in_progress' &&
          parsedSnapshot &&
          canReleaseAnswers(loadedExam, loadedAttempt.status)
        ) {
          const keys: Record<string, Json> = {}

          if (localMatch && localMatch.exam.id === loadedExam.id) {
            for (const q of localMatch.questions) {
              keys[q.id] = q.answer_key_json
            }
          } else if (supabase) {
            const questionIds = parsedSnapshot.questions.map((q) => q.questionId)
            if (questionIds.length > 0) {
              const { data: keyRows } = await supabase
                .from('questions')
                .select('id, answer_key_json')
                .in('id', questionIds)

              if (Array.isArray(keyRows)) {
                for (const row of keyRows as Array<{
                  id: string
                  answer_key_json: Json
                }>) {
                  keys[row.id] = row.answer_key_json
                }
              }
            }
          }

          if (mounted && Object.keys(keys).length > 0) {
            setReleasedAnswerKeys(keys)
            setScoreResult(
              scoreAttempt({
                snapshot: parsedSnapshot,
                answersState: restoredAnswers,
                answerKeysByQuestionId: keys,
              }),
            )
          }
        } else if (mounted) {
          setReleasedAnswerKeys(null)
          setScoreResult(null)
        }
      } catch (err) {
        if (mounted) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load exam session.',
          )
        }
      } finally {
        if (mounted) {
          setIsLoading(false)
        }
      }
    }

    void loadSession()

    return () => {
      mounted = false
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
    }
  }, [joinCode, preferredAttemptId, user])

  // Server-anchored countdown timer + auto-submit on expiration
  useEffect(() => {
    if (!exam || !attempt || attempt.status !== 'in_progress') {
      setRemainingSeconds(null)
      return
    }

    const startedMs = new Date(attempt.started_at).getTime()
    const durationDeadlineMs = startedMs + exam.duration_minutes * 60 * 1000
    const examEndMs = exam.ends_at
      ? new Date(exam.ends_at).getTime()
      : Number.POSITIVE_INFINITY
    const effectiveDeadlineMs = Math.min(durationDeadlineMs, examEndMs)

    const tick = () => {
      const diffSec = Math.max(
        0,
        Math.floor((effectiveDeadlineMs - Date.now()) / 1000),
      )
      setRemainingSeconds(diffSec)
      if (diffSec <= 0 && !isSubmittingRef.current) {
        void submitAttempt('expired')
      }
    }

    tick()
    const interval = window.setInterval(tick, 1000)
    return () => window.clearInterval(interval)
  }, [attempt, exam, submitAttempt])

  // Save on blur, visibilitychange, and online reconnect
  useEffect(() => {
    const handleFlush = () => {
      if (attemptRef.current?.status === 'in_progress' && dirtyRef.current) {
        void persistAnswersToSupabase(answersRef.current)
      }
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        handleFlush()
      }
    }

    const handleOnline = () => {
      if (
        attemptRef.current?.status === 'in_progress' &&
        (dirtyRef.current || saveStatus === 'offline_queued')
      ) {
        void persistAnswersToSupabase(answersRef.current)
      }
    }

    window.addEventListener('blur', handleFlush)
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('online', handleOnline)

    return () => {
      window.removeEventListener('blur', handleFlush)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('online', handleOnline)
    }
  }, [persistAnswersToSupabase, saveStatus])

  const setResponse = useCallback(
    (questionId: string, value: AttemptAnswerValue) => {
      if (attemptRef.current?.status !== 'in_progress') return
      setAnswersState((prev) => {
        const next: AttemptAnswersState = {
          ...prev,
          responses: {
            ...prev.responses,
            [questionId]: value,
          },
        }
        answersRef.current = next
        scheduleAutosave(next)
        return next
      })
    },
    [scheduleAutosave],
  )

  const toggleMarkForReview = useCallback(
    (questionId: string) => {
      if (attemptRef.current?.status !== 'in_progress') return
      setAnswersState((prev) => {
        const exists = prev.markedForReview.includes(questionId)
        const next: AttemptAnswersState = {
          ...prev,
          markedForReview: exists
            ? prev.markedForReview.filter((id) => id !== questionId)
            : [...prev.markedForReview, questionId],
        }
        answersRef.current = next
        scheduleAutosave(next)
        return next
      })
    },
    [scheduleAutosave],
  )

  const setCurrentIndex = useCallback(
    (index: number) => {
      setAnswersState((prev) => {
        const bounded = Math.max(0, Math.min(questions.length - 1, index))
        if (bounded === prev.currentIndex) return prev
        const next: AttemptAnswersState = {
          ...prev,
          currentIndex: bounded,
        }
        answersRef.current = next
        if (attemptRef.current?.status === 'in_progress') {
          dirtyRef.current = true
          void persistAnswersToSupabase(next)
        }
        return next
      })
    },
    [persistAnswersToSupabase, questions.length],
  )

  const recordIntegrityViolation = useCallback(
    (type: string) => {
      if (
        attemptRef.current?.status !== 'in_progress' ||
        isSubmittingRef.current
      ) {
        return
      }

      const violation: IntegrityViolation = {
        type,
        at: new Date().toISOString(),
      }
      const prevList = answersRef.current.integrityViolations ?? []
      const nextList = [...prevList, violation]
      const nextState: AttemptAnswersState = {
        ...answersRef.current,
        integrityViolations: nextList,
      }

      setAnswersState(nextState)
      answersRef.current = nextState
      dirtyRef.current = true
      void persistAnswersToSupabase(nextState)

      if (nextList.length >= MAX_INTEGRITY_VIOLATIONS) {
        void submitAttempt('submitted')
      }
    },
    [persistAnswersToSupabase, submitAttempt],
  )

  const stats = useMemo(() => {
    let answeredCount = 0
    for (const q of questions) {
      if (isQuestionAnswered(q, answersState.responses[q.questionId])) {
        answeredCount += 1
      }
    }
    return {
      total: questions.length,
      answered: answeredCount,
      unanswered: Math.max(0, questions.length - answeredCount),
      marked: answersState.markedForReview.length,
    }
  }, [answersState.markedForReview.length, answersState.responses, questions])

  return {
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
  }
}
