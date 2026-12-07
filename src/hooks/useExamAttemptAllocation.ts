import { useCallback, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  buildQuestionSnapshot,
  selectQuestionsForAttempt,
  serializeQuestionSnapshot,
} from '../lib/examAllocation'
import { normalizeJoinCode } from '../lib/examLink'
import { parseExamPoolConfig } from '../lib/examPool'
import {
  findLocalPublishedExamByJoinCode,
  getLocalAttemptsForExam,
  upsertLocalAttempt,
} from '../lib/localExamStore'
import { supabase } from '../lib/supabase'
import type { ExamAttemptRow, ExamRow, QuestionRow } from '../types/database'
import { useAuth } from './useAuth'

export interface StartOrResumeAttemptParams {
  joinCode: string
  studentName: string
  studentIdentifier: string
}

export interface AttemptAllocationResult {
  exam: ExamRow
  attempt: ExamAttemptRow
  resumed: boolean
}

export function getActiveAttemptStorageKey(examId: string): string {
  return `quizora_active_attempt_${examId}`
}

export function validateExamSchedule(exam: ExamRow, now = new Date()): string | null {
  if (exam.status !== 'published') {
    return 'This exam is not currently accepting attempts.'
  }
  if (exam.starts_at && new Date(exam.starts_at) > now) {
    return `This exam is scheduled to open on ${new Date(exam.starts_at).toLocaleString()}.`
  }
  if (exam.ends_at && new Date(exam.ends_at) <= now) {
    return 'This exam window has already closed.'
  }
  return null
}

function createAttemptId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function useExamAttemptAllocation() {
  const { user } = useAuth()
  const [activeResult, setActiveResult] = useState<AttemptAllocationResult | null>(
    null,
  )

  const lookupExamByJoinCode = useCallback(
    async (joinCode: string): Promise<ExamRow> => {
      const normalized = normalizeJoinCode(joinCode)
      if (!normalized) {
        throw new Error('Please enter an Exam Code (for example, A7K9M2PX).')
      }

      let foundExam: ExamRow | null = null

      if (supabase) {
        const { data, error } = await supabase
          .from('exams')
          .select('*')
          .eq('join_code', normalized)
          .eq('status', 'published')
          .maybeSingle()

        if (!error && data) {
          foundExam = data as ExamRow
        }
      }

      if (!foundExam) {
        const localMatch = findLocalPublishedExamByJoinCode(normalized)
        if (localMatch) {
          foundExam = localMatch.exam
        }
      }

      if (!foundExam) {
        throw new Error(
          'No published exam found for that Exam Code. Double-check the code or ask your teacher to publish the exam.',
        )
      }

      const scheduleError = validateExamSchedule(foundExam)
      if (scheduleError) {
        throw new Error(scheduleError)
      }

      return foundExam
    },
    [],
  )

  const allocateMutation = useMutation<
    AttemptAllocationResult,
    Error,
    StartOrResumeAttemptParams
  >({
    mutationFn: async ({ joinCode, studentName, studentIdentifier }) => {
      const trimmedName = studentName.trim()
      const trimmedIdentifier = studentIdentifier.trim()
      if (!trimmedName || !trimmedIdentifier) {
        throw new Error('Student name and identifier are required.')
      }

      const exam = await lookupExamByJoinCode(joinCode)
      const localMatch = findLocalPublishedExamByJoinCode(exam.join_code)
      const isLocalExam = Boolean(
        localMatch && localMatch.exam.id === exam.id,
      )

      if (isLocalExam && localMatch) {
        const attempts = getLocalAttemptsForExam(exam.id).filter(
          (a) =>
            a.student_identifier.trim().toLowerCase() ===
            trimmedIdentifier.toLowerCase(),
        )

        const inProgress = attempts.find((a) => a.status === 'in_progress')
        if (inProgress) {
          try {
            localStorage.setItem(
              getActiveAttemptStorageKey(exam.id),
              inProgress.id,
            )
          } catch {
            // Ignore storage errors
          }
          const result: AttemptAllocationResult = {
            exam,
            attempt: inProgress,
            resumed: true,
          }
          setActiveResult(result)
          return result
        }

        if (attempts.length >= exam.max_attempts) {
          throw new Error(
            `Maximum attempts (${exam.max_attempts}) reached for this exam.`,
          )
        }

        const config = parseExamPoolConfig(exam.pool_config_json)
        if (config.selectedQuestionIds.length === 0) {
          throw new Error('This exam has no eligible questions configured yet.')
        }

        const selectedQuestions = selectQuestionsForAttempt(
          exam,
          localMatch.questions,
          config,
        )
        if (selectedQuestions.length === 0) {
          throw new Error(
            'Unable to allocate questions for this exam. Contact your teacher.',
          )
        }

        const snapshot = buildQuestionSnapshot(exam, selectedQuestions)
        const now = new Date().toISOString()
        const created: ExamAttemptRow = {
          id: createAttemptId(),
          exam_id: exam.id,
          student_id: user?.id ?? null,
          student_name: trimmedName,
          student_identifier: trimmedIdentifier,
          status: 'in_progress',
          question_snapshot_json: serializeQuestionSnapshot(snapshot),
          answers_json: {},
          score: null,
          max_score: snapshot.totalPoints,
          percentage: null,
          accuracy: null,
          started_at: now,
          submitted_at: null,
          created_at: now,
        }

        upsertLocalAttempt(created)
        try {
          localStorage.setItem(getActiveAttemptStorageKey(exam.id), created.id)
        } catch {
          // Ignore storage errors
        }

        const result: AttemptAllocationResult = {
          exam,
          attempt: created,
          resumed: false,
        }
        setActiveResult(result)
        return result
      }

      if (!supabase) {
        throw new Error('Supabase is not configured.')
      }

      let attemptsQuery = supabase
        .from('exam_attempts')
        .select('*')
        .eq('exam_id', exam.id)
        .order('created_at', { ascending: false })

      if (user) {
        attemptsQuery = attemptsQuery.eq('student_id', user.id)
      } else {
        attemptsQuery = attemptsQuery.eq('student_identifier', trimmedIdentifier)
      }

      const { data: existingAttempts, error: attemptsError } = await attemptsQuery

      if (attemptsError) {
        throw new Error(attemptsError.message)
      }

      const attempts = (existingAttempts as ExamAttemptRow[]) ?? []

      const inProgress = attempts.find((a) => a.status === 'in_progress')
      if (inProgress) {
        try {
          localStorage.setItem(
            getActiveAttemptStorageKey(exam.id),
            inProgress.id,
          )
        } catch {
          // Ignore storage errors
        }
        const result: AttemptAllocationResult = {
          exam,
          attempt: inProgress,
          resumed: true,
        }
        setActiveResult(result)
        return result
      }

      if (attempts.length >= exam.max_attempts) {
        throw new Error(
          `Maximum attempts (${exam.max_attempts}) reached for this exam.`,
        )
      }

      const config = parseExamPoolConfig(exam.pool_config_json)
      if (config.selectedQuestionIds.length === 0) {
        throw new Error('This exam has no eligible questions configured yet.')
      }

      const { data: poolRows, error: poolError } = await supabase
        .from('questions')
        .select('*')
        .in('id', config.selectedQuestionIds)

      if (poolError) {
        throw new Error(poolError.message)
      }

      const poolQuestions = (poolRows as QuestionRow[]) ?? []
      const selectedQuestions = selectQuestionsForAttempt(
        exam,
        poolQuestions,
        config,
      )

      if (selectedQuestions.length === 0) {
        throw new Error(
          'Unable to allocate questions for this exam. Contact your teacher.',
        )
      }

      const snapshot = buildQuestionSnapshot(exam, selectedQuestions)

      const { data: createdAttempt, error: insertError } = await supabase
        .from('exam_attempts')
        .insert({
          exam_id: exam.id,
          student_id: user?.id ?? null,
          student_name: trimmedName,
          student_identifier: trimmedIdentifier,
          status: 'in_progress',
          question_snapshot_json: serializeQuestionSnapshot(snapshot),
          answers_json: {},
          max_score: snapshot.totalPoints,
        })
        .select('*')
        .single()

      if (insertError) {
        throw new Error(insertError.message)
      }

      const created = createdAttempt as ExamAttemptRow
      try {
        localStorage.setItem(getActiveAttemptStorageKey(exam.id), created.id)
      } catch {
        // Ignore storage errors
      }

      const result: AttemptAllocationResult = {
        exam,
        attempt: created,
        resumed: false,
      }
      setActiveResult(result)
      return result
    },
  })

  return {
    lookupExamByJoinCode,
    startOrResumeAttempt: allocateMutation.mutateAsync,
    isAllocating: allocateMutation.isPending,
    allocationError: allocateMutation.error?.message ?? null,
    activeResult,
  }
}
