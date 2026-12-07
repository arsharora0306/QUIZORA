import { normalizeJoinCode } from './examLink'
import {
  listStorageKeys,
  readStorageJson,
  writeStorageJson,
} from './localStorageStore'
import type { ExamAttemptRow, ExamRow, QuestionRow } from '../types/database'

export interface LocalWorkspaceStore {
  exams: ExamRow[]
  questions: QuestionRow[]
}

export interface LocalExamMatch {
  exam: ExamRow
  questions: QuestionRow[]
}

const WORKSPACE_PREFIX = 'quizora_local_workspace_'
const ATTEMPTS_PREFIX = 'quizora_local_attempts_'
const ACTIVE_ATTEMPT_PREFIX = 'quizora_active_attempt_'

export function getWorkspaceStorageKey(teacherId: string): string {
  return `${WORKSPACE_PREFIX}${teacherId}`
}

export function getAttemptsStorageKey(examId: string): string {
  return `${ATTEMPTS_PREFIX}${examId}`
}

export function getActiveAttemptStorageKey(examId: string): string {
  return `${ACTIVE_ATTEMPT_PREFIX}${examId}`
}

export function readTeacherWorkspace(teacherId: string): LocalWorkspaceStore {
  const parsed = readStorageJson<Partial<LocalWorkspaceStore>>(
    getWorkspaceStorageKey(teacherId),
    {},
  )
  return {
    exams: Array.isArray(parsed.exams) ? parsed.exams : [],
    questions: Array.isArray(parsed.questions) ? parsed.questions : [],
  }
}

export function writeTeacherWorkspace(
  teacherId: string,
  store: LocalWorkspaceStore,
): void {
  writeStorageJson(getWorkspaceStorageKey(teacherId), store)
}

export function findLocalPublishedExamByJoinCode(
  joinCode: string,
): LocalExamMatch | null {
  const normalized = normalizeJoinCode(joinCode)
  if (!normalized) return null

  const keys = listStorageKeys(WORKSPACE_PREFIX)
  for (const key of keys) {
    const parsed = readStorageJson<Partial<LocalWorkspaceStore>>(key, {})
    const exams = Array.isArray(parsed.exams) ? parsed.exams : []
    const questions = Array.isArray(parsed.questions) ? parsed.questions : []
    const match = exams.find(
      (e) =>
        normalizeJoinCode(e.join_code) === normalized &&
        e.status === 'published',
    )
    if (match) {
      return { exam: match, questions }
    }
  }
  return null
}

export function getLocalAttemptsForExam(examId: string): ExamAttemptRow[] {
  const parsed = readStorageJson<unknown>(getAttemptsStorageKey(examId), [])
  return Array.isArray(parsed) ? (parsed as ExamAttemptRow[]) : []
}

export function upsertLocalAttempt(attempt: ExamAttemptRow): void {
  const current = getLocalAttemptsForExam(attempt.exam_id)
  const exists = current.some((a) => a.id === attempt.id)
  const next = exists
    ? current.map((a) => (a.id === attempt.id ? attempt : a))
    : [attempt, ...current]
  writeStorageJson(getAttemptsStorageKey(attempt.exam_id), next)
}

export function findLocalAttemptById(
  examId: string,
  attemptId: string,
): ExamAttemptRow | null {
  const attempts = getLocalAttemptsForExam(examId)
  return attempts.find((a) => a.id === attemptId) ?? null
}

export function getCachedSubmittedLocalAttempts(): Array<{
  exam: ExamRow
  questions: QuestionRow[]
  attempt: ExamAttemptRow
}> {
  const workspaceKeys = listStorageKeys(WORKSPACE_PREFIX)
  const examsById: Record<string, LocalExamMatch> = {}

  for (const key of workspaceKeys) {
    const parsed = readStorageJson<Partial<LocalWorkspaceStore>>(key, {})
    const questions = Array.isArray(parsed.questions) ? parsed.questions : []
    for (const exam of Array.isArray(parsed.exams) ? parsed.exams : []) {
      examsById[exam.id] = { exam, questions }
    }
  }

  const results: Array<{
    exam: ExamRow
    questions: QuestionRow[]
    attempt: ExamAttemptRow
  }> = []

  const activeKeys = listStorageKeys(ACTIVE_ATTEMPT_PREFIX)
  for (const key of activeKeys) {
    const examId = key.slice(ACTIVE_ATTEMPT_PREFIX.length)
    const attemptId =
      typeof window !== 'undefined' ? window.localStorage.getItem(key) : null
    if (!examId || !attemptId) continue

    const attempt = findLocalAttemptById(examId, attemptId)
    const examEntry = examsById[examId]
    if (attempt && examEntry && attempt.status !== 'in_progress') {
      results.push({
        exam: examEntry.exam,
        questions: examEntry.questions,
        attempt,
      })
    }
  }

  return results
}
