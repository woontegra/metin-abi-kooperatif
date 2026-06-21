import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { AuthUser, InitialAdminPayload, UserRole } from '../../../shared/types'

const REMEMBER_USERNAME_KEY = 'kat_remember_username'

export type AuthPhase = 'loading' | 'setup' | 'login' | 'app'

export function roleLabel(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return 'Yönetici'
    case 'STAFF':
      return 'İşlem Yetkilisi'
    case 'VIEWER':
      return 'Sadece Görüntüleme'
    default:
      return role
  }
}

interface AuthContextValue {
  phase: AuthPhase
  user: AuthUser | null
  isAdmin: boolean
  canManageInterest: boolean
  canManageUsers: boolean
  canWrite: boolean
  rememberedUsername: string
  login: (username: string, password: string, remember: boolean) => Promise<void>
  logout: () => Promise<void>
  completeSetup: () => void
  createInitialAdmin: (payload: InitialAdminPayload) => Promise<void>
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }): JSX.Element {
  const [phase, setPhase] = useState<AuthPhase>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [rememberedUsername, setRememberedUsername] = useState('')
  const [sessionRememberMe, setSessionRememberMe] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem(REMEMBER_USERNAME_KEY)
    if (saved) setRememberedUsername(saved)

    async function bootstrap(): Promise<void> {
      try {
        if (!window.api?.auth) {
          setPhase('login')
          return
        }

        const hasRes = await window.api.auth.hasUsers()
        if (!hasRes.success) {
          setPhase('login')
          return
        }

        if (!hasRes.data) {
          setPhase('setup')
          return
        }

        const sessionRes = await window.api.auth.getSession()
        if (sessionRes.success && sessionRes.data) {
          setUser(sessionRes.data)
          setPhase('app')
        } else {
          setPhase('login')
        }
      } catch {
        setPhase('login')
      }
    }

    bootstrap()
  }, [])

  const login = useCallback(async (username: string, password: string, remember: boolean) => {
    const res = await window.api.auth.login(username, password)
    if (!res.success || !res.data) {
      throw new Error(res.error ?? 'Giriş başarısız')
    }
    setUser(res.data)
    setPhase('app')
    setSessionRememberMe(remember)
    if (remember) {
      localStorage.setItem(REMEMBER_USERNAME_KEY, username.trim())
      setRememberedUsername(username.trim())
    } else {
      localStorage.removeItem(REMEMBER_USERNAME_KEY)
      setRememberedUsername('')
    }
  }, [])

  const logout = useCallback(async () => {
    await window.api.auth.logout()
    setUser(null)
    if (!sessionRememberMe) {
      localStorage.removeItem(REMEMBER_USERNAME_KEY)
      setRememberedUsername('')
    }
    setSessionRememberMe(false)
    setPhase('login')
  }, [sessionRememberMe])

  const completeSetup = useCallback(() => {
    setPhase('login')
  }, [])

  const createInitialAdmin = useCallback(
    async (payload: InitialAdminPayload) => {
      const res = await window.api.auth.createInitialAdmin(payload)
      if (!res.success) {
        throw new Error(res.error ?? 'Yönetici hesabı oluşturulamadı')
      }
      completeSetup()
    },
    [completeSetup]
  )

  const refreshSession = useCallback(async () => {
    const sessionRes = await window.api.auth.getSession()
    if (sessionRes.success && sessionRes.data) {
      setUser(sessionRes.data)
    }
  }, [])

  const value = useMemo(
    () => ({
      phase,
      user,
      isAdmin: user?.role === 'ADMIN',
      canManageInterest: user?.role === 'ADMIN',
      canManageUsers: user?.role === 'ADMIN',
      canWrite: user?.role !== 'VIEWER',
      rememberedUsername,
      login,
      logout,
      completeSetup,
      createInitialAdmin,
      refreshSession
    }),
    [phase, user, rememberedUsername, login, logout, completeSetup, createInitialAdmin, refreshSession]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
