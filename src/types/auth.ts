import type { Session, User } from '@supabase/supabase-js'

export type UserRole = 'teacher' | 'student'

export interface TeacherProfile {
  id: string
  email: string
  fullName: string
  institution?: string | null
  createdAt: string
  updatedAt?: string | null
}

export interface AuthSessionState {
  user: User | null
  session: Session | null
  role: UserRole | null
  teacherProfile: TeacherProfile | null
  isLoading: boolean
  isAuthenticated: boolean
  error: string | null
}
