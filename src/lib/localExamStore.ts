import { normalizeJoinCode } from './examLink'
import type { ExamAttemptRow, ExamRow, QuestionRow } from '../types/database'

interface LocalWorkspaceStore {
  exams: ExamRow[]
  questions: QuestionRow[]
}

export interface LocalExamMatch {
  exam: ExamRow
  questions: QuestionRow[]
}

function getAttemptsKey(examId: string): string {
  return `quizora_local_attempts_${examId}`
}

export function findLocalPublishedExamByJoinCode(
  joinCode: string,
): LocalExamMatch | null {
  if (typeof window === 'undefined') return null
  const normalized = normalizeJoinCode(joinCode)
  if (!normalized) return null

  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (!key || !key.startsWith('quizora_local_workspace_')) continue
      const raw = window.localStorage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw) as Partial<LocalWorkspaceStore>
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
  } catch {
    return null
  }
  return null
}

export function getLocalAttemptsForExam(examId: string): ExamAttemptRow[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(getAttemptsKey(examId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as ExamAttemptRow[]) : []
  } catch {
    return []
  }
}

export function upsertLocalAttempt(attempt: ExamAttemptRow): void {
  if (typeof window === 'undefined') return
  try {
    const current = getLocalAttemptsForExam(attempt.exam_id)
    const exists = current.some((a) => a.id === attempt.id)
    const next = exists
      ? current.map((a) => (a.id === attempt.id ? attempt : a))
      : [attempt, ...current]
    window.localStorage.setItem(getAttemptsKey(attempt.exam_id), JSON.stringify(next))
  } catch {
    // Ignore storage errors
  }
}

export function findLocalAttemptById(
  examId: string,
  attemptId: string,
): ExamAttemptRow | null {
  const attempts = getLocalAttemptsForExam(examId)
  return attempts.find((a) => a.id === attemptId) ?? null
}
