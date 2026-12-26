import { Loader2Icon } from 'lucide-react'
import { useReducer } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { AppShell } from '@/components/layout/AppShell'
import { TermsGate } from '@/components/Terms'
import { acceptTerms, hasAcceptedTerms } from '@/lib/terms'
import { AssistantPage } from '@/pages/AssistantPage'
import { EntryPage } from '@/pages/EntryPage'
import { SchedulesPage } from '@/pages/SchedulesPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { useConnection } from '@/whatsapp/ConnectionContext'

/**
 * Gate de navegación (igual que RootNavigator en la app móvil):
 *  - sin sesión                    -> flujo de entrada
 *  - con sesión, sin aceptar los términos -> pantalla de términos
 *  - con sesión, comprobando       -> splash
 *  - con sesión, WhatsApp caído    -> flujo en modo reconexión
 *  - resto                         -> app
 */
export default function App() {
  const { isAuthenticated, signOut } = useAuth()
  const { checking, forceReconnect } = useConnection()
  const [, refresh] = useReducer((n: number) => n + 1, 0)

  if (!isAuthenticated) return <EntryPage mode="entry" />
  // Cuentas anteriores a los términos (o con una versión nueva): deben aceptarlos una vez.
  if (!hasAcceptedTerms()) {
    return (
      <TermsGate
        onAccept={() => {
          acceptTerms()
          refresh()
        }}
        onSignOut={signOut}
      />
    )
  }
  if (checking) {
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-label="Cargando">
        <Loader2Icon className="size-8 animate-spin text-muted-foreground" />
      </div>
    )
  }
  if (forceReconnect) return <EntryPage mode="reconnect" />

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<SchedulesPage />} />
        <Route path="asistente" element={<AssistantPage />} />
        <Route path="ajustes" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
