import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { evaluatePoolEligibility, parseExamPoolConfig } from '../lib/examPool'
import { supabase } from '../lib/supabase'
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

interface LocalWorkspaceStore {
  exams: ExamRow[]
  questions: QuestionRow[]
}

function getLocalWorkspaceKey(teacherId: string): string {
  return `quizora_local_workspace_${teacherId}`
}

function readLocalWorkspace(teacherId: string): LocalWorkspaceStore {
  if (typeof window === 'undefined') return { exams: [], questions: [] }
  try {
    const raw = window.localStorage.getItem(getLocalWorkspaceKey(teacherId))
    if (!raw) return { exams: [], questions: [] }
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceStore>
    return {
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
    }
  } catch {
    return { exams: [], questions: [] }
  }
}

function writeLocalWorkspace(teacherId: string, store: LocalWorkspaceStore): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      getLocalWorkspaceKey(teacherId),
      JSON.stringify(store),
    )
  } catch {
    // Ignore storage errors
  }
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

  const supabaseUserId = user?.id ?? null
  const teacherId =
    supabaseUserId ?? (role === 'teacher' ? profile?.id ?? null : null)
  const isLocalTeacherSession = Boolean(
    !supabaseUserId && teacherId && teacherId.startsWith('local-'),
  )

  const examsQuery = useQuery<ExamRow[], Error>({
    queryKey: ['teacher', 'exams', teacherId],
    enabled: Boolean(teacherId && (supabase || isLocalTeacherSession)),
    queryFn: async () => {
      if (!teacherId) return []
      if (isLocalTeacherSession) {
        return readLocalWorkspace(teacherId).exams
      }
      if (!supabase) return []

      const { data, error } = await supabase
        .from('exams')
        .select('*')
        .eq('teacher_id', teacherId)
        .order('created_at', { ascending: false })

      if (error) {
        throw new Error(error.message)
      }

      return (data as ExamRow[]) ?? []
    },
  })

  const questionsQuery = useQuery<QuestionRow[], Error>({
    queryKey: ['teacher', 'questions', teacherId],
    enabled: Boolean(teacherId && (supabase || isLocalTeacherSession)),
    queryFn: async () => {
      if (!teacherId) return []
      if (isLocalTeacherSession) {
        return readLocalWorkspace(teacherId).questions
      }
      if (!supabase) return []

      const { data, error } = await supabase
        .from('questions')
        .select('*')
        .eq('teacher_id', teacherId)
        .order('created_at', { ascending: false })

      if (error) {
        throw new Error(error.message)
      }

      return (data as QuestionRow[]) ?? []
    },
  })

  const updateProfileNameMutation = useMutation<void, Error, string>({
    mutationFn: async (fullName: string) => {
      const result = await updateProfile({ fullName })
      if (result.error) {
        throw new Error(result.error)
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teacher'] })
    },
  })

  const createExamMutation = useMutation<ExamRow, Error, ExamUpsertInput>({
    mutationFn: async (input) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to create an exam.')
      }

      if (isLocalTeacherSession) {
        const now = new Date().toISOString()
        const newExam: ExamRow = {
          id: createLocalUuid(),
          teacher_id: teacherId,
          title: input.title,
          description: input.description,
          instructions: input.instructions,
          status: 'draft',
          join_code: generateJoinCode(),
          duration_minutes: input.duration_minutes,
          starts_at: input.starts_at,
          ends_at: input.ends_at,
          max_attempts: input.max_attempts,
          questions_per_attempt: input.questions_per_attempt,
          randomize_questions: input.randomize_questions,
          randomize_options: input.randomize_options,
          answer_release_mode: input.answer_release_mode,
          answer_release_at: input.answer_release_at,
          pool_config_json: {},
          created_at: now,
        }
        const store = readLocalWorkspace(teacherId)
        writeLocalWorkspace(teacherId, {
          ...store,
          exams: [newExam, ...store.exams],
        })
        return newExam
      }

      if (!supabase) {
        throw new Error('Supabase is not configured.')
      }

      const { data, error } = await supabase
        .from('exams')
        .insert({
          teacher_id: teacherId,
          title: input.title,
          description: input.description,
          instructions: input.instructions,
          status: 'draft',
          join_code: generateJoinCode(),
          duration_minutes: input.duration_minutes,
          starts_at: input.starts_at,
          ends_at: input.ends_at,
          max_attempts: input.max_attempts,
          questions_per_attempt: input.questions_per_attempt,
          randomize_questions: input.randomize_questions,
          randomize_options: input.randomize_options,
          answer_release_mode: input.answer_release_mode,
          answer_release_at: input.answer_release_at,
        })
        .select('*')
        .single()

      if (error) {
        throw new Error(error.message)
      }

      return data as ExamRow
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teacher', 'exams', teacherId] })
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

      if (isLocalTeacherSession) {
        const store = readLocalWorkspace(teacherId)
        let updatedRow: ExamRow | null = null
        const nextExams = store.exams.map((exam) => {
          if (exam.id !== examId) return exam
          updatedRow = {
            ...exam,
            title: input.title,
            description: input.description,
            instructions: input.instructions,
            duration_minutes: input.duration_minutes,
            starts_at: input.starts_at,
            ends_at: input.ends_at,
            max_attempts: input.max_attempts,
            questions_per_attempt: input.questions_per_attempt,
            randomize_questions: input.randomize_questions,
            randomize_options: input.randomize_options,
            answer_release_mode: input.answer_release_mode,
            answer_release_at: input.answer_release_at,
          }
          return updatedRow
        })
        if (!updatedRow) {
          throw new Error('Exam not found.')
        }
        writeLocalWorkspace(teacherId, { ...store, exams: nextExams })
        return updatedRow
      }

      if (!supabase) {
        throw new Error('Supabase is not configured.')
      }

      const { data, error } = await supabase
        .from('exams')
        .update({
          title: input.title,
          description: input.description,
          instructions: input.instructions,
          duration_minutes: input.duration_minutes,
          starts_at: input.starts_at,
          ends_at: input.ends_at,
          max_attempts: input.max_attempts,
          questions_per_attempt: input.questions_per_attempt,
          randomize_questions: input.randomize_questions,
          randomize_options: input.randomize_options,
          answer_release_mode: input.answer_release_mode,
          answer_release_at: input.answer_release_at,
        })
        .eq('id', examId)
        .eq('teacher_id', teacherId)
        .select('*')
        .single()

      if (error) {
        throw new Error(error.message)
      }

      return data as ExamRow
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['teacher', 'exams', teacherId] })
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exam', teacherId, variables.examId],
      })
    },
  })

  const duplicateExamMutation = useMutation<ExamRow, Error, ExamRow>({
    mutationFn: async (source) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to duplicate an exam.')
      }

      if (isLocalTeacherSession) {
        const copy: ExamRow = {
          ...source,
          id: createLocalUuid(),
          teacher_id: teacherId,
          title: `${source.title} (Copy)`,
          status: 'draft',
          join_code: generateJoinCode(),
          created_at: new Date().toISOString(),
        }
        const store = readLocalWorkspace(teacherId)
        writeLocalWorkspace(teacherId, {
          ...store,
          exams: [copy, ...store.exams],
        })
        return copy
      }

      if (!supabase) {
        throw new Error('Supabase is not configured.')
      }

      const { data, error } = await supabase
        .from('exams')
        .insert({
          teacher_id: teacherId,
          title: `${source.title} (Copy)`,
          description: source.description,
          instructions: source.instructions,
          status: 'draft',
          join_code: generateJoinCode(),
          duration_minutes: source.duration_minutes,
          starts_at: source.starts_at,
          ends_at: source.ends_at,
          max_attempts: source.max_attempts,
          questions_per_attempt: source.questions_per_attempt,
          randomize_questions: source.randomize_questions,
          randomize_options: source.randomize_options,
          answer_release_mode: source.answer_release_mode,
          answer_release_at: source.answer_release_at,
        })
        .select('*')
        .single()

      if (error) {
        throw new Error(error.message)
      }

      return data as ExamRow
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teacher', 'exams', teacherId] })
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

      if (status === 'published') {
        let targetExam = examsQuery.data?.find((item) => item.id === examId) ?? null
        if (!targetExam && !isLocalTeacherSession && supabase) {
          const { data: fetchedExam, error: fetchExamError } = await supabase
            .from('exams')
            .select('*')
            .eq('id', examId)
            .eq('teacher_id', teacherId)
            .maybeSingle()

          if (fetchExamError) {
            throw new Error(fetchExamError.message)
          }
          targetExam = (fetchedExam as ExamRow | null) ?? null
        } else if (!targetExam && isLocalTeacherSession) {
          targetExam =
            readLocalWorkspace(teacherId).exams.find((e) => e.id === examId) ??
            null
        }

        if (!targetExam) {
          throw new Error('Exam not found.')
        }

        let teacherQuestions = questionsQuery.data ?? null
        if (!teacherQuestions && !isLocalTeacherSession && supabase) {
          const { data: fetchedQuestions, error: fetchQuestionsError } =
            await supabase
              .from('questions')
              .select('*')
              .eq('teacher_id', teacherId)

          if (fetchQuestionsError) {
            throw new Error(fetchQuestionsError.message)
          }
          teacherQuestions = (fetchedQuestions as QuestionRow[]) ?? []
        } else if (!teacherQuestions && isLocalTeacherSession) {
          teacherQuestions = readLocalWorkspace(teacherId).questions
        }

        const config = parseExamPoolConfig(targetExam.pool_config_json)
        const report = evaluatePoolEligibility(
          targetExam,
          teacherQuestions ?? [],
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

        if (report.targetWarnings.length > 0) {
          throw new Error(
            `Cannot publish exam: ${report.targetWarnings.join(' ')}`,
          )
        }
      }

      if (isLocalTeacherSession) {
        const store = readLocalWorkspace(teacherId)
        let updated: ExamRow | null = null
        const nextExams = store.exams.map((exam) => {
          if (exam.id !== examId) return exam
          updated = { ...exam, status }
          return updated
        })
        if (!updated) throw new Error('Exam not found.')
        writeLocalWorkspace(teacherId, { ...store, exams: nextExams })
        return updated
      }

      if (!supabase) {
        throw new Error('Supabase is not configured.')
      }

      const { data, error } = await supabase
        .from('exams')
        .update({ status })
        .eq('id', examId)
        .eq('teacher_id', teacherId)
        .select('*')
        .single()

      if (error) {
        throw new Error(error.message)
      }

      return data as ExamRow
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['teacher', 'exams', teacherId] })
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exam', teacherId, variables.examId],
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
        throw new Error('You must be signed in as a teacher to save exam pool settings.')
      }

      if (isLocalTeacherSession) {
        const store = readLocalWorkspace(teacherId)
        let updated: ExamRow | null = null
        const nextExams = store.exams.map((exam) => {
          if (exam.id !== examId) return exam
          updated = { ...exam, pool_config_json: poolConfig }
          return updated
        })
        if (!updated) throw new Error('Exam not found.')
        writeLocalWorkspace(teacherId, { ...store, exams: nextExams })
        return updated
      }

      if (!supabase) {
        throw new Error('Supabase is not configured.')
      }

      const { data, error } = await supabase
        .from('exams')
        .update({ pool_config_json: poolConfig })
        .eq('id', examId)
        .eq('teacher_id', teacherId)
        .select('*')
        .single()

      if (error) {
        throw new Error(error.message)
      }

      return data as ExamRow
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['teacher', 'exams', teacherId] })
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'exam', teacherId, variables.examId],
      })
    },
  })

  const createQuestionMutation = useMutation<QuestionRow, Error, QuestionUpsertInput>({
    mutationFn: async (input) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to create a question.')
      }

      if (isLocalTeacherSession) {
        const created: QuestionRow = {
          id: createLocalUuid(),
          teacher_id: teacherId,
          question_type: input.question_type,
          difficulty: input.difficulty,
          topic: input.topic,
          prompt: input.prompt,
          payload_json: input.payload_json,
          answer_key_json: input.answer_key_json,
          points: input.points,
          negative_marks: input.negative_marks,
          created_at: new Date().toISOString(),
        }
        const store = readLocalWorkspace(teacherId)
        writeLocalWorkspace(teacherId, {
          ...store,
          questions: [created, ...store.questions],
        })
        return created
      }

      if (!supabase) {
        throw new Error('Supabase is not configured.')
      }

      const { data, error } = await supabase
        .from('questions')
        .insert({
          teacher_id: teacherId,
          question_type: input.question_type,
          difficulty: input.difficulty,
          topic: input.topic,
          prompt: input.prompt,
          payload_json: input.payload_json,
          answer_key_json: input.answer_key_json,
          points: input.points,
          negative_marks: input.negative_marks,
        })
        .select('*')
        .single()

      if (error) {
        throw new Error(error.message)
      }

      return data as QuestionRow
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
        throw new Error('You must be signed in as a teacher to update a question.')
      }

      if (isLocalTeacherSession) {
        const store = readLocalWorkspace(teacherId)
        let updated: QuestionRow | null = null
        const nextQuestions = store.questions.map((q) => {
          if (q.id !== questionId) return q
          updated = { ...q, ...input }
          return updated
        })
        if (!updated) throw new Error('Question not found.')
        writeLocalWorkspace(teacherId, { ...store, questions: nextQuestions })
        return updated
      }

      if (!supabase) {
        throw new Error('Supabase is not configured.')
      }

      const { data, error } = await supabase
        .from('questions')
        .update({
          question_type: input.question_type,
          difficulty: input.difficulty,
          topic: input.topic,
          prompt: input.prompt,
          payload_json: input.payload_json,
          answer_key_json: input.answer_key_json,
          points: input.points,
          negative_marks: input.negative_marks,
        })
        .eq('id', questionId)
        .eq('teacher_id', teacherId)
        .select('*')
        .single()

      if (error) {
        throw new Error(error.message)
      }

      return data as QuestionRow
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'questions', teacherId],
      })
    },
  })

  const deleteQuestionMutation = useMutation<void, Error, string>({
    mutationFn: async (questionId) => {
      if (!teacherId || role !== 'teacher') {
        throw new Error('You must be signed in as a teacher to delete a question.')
      }

      if (isLocalTeacherSession) {
        const store = readLocalWorkspace(teacherId)
        writeLocalWorkspace(teacherId, {
          ...store,
          questions: store.questions.filter((q) => q.id !== questionId),
        })
        return
      }

      if (!supabase) {
        throw new Error('Supabase is not configured.')
      }

      const { error } = await supabase
        .from('questions')
        .delete()
        .eq('id', questionId)
        .eq('teacher_id', teacherId)

      if (error) {
        throw new Error(error.message)
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'questions', teacherId],
      })
    },
  })

  const exams = examsQuery.data ?? []
  const questions = questionsQuery.data ?? []

  const summary = useMemo(
    () => ({
      totalExams: exams.length,
      publishedExams: exams.filter((exam) => exam.status === 'published').length,
      questionBankCount: questions.length,
    }),
    [exams, questions],
  )

  return {
    user,
    profile,
    exams,
    questions,
    summary,
    isLoading: examsQuery.isLoading || questionsQuery.isLoading,
    examsError: examsQuery.error?.message ?? null,
    questionsError: questionsQuery.error?.message ?? null,
    updateProfileName: updateProfileNameMutation.mutateAsync,
    isSavingProfile: updateProfileNameMutation.isPending,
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
  const supabaseUserId = user?.id ?? null
  const teacherId =
    supabaseUserId ?? (role === 'teacher' ? profile?.id ?? null : null)
  const isLocalTeacherSession = Boolean(
    !supabaseUserId && teacherId && teacherId.startsWith('local-'),
  )

  return useQuery<ExamRow | null, Error>({
    queryKey: ['teacher', 'exam', teacherId, examId],
    enabled: Boolean(teacherId && examId && (supabase || isLocalTeacherSession)),
    queryFn: async () => {
      if (!teacherId || !examId) return null
      if (isLocalTeacherSession) {
        return (
          readLocalWorkspace(teacherId).exams.find((e) => e.id === examId) ??
          null
        )
      }
      if (!supabase) return null

      const { data, error } = await supabase
        .from('exams')
        .select('*')
        .eq('id', examId)
        .eq('teacher_id', teacherId)
        .maybeSingle()

      if (error) {
        throw new Error(error.message)
      }

      return (data as ExamRow | null) ?? null
    },
  })
}
