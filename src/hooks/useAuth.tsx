import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import {
  clearLocalTeacherSession,
  getStoredLocalTeacherSession,
  parseTeacherPatternNumber,
  saveLocalTeacherSession,
  verifyTeacherPatternCredentials,
  type LocalTeacherSession,
} from '../lib/teacherAccess'
import type { AuthSessionState, TeacherProfile, UserRole } from '../types/auth'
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

function mapTeacherProfile(
  profile: ProfileRow | null,
  email: string | undefined,
): TeacherProfile | null {
  if (!profile || profile.role !== 'teacher') {
    return null
  }
  return {
    id: profile.id,
    email: email ?? '',
    fullName: profile.full_name,
    createdAt: profile.created_at,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<ProfileRow | null>(null)
  const [localTeacher, setLocalTeacher] = useState<LocalTeacherSession | null>(
    () => getStoredLocalTeacherSession(),
  )
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured)
  const [error, setError] = useState<string | null>(null)

  const fetchProfile = useCallback(async (userId: string): Promise<ProfileRow | null> => {
    if (!supabase) return null

    const { data, error: profileError } = await supabase
      .from('profiles')
      .select('id, role, full_name, created_at')
      .eq('id', userId)
      .maybeSingle()

    if (profileError) {
      setError(profileError.message)
      return null
    }

    const row = (data as ProfileRow | null) ?? null
    setProfile(row)
    return row
  }, [])

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false)
      return
    }

    let isMounted = true

    const initSession = async () => {
      try {
        const { data, error: sessionError } = await supabase!.auth.getSession()
        if (!isMounted) return

        if (sessionError) {
          setError(sessionError.message)
          setIsLoading(false)
          return
        }

        const currentSession = data.session
        setSession(currentSession)
        setUser(currentSession?.user ?? null)

        if (currentSession?.user) {
          await fetchProfile(currentSession.user.id)
        } else {
          setProfile(null)
        }
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load auth session.')
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void initSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return

      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      setError(null)

      if (nextSession?.user) {
        void fetchProfile(nextSession.user.id)
      } else {
        setProfile(null)
      }
      setIsLoading(false)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [fetchProfile])

  const signIn = useCallback(
    async (emailOrTeacherId: string, password: string): Promise<AuthActionResult> => {
      setError(null)
      const trimmedId = emailOrTeacherId.trim()

      // Support the 50 patterned teacher IDs (teacher11..teacher550)
      if (parseTeacherPatternNumber(trimmedId) !== null) {
        const matched = verifyTeacherPatternCredentials(trimmedId, password)
        if (!matched) {
          const msg = 'Invalid Teacher ID or password.'
          setError(msg)
          return { error: msg }
        }
        saveLocalTeacherSession(matched)
        setLocalTeacher(matched)
        return { error: null }
      }

      if (!supabase) {
        return {
          error:
            'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.',
        }
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedId,
        password,
      })

      if (signInError) {
        setError(signInError.message)
        return { error: signInError.message }
      }

      return { error: null }
    },
    [],
  )

  const signUp = useCallback(
    async ({
      email,
      password,
      fullName,
      role,
    }: SignUpParams): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          error:
            'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.',
        }
      }

      setError(null)
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            role,
          },
        },
      })

      if (signUpError) {
        setError(signUpError.message)
        return { error: signUpError.message }
      }

      const needsEmailConfirmation = Boolean(data.user && !data.session)
      return { error: null, needsEmailConfirmation }
    },
    [],
  )

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    setError(null)
    clearLocalTeacherSession()
    setLocalTeacher(null)

    if (supabase) {
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) {
        setError(signOutError.message)
        return { error: signOutError.message }
      }
    }

    setProfile(null)
    setSession(null)
    setUser(null)
    return { error: null }
  }, [])

  const updateProfile = useCallback(
    async (updates: { fullName: string }): Promise<AuthActionResult> => {
      const trimmedName = updates.fullName.trim()
      if (!trimmedName) {
        return { error: 'Full name cannot be empty.' }
      }

      if (localTeacher && !user) {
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
      }

      if (!supabase || !user) {
        return { error: 'You must be signed in to update your profile.' }
      }

      const { data, error: updateError } = await supabase
        .from('profiles')
        .update({ full_name: trimmedName })
        .eq('id', user.id)
        .select('id, role, full_name, created_at')
        .single()

      if (updateError) {
        setError(updateError.message)
        return { error: updateError.message }
      }

      setProfile(data as ProfileRow)
      return { error: null }
    },
    [localTeacher, user],
  )

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchProfile(user.id)
    }
  }, [fetchProfile, user])

  const effectiveProfile = profile ?? localTeacher?.profile ?? null

  const role: UserRole | null = useMemo(() => {
    if (effectiveProfile?.role) return effectiveProfile.role
    const metaRole = user?.user_metadata?.role
    if (metaRole === 'teacher' || metaRole === 'student') {
      return metaRole
    }
    return null
  }, [effectiveProfile, user])

  const teacherProfile = useMemo(
    () => mapTeacherProfile(effectiveProfile, user?.email ?? localTeacher?.teacherId),
    [effectiveProfile, localTeacher?.teacherId, user?.email],
  )

  const isAuthenticated = Boolean((user && session) || localTeacher)

  const value: AuthContextValue = useMemo(
    () => ({
      user,
      session,
      role,
      teacherProfile,
      profile: effectiveProfile,
      isLoading,
      isAuthenticated,
      isConfigured: isSupabaseConfigured,
      error,
      signIn,
      signUp,
      signOut,
      updateProfile,
      refreshProfile,
    }),
    [
      user,
      session,
      role,
      teacherProfile,
      effectiveProfile,
      isLoading,
      isAuthenticated,
      error,
      signIn,
      signUp,
      signOut,
      updateProfile,
      refreshProfile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.')
  }
  return context
}
