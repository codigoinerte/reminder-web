/**
 * Sesión. Identidad = número de WhatsApp. El JWT (7 días) vive en localStorage:
 * es el equivalente web de SecureStore. Un 401 en una petición autenticada
 * cierra la sesión automáticamente.
 */
import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import * as api from '@/lib/api'

const TOKEN_KEY = 'auth_token'
const PHONE_KEY = 'auth_phone'

type AuthContextValue = {
  phone: string | null
  isAuthenticated: boolean
  register: (number: string, password: string) => Promise<void>
  login: (number: string, password: string) => Promise<void>
  resetPassword: (number: string, code: string, password: string) => Promise<void>
  signOut: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function readStored() {
  try {
    return {
      token: localStorage.getItem(TOKEN_KEY),
      phone: localStorage.getItem(PHONE_KEY),
    }
  } catch {
    return { token: null, phone: null }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState(() => {
    const stored = readStored()
    // Se fija antes del primer render para que las primeras queries ya lleven token.
    api.setAuthToken(stored.token)
    return stored
  })

  const persist = useCallback((token: string, phone: string) => {
    api.setAuthToken(token)
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(PHONE_KEY, phone)
    setSession({ token, phone })
  }, [])

  const register = useCallback(
    async (number: string, password: string) => {
      const res = await api.authRegister(number, password)
      persist(res.token, res.phone)
    },
    [persist],
  )

  const login = useCallback(
    async (number: string, password: string) => {
      const res = await api.authLogin(number, password)
      persist(res.token, res.phone)
    },
    [persist],
  )

  const resetPassword = useCallback(
    async (number: string, code: string, password: string) => {
      const res = await api.authReset(number, code, password)
      persist(res.token, res.phone)
    },
    [persist],
  )

  const signOut = useCallback(() => {
    api.setAuthToken(null)
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(PHONE_KEY)
    setSession({ token: null, phone: null })
    queryClient.clear() // no dejar datos de la cuenta anterior en caché
  }, [queryClient])

  useEffect(() => {
    api.setUnauthorizedHandler(signOut)
    return () => api.setUnauthorizedHandler(null)
  }, [signOut])

  const value = useMemo<AuthContextValue>(
    () => ({
      phone: session.phone,
      isAuthenticated: !!session.token,
      register,
      login,
      resetPassword,
      signOut,
    }),
    [session, register, login, resetPassword, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}
