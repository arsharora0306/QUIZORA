import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  clearLocalTeacherSession,
  getStoredLocalTeacherSession,
  parseTeacherPatternNumber,
  saveLocalTeacherSession,
  verifyTeacherPatternCredentials,
  type LocalTeacherSession,
} from '../lib/teacherAccess'
import type {
  AuthSessionState,
  LocalSession,
  LocalUser,
  TeacherProfile,
  UserRole,
} from '../types/auth'
import type { ProfileRow } from '../types/database'

interface SignUpParams {
  email: string
  password: string
  fullName: string
  role: UserRole
}

interface AuthActionResult {
  error: string | null
  needsEmailConfirmation?: boolean
}

interface AuthContextValue extends AuthSessionState {
  profile: ProfileRow | null
  isConfigured: boolean
  signIn: (emailOrTeacherId: string, password: string) => Promise<AuthActionResult>
  signUp: (params: SignUpParams) => Promise<AuthActionResult>
  signOut: () => Promise<AuthActionResult>
  updateProfile: (updates: { fullName: string }) => Promise<AuthActionResult>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [localTeacher, setLocalTeacher] = useState<LocalTeacherSession | null>(
    () => getStoredLocalTeacherSession(),
  )
  const [error, setError] = useState<string | null>(null)

  const signIn = useCallback(
    async (
      emailOrTeacherId: string,
      password: string,
    ): Promise<AuthActionResult> => {
      setError(null)
      const trimmedInput = emailOrTeacherId.trim()
      const patternNumber = parseTeacherPatternNumber(trimmedInput)

      if (patternNumber === null) {
        const msg =
          'Teacher ID not recognized. Use your administrator-assigned Teacher ID and password.'
        setError(msg)
        return { error: msg }
      }

      const verified = verifyTeacherPatternCredentials(trimmedInput, password)
      if (!verified) {
        const msg = 'Invalid Teacher ID or password.'
        setError(msg)
        return { error: msg }
      }

      saveLocalTeacherSession(verified)
      setLocalTeacher(verified)
      return { error: null }
    },
    [],
  )

  const signUp = useCallback(async (_params: SignUpParams): Promise<AuthActionResult> => {
    const msg =
      'Teacher registration is managed by the administrator. Sign in with your Teacher ID.'
    setError(msg)
    return { error: msg }
  }, [])

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    setError(null)
    clearLocalTeacherSession()
    setLocalTeacher(null)
    return { error: null }
  }, [])

  const updateProfile = useCallback(
    async (updates: { fullName: string }): Promise<AuthActionResult> => {
      setError(null)
      const trimmedName = updates.fullName.trim()
      if (trimmedName.length < 2) {
        const msg = 'Full name must be at least 2 characters.'
        setError(msg)
        return { error: msg }
      }

      if (!localTeacher) {
        const msg = 'You must be signed in to update your profile.'
        setError(msg)
        return { error: msg }
      }

      const updated: LocalTeacherSession = {
        ...localTeacher,
        profile: {
          ...localTeacher.profile,
          full_name: trimmedName,
        },
      }
      saveLocalTeacherSession(updated)
      setLocalTeacher(updated)
      return { error: null }
    },
    [localTeacher],
  )

  const refreshProfile = useCallback(async () => {
    setLocalTeacher(getStoredLocalTeacherSession())
  }, [])

  const effectiveProfile = useMemo<ProfileRow | null>(() => {
    if (!localTeacher) return null
    return localTeacher.profile
  }, [localTeacher])

  const effectiveUser = useMemo<LocalUser | null>(() => {
    if (!localTeacher) return null
    return {
      id: localTeacher.profile.id,
      email: localTeacher.teacherId,
    }
  }, [localTeacher])

  const effectiveSession = useMemo<LocalSession | null>(() => {
    if (!effectiveUser) return null
    return { user: effectiveUser }
  }, [effectiveUser])

  const effectiveTeacherProfile = useMemo<TeacherProfile | null>(() => {
    if (!localTeacher) return null
    return {
      id: localTeacher.profile.id,
      email: localTeacher.teacherId,
      fullName: localTeacher.profile.full_name,
      createdAt: localTeacher.profile.created_at,
    }
  }, [localTeacher])

  const value = useMemo<AuthContextValue>(
    () => ({
      user: effectiveUser,
      session: effectiveSession,
      role: localTeacher ? 'teacher' : null,
      profile: effectiveProfile,
      teacherProfile: effectiveTeacherProfile,
      isLoading: false,
      isAuthenticated: Boolean(localTeacher),
      isConfigured: true,
      error,
      signIn,
      signUp,
      signOut,
      updateProfile,
      refreshProfile,
    }),
    [
      effectiveProfile,
      effectiveSession,
      effectiveTeacherProfile,
      effectiveUser,
      error,
      localTeacher,
      refreshProfile,
      signIn,
      signOut,
      signUp,
      updateProfile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.')
  }
  return ctx
}
