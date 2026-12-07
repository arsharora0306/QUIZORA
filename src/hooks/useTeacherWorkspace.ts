import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { evaluatePoolEligibility, parseExamPoolConfig } from '../lib/examPool'
import {
  readTeacherWorkspace,
  writeTeacherWorkspace,
} from '../lib/quizoraLocalStore'
import type {
  AnswerReleaseMode,
  ExamRow,
  ExamStatus,
  Json,
  QuestionDifficulty,
  QuestionRow,
  QuestionType,
} from '../types/database'
import { useAuth } from './useAuth'

export interface ExamUpsertInput {
  title: string
  description: string | null
  instructions: string | null
  duration_minutes: number
  starts_at: string | null
  ends_at: string | null
  max_attempts: number
  questions_per_attempt: number | null
  randomize_questions: boolean
  randomize_options: boolean
  answer_release_mode: AnswerReleaseMode
  answer_release_at: string | null
}

export interface QuestionUpsertInput {
  question_type: QuestionType
  difficulty: QuestionDifficulty
  topic: string
  prompt: string
  payload_json: Json
  answer_key_json: Json
  points: number
  negative_marks: number
}

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateJoinCode(length = 8): string {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let code = ''
  for (let i = 0; i < length; i += 1) {
    code += JOIN_CODE_ALPHABET[bytes[i] % JOIN_CODE_ALPHABET.length]
  }
  return code
}

function createLocalUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function useTeacherWorkspace() {
  const { user, profile, role, updateProfile } = useAuth()
  const queryClient = useQueryClient()

  const teacherId =
    user?.id ?? (role === 'teacher' ? profile?.id ?? null : null)

  const examsQuery = useQuery<ExamRow[], Error>({
    queryKey: ['teacher', 'exams', teacherId],
    enabled: Boolean(teacherId),
    queryFn: async () => {
      if (!teacherId) return []
      return readTeacherWorkspace(teacherId).exams
    },
  })

  const questionsQuery = useQuery<QuestionRow[], Error>({
    queryKey: ['teacher', 'questions', teacherId],
    enabled: Boolean(teacherId),
    queryFn: async () => {
      if (!teacherId) return []
      return readTeacherWorkspace(teacherId).questions
    },
  })

  const updateProfileMutation = useMutation<void, Error, string>({
    mutationFn: async (fullName) => {
      const result = await updateProfile({ fullName })
      if (result.error) {
        throw new Error(result.error)
      }
    },
  })

  const createExamMutation = useMutation<ExamRow, Error, ExamUpsertInput>({
    mutationFn: async (input) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to create an exam.')
      }

      const now = new Date().toISOString()
      const created: ExamRow = {
        id: createLocalUuid(),
        teacher_id: teacherId,
        join_code: generateJoinCode(),
        status: 'draft',
        pool_config_json: {
          selectedQuestionIds: [],
          targetDifficultyCounts: {},
          targetTopicCounts: {},
        },
        created_at: now,
        ...input,
      }
      const store = readTeacherWorkspace(teacherId)
      writeTeacherWorkspace(teacherId, {
        ...store,
        exams: [created, ...store.exams],
      })
      return created
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exams', teacherId],
      })
    },
  })

  const updateExamMutation = useMutation<
    ExamRow,
    Error,
    { examId: string; input: ExamUpsertInput }
  >({
    mutationFn: async ({ examId, input }) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to update an exam.')
      }

      const store = readTeacherWorkspace(teacherId)
      const target = store.exams.find((item) => item.id === examId)
      if (!target) {
        throw new Error('Exam not found.')
      }
      const updated: ExamRow = {
        ...target,
        ...input,
      }
      const nextExams: ExamRow[] = store.exams.map((item) =>
        item.id === examId ? updated : item,
      )
      writeTeacherWorkspace(teacherId, { ...store, exams: nextExams })
      return updated
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exams', teacherId],
      })
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exam', teacherId, updated.id],
      })
    },
  })

  const duplicateExamMutation = useMutation<ExamRow, Error, ExamRow>({
    mutationFn: async (source) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to duplicate an exam.')
      }

      const now = new Date().toISOString()
      const duplicated: ExamRow = {
        ...source,
        id: createLocalUuid(),
        teacher_id: teacherId,
        title: `${source.title} (Copy)`,
        join_code: generateJoinCode(),
        status: 'draft',
        created_at: now,
      }
      const store = readTeacherWorkspace(teacherId)
      writeTeacherWorkspace(teacherId, {
        ...store,
        exams: [duplicated, ...store.exams],
      })
      return duplicated
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exams', teacherId],
      })
    },
  })

  const updateExamStatusMutation = useMutation<
    ExamRow,
    Error,
    { examId: string; status: ExamStatus }
  >({
    mutationFn: async ({ examId, status }) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to update exam status.')
      }

      const store = readTeacherWorkspace(teacherId)
      const targetExam = store.exams.find((item) => item.id === examId) ?? null

      if (!targetExam) {
        throw new Error('Exam not found.')
      }

      if (status === 'published') {
        const config = parseExamPoolConfig(targetExam.pool_config_json)
        const report = evaluatePoolEligibility(
          targetExam,
          store.questions,
          config,
        )

        if (!report.hasEnoughQuestions) {
          if (report.requiredCount === null) {
            throw new Error(
              'Add at least 1 question first (click "Copy Prompt & Open Gemini" or "Paste Quiz", then save your questions before publishing).',
            )
          }
          throw new Error(
            `This exam needs ${report.requiredCount} question(s) per attempt, but only ${report.eligibleCount} are attached. Add ${report.shortfall} more question(s) or lower "Questions / Attempt" in More Options.`,
          )
        }
      }

      const updated: ExamRow = {
        ...targetExam,
        status,
      }
      const nextExams: ExamRow[] = store.exams.map((item) =>
        item.id === examId ? updated : item,
      )
      writeTeacherWorkspace(teacherId, { ...store, exams: nextExams })
      return updated
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exams', teacherId],
      })
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exam', teacherId, updated.id],
      })
    },
  })

  const updateExamPoolMutation = useMutation<
    ExamRow,
    Error,
    { examId: string; poolConfig: Json }
  >({
    mutationFn: async ({ examId, poolConfig }) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to update exam pool.')
      }

      const store = readTeacherWorkspace(teacherId)
      const target = store.exams.find((item) => item.id === examId)
      if (!target) {
        throw new Error('Exam not found.')
      }
      const updated: ExamRow = {
        ...target,
        pool_config_json: poolConfig,
      }
      const nextExams: ExamRow[] = store.exams.map((item) =>
        item.id === examId ? updated : item,
      )
      writeTeacherWorkspace(teacherId, { ...store, exams: nextExams })
      return updated
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exams', teacherId],
      })
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exam', teacherId, updated.id],
      })
    },
  })

  const createQuestionMutation = useMutation<
    QuestionRow,
    Error,
    QuestionUpsertInput
  >({
    mutationFn: async (input) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to create questions.')
      }

      const now = new Date().toISOString()
      const created: QuestionRow = {
        id: createLocalUuid(),
        teacher_id: teacherId,
        created_at: now,
        ...input,
      }
      const store = readTeacherWorkspace(teacherId)
      writeTeacherWorkspace(teacherId, {
        ...store,
        questions: [created, ...store.questions],
      })
      return created
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'questions', teacherId],
      })
    },
  })

  const updateQuestionMutation = useMutation<
    QuestionRow,
    Error,
    { questionId: string; input: QuestionUpsertInput }
  >({
    mutationFn: async ({ questionId, input }) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to update questions.')
      }

      const store = readTeacherWorkspace(teacherId)
      const target = store.questions.find((item) => item.id === questionId)
      if (!target) {
        throw new Error('Question not found.')
      }
      const updated: QuestionRow = {
        ...target,
        ...input,
      }
      const nextQuestions: QuestionRow[] = store.questions.map((item) =>
        item.id === questionId ? updated : item,
      )
      writeTeacherWorkspace(teacherId, {
        ...store,
        questions: nextQuestions,
      })
      return updated
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'questions', teacherId],
      })
    },
  })

  const deleteQuestionMutation = useMutation<string, Error, string>({
    mutationFn: async (questionId) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to delete questions.')
      }

      const store = readTeacherWorkspace(teacherId)
      writeTeacherWorkspace(teacherId, {
        ...store,
        questions: store.questions.filter((item) => item.id !== questionId),
      })
      return questionId
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'questions', teacherId],
      })
    },
  })

  const exams = useMemo(() => examsQuery.data ?? [], [examsQuery.data])
  const questions = useMemo(() => questionsQuery.data ?? [], [questionsQuery.data])

  const summary = useMemo(() => {
    let published = 0
    let draft = 0
    let completed = 0
    let archived = 0

    for (const exam of exams) {
      if (exam.status === 'published') published += 1
      else if (exam.status === 'draft') draft += 1
      else if (exam.status === 'completed') completed += 1
      else if (exam.status === 'archived') archived += 1
    }

    return {
      totalExams: exams.length,
      publishedExams: published,
      draftExams: draft,
      completedExams: completed,
      archivedExams: archived,
      totalQuestions: questions.length,
      questionBankCount: questions.length,
    }
  }, [exams, questions.length])

  return {
    user,
    profile,
    exams,
    questions,
    summary,
    isLoading: examsQuery.isLoading || questionsQuery.isLoading,
    examsError: examsQuery.error?.message ?? null,
    questionsError: questionsQuery.error?.message ?? null,
    updateProfileName: updateProfileMutation.mutateAsync,
    isSavingProfile: updateProfileMutation.isPending,
    createExam: createExamMutation.mutateAsync,
    isCreatingExam: createExamMutation.isPending,
    updateExam: updateExamMutation.mutateAsync,
    isUpdatingExam: updateExamMutation.isPending,
    duplicateExam: duplicateExamMutation.mutateAsync,
    isDuplicatingExam: duplicateExamMutation.isPending,
    updateExamStatus: updateExamStatusMutation.mutateAsync,
    isUpdatingExamStatus: updateExamStatusMutation.isPending,
    updateExamPool: updateExamPoolMutation.mutateAsync,
    isUpdatingExamPool: updateExamPoolMutation.isPending,
    createQuestion: createQuestionMutation.mutateAsync,
    isCreatingQuestion: createQuestionMutation.isPending,
    updateQuestion: updateQuestionMutation.mutateAsync,
    isUpdatingQuestion: updateQuestionMutation.isPending,
    deleteQuestion: deleteQuestionMutation.mutateAsync,
    isDeletingQuestion: deleteQuestionMutation.isPending,
  }
}

export function useTeacherExam(examId?: string) {
  const { user, profile, role } = useAuth()
  const teacherId =
    user?.id ?? (role === 'teacher' ? profile?.id ?? null : null)

  return useQuery<ExamRow | null, Error>({
    queryKey: ['teacher', 'exam', teacherId, examId],
    enabled: Boolean(teacherId && examId),
    queryFn: async () => {
      if (!teacherId || !examId) return null
      return (
        readTeacherWorkspace(teacherId).exams.find(
          (item) => item.id === examId,
        ) ?? null
      )
    },
  })
}
