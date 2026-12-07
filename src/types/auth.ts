export type UserRole = 'teacher' | 'student'

export interface LocalUser {
  id: string
  email?: string
}

export interface LocalSession {
  user: LocalUser
}

export interface TeacherProfile {
  id: string
  email: string
  fullName: string
  institution?: string | null
  createdAt: string
  updatedAt?: string | null
}

export interface AuthSessionState {
  user: LocalUser | null
  session: LocalSession | null
  role: UserRole | null
  teacherProfile: TeacherProfile | null
  isLoading: boolean
  isAuthenticated: boolean
  error: string | null
}
