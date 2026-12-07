import type { ProfileRow } from '../types/database'

export interface LocalTeacherSession {
  teacherId: string
  teacherNumber: number
  profile: ProfileRow
}

const LOCAL_TEACHER_STORAGE_KEY = 'quizora_local_teacher_session'
const TEACHER_ID_PATTERN = /^teacher(\d+)$/i
const PASS_PREFIX = 'quizora'

export function parseTeacherPatternNumber(teacherId: string): number | null {
  const match = teacherId.trim().match(TEACHER_ID_PATTERN)
  if (!match) return null
  const num = Number(match[1])
  if (!Number.isInteger(num) || num < 11 || num > 550 || num % 11 !== 0) {
    return null
  }
  return num
}

export function getAllTeacherIds(): string[] {
  const ids: string[] = []
  for (let i = 1; i <= 50; i += 1) {
    ids.push(`teacher${i * 11}`)
  }
  return ids
}

export function verifyTeacherPatternCredentials(
  teacherId: string,
  password: string,
): LocalTeacherSession | null {
  const num = parseTeacherPatternNumber(teacherId)
  if (num === null) return null

  const expectedPass = `${PASS_PREFIX}${num}`
  if (password !== expectedPass) {
    return null
  }

  const normalizedId = `teacher${num}`
  return {
    teacherId: normalizedId,
    teacherNumber: num,
    profile: {
      id: `local-${normalizedId}`,
      role: 'teacher',
      full_name: `Teacher ${num}`,
      created_at: new Date().toISOString(),
    },
  }
}

export function getStoredLocalTeacherSession(): LocalTeacherSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(LOCAL_TEACHER_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as LocalTeacherSession
    if (
      parsed &&
      typeof parsed.teacherId === 'string' &&
      typeof parsed.teacherNumber === 'number' &&
      parsed.profile?.role === 'teacher'
    ) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

export function saveLocalTeacherSession(session: LocalTeacherSession): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      LOCAL_TEACHER_STORAGE_KEY,
      JSON.stringify(session),
    )
  } catch {
    // Ignore storage errors
  }
}

export function clearLocalTeacherSession(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(LOCAL_TEACHER_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}
