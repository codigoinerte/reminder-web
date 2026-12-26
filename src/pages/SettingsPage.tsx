import {
  FileTextIcon,
  GlobeIcon,
  LogOutIcon,
  MoonIcon,
  PhoneIcon,
  SparklesIcon,
  Trash2Icon,
  UnplugIcon,
} from 'lucide-react'
import { useTheme } from 'next-themes'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthContext'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { TermsDialog } from '@/components/Terms'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import * as api from '@/lib/api'
import { STATE_META } from '@/lib/connection'
import { formatPhone, getDeviceTimezone } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useConnection } from '@/whatsapp/ConnectionContext'

type Confirm = 'whatsapp' | 'account' | null

export function SettingsPage() {
  const { phone, signOut } = useAuth()
  const { state, refresh } = useConnection()
  const { resolvedTheme, setTheme } = useTheme()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [termsOpen, setTermsOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const meta = STATE_META[state]

  const run = async (fn: () => Promise<void>, errorMsg: string) => {
    setBusy(true)
    try {
      await fn()
      setConfirm(null)
    } catch {
      toast.error(errorMsg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-[2rem] bg-panel p-5 ring-1 ring-border md:p-8">
      <div className="mx-auto max-w-2xl space-y-8">
        <Section title="Cuenta de WhatsApp">
          <Row icon={<PhoneIcon />} label="Número">
            <span className="text-sm text-muted-foreground tabular-nums">
              {phone ? formatPhone(phone) : '—'}
            </span>
          </Row>
          <Row icon={<span className={cn('size-2.5 rounded-full', meta.dot)} />} label="Estado">
            <span className="text-sm font-medium">{meta.text}</span>
          </Row>
        </Section>

        <Section title="Preferencias">
          <Row icon={<MoonIcon />} label="Modo oscuro">
            <Switch
              checked={resolvedTheme === 'dark'}
              onCheckedChange={(v) => setTheme(v ? 'dark' : 'light')}
              aria-label="Modo oscuro"
            />
          </Row>
          <Row icon={<GlobeIcon />} label="Zona horaria">
            <span className="text-sm text-muted-foreground">{getDeviceTimezone()}</span>
          </Row>
        </Section>

        {/* En móvil no cabe en la barra inferior: se llega desde aquí o desde el menú del usuario. */}
        <Section title="Asistente IA">
          <Row icon={<SparklesIcon />} label="IA en tu propio chat">
            <Button variant="secondary" className="rounded-full" onClick={() => navigate('/asistente')}>
              Configurar
            </Button>
          </Row>
        </Section>

        <Section title="Sesión">
          <Row icon={<LogOutIcon />} label="Cerrar sesión en este navegador">
            <Button variant="secondary" className="rounded-full" onClick={signOut}>
              Cerrar sesión
            </Button>
          </Row>
          <Row icon={<UnplugIcon />} label="Desvincular WhatsApp">
            <Button
              variant="destructive"
              className="rounded-full"
              onClick={() => setConfirm('whatsapp')}
            >
              Desconectar
            </Button>
          </Row>
        </Section>

        <Section title="Información">
          <Row icon={<FileTextIcon />} label="Términos y condiciones">
            <Button variant="secondary" className="rounded-full" onClick={() => setTermsOpen(true)}>
              Ver
            </Button>
          </Row>
        </Section>

        <Section title="Zona peligrosa" danger>
          <Row icon={<Trash2Icon />} label="Eliminar cuenta y todos tus datos" danger>
            <Button
              variant="destructive"
              className="rounded-full"
              onClick={() => setConfirm('account')}
            >
              Eliminar cuenta
            </Button>
          </Row>
        </Section>
      </div>

      <TermsDialog open={termsOpen} onOpenChange={setTermsOpen} />

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === 'account' ? '¿Eliminar tu cuenta?' : '¿Desconectar WhatsApp?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'account'
                ? 'Se eliminará la instancia de WhatsApp y TODOS tus recordatorios. Esta acción no se puede deshacer.'
                : 'Se desvinculará tu WhatsApp. Tendrás que vincularlo de nuevo para que se envíen los mensajes.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy}
              onClick={() =>
                confirm === 'account'
                  ? run(async () => {
                      await api.deleteAccount()
                      signOut()
                    }, 'No se pudo eliminar la cuenta.')
                  : run(async () => {
                      await api.logoutWhatsApp()
                      await refresh()
                    }, 'No se pudo desconectar.')
              }
            >
              {confirm === 'account' ? 'Eliminar todo' : 'Desconectar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function Section({
  title,
  danger,
  children,
}: {
  title: string
  danger?: boolean
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2.5">
      <h2
        className={cn(
          'px-1 text-xs font-semibold tracking-wider uppercase',
          danger ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {title}
      </h2>
      <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card ring-1 ring-border">
        {children}
      </div>
    </section>
  )
}

function Row({
  icon,
  label,
  danger,
  children,
}: {
  icon: React.ReactNode
  label: string
  danger?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-16 items-center gap-3 px-5 py-3">
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full bg-tile [&_svg]:size-4',
          danger && 'text-destructive',
        )}
      >
        {icon}
      </span>
      <span className={cn('flex-1 text-sm font-medium', danger && 'text-destructive')}>{label}</span>
      {children}
    </div>
  )
}
