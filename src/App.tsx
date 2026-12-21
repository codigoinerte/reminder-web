import { Loader2Icon } from 'lucide-react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { AppShell } from '@/components/layout/AppShell'
import { EntryPage } from '@/pages/EntryPage'
import { SchedulesPage } from '@/pages/SchedulesPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { useConnection } from '@/whatsapp/ConnectionContext'

/**
 * Gate de navegación (igual que RootNavigator en la app móvil):
 *  - sin sesión                    -> flujo de entrada
 *  - con sesión, comprobando       -> splash
 *  - con sesión, WhatsApp caído    -> flujo en modo reconexión
 *  - resto                         -> app
 */
export default function App() {
  const { isAuthenticated } = useAuth()
  const { checking, forceReconnect } = useConnection()

  if (!isAuthenticated) return <EntryPage mode="entry" />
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
        <Route path="ajustes" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
