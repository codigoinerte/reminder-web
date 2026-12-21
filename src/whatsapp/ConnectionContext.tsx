/**
 * Estado de la instancia de WhatsApp del usuario logueado. Hace polling cada
 * 4 s; tras 2 lecturas seguidas sin 'open' (≈8 s) pide reconectar, para evitar
 * falsos positivos por estados transitorios de Baileys.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '@/auth/AuthContext'
import * as api from '@/lib/api'
import type { ConnectionState } from '@/lib/types'

type ConnectionContextValue = {
  state: ConnectionState
  /** true hasta la primera respuesta tras iniciar sesión. */
  checking: boolean
  isConnected: boolean
  forceReconnect: boolean
  refresh: () => Promise<void>
}

const ConnectionContext = createContext<ConnectionContextValue | undefined>(undefined)

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  const [state, setState] = useState<ConnectionState>('unknown')
  const [checking, setChecking] = useState(isAuthenticated)
  const [forceReconnect, setForceReconnect] = useState(false)
  const notOpenCount = useRef(0)

  const refresh = useCallback(async () => {
    try {
      const s = await api.getWhatsAppStatus()
      setState(s.state)
      if (s.state === 'open') {
        notOpenCount.current = 0
        setForceReconnect(false)
      } else {
        notOpenCount.current += 1
        if (notOpenCount.current >= 2) setForceReconnect(true)
      }
    } catch {
      setState('unknown')
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) {
      // Reinicio al cerrar sesión (se difiere para no hacer setState síncrono en el efecto).
      const t = setTimeout(() => {
        setState('unknown')
        setForceReconnect(false)
        setChecking(false)
        notOpenCount.current = 0
      }, 0)
      return () => clearTimeout(t)
    }
    notOpenCount.current = 0
    const first = setTimeout(() => void refresh(), 0)
    const timer = setInterval(() => void refresh(), 4000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [isAuthenticated, refresh])

  const value = useMemo(
    () => ({ state, checking, isConnected: state === 'open', forceReconnect, refresh }),
    [state, checking, forceReconnect, refresh],
  )
  return <ConnectionContext.Provider value={value}>{children}</ConnectionContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConnection() {
  const ctx = useContext(ConnectionContext)
  if (!ctx) throw new Error('useConnection debe usarse dentro de ConnectionProvider')
  return ctx
}
