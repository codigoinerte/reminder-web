import {
  ArrowLeftIcon,
  BellRingIcon,
  CheckIcon,
  CopyIcon,
  Loader2Icon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { PasswordInput } from '@/components/PasswordInput'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import * as api from '@/lib/api'
import { COUNTRIES, countryByCode, DEFAULT_COUNTRY } from '@/lib/countries'
import { formatPhone } from '@/lib/format'
import { LIMITS } from '@/lib/limits'
import {
  detectBrowserCountry,
  formatNational,
  fullNumber,
  MAX_TOTAL_DIGITS,
  numberError,
  parseNumberInput,
} from '@/lib/phone'
import { formatWait } from '@/lib/retry'
import { cn } from '@/lib/utils'
import { useConnection } from '@/whatsapp/ConnectionContext'

/**
 * Flujo lineal de 3 pasos (igual que la app móvil):
 *   1. número  -> consulta /auth/state (¿ya tiene cuenta?)
 *   2. contraseña -> login, o crear contraseña si es nuevo
 *   3. vincular WhatsApp -> el pairing code SOLO se genera al pulsar
 *      "Generar código", para que no caduque mientras lees las instrucciones.
 *
 *  mode 'entry'     : sin sesión, empieza en el paso 1.
 *  mode 'reconnect' : con sesión pero WhatsApp desconectado, va directo al paso 3.
 */
type Phase = 'number' | 'password' | 'setPassword' | 'pairing'

const MIN_PASSWORD = LIMITS.passwordMin // el backend rechaza menos al registrar

/** Espera por defecto tras un 429 si el navegador no puede leer `Retry-After`. */
const DEFAULT_LOCK_SECONDS = 60

const COUNTRY_ITEMS = COUNTRIES.map((c) => ({ value: c.code, label: `${c.flag} +${c.dialCode}` }))

const COPY: Record<Phase, { title: string; subtitle: string }> = {
  number: {
    title: 'Bienvenido',
    subtitle: 'Ingresa tu número de WhatsApp para empezar o iniciar sesión.',
  },
  password: {
    title: 'Iniciar sesión',
    subtitle: 'Este número ya tiene cuenta. Ingresa tu contraseña.',
  },
  setPassword: {
    title: 'Crea tu contraseña',
    subtitle: 'La usarás para iniciar sesión. Mínimo 8 caracteres.',
  },
  pairing: {
    title: 'Vincula tu WhatsApp',
    subtitle: 'Genera el código cuando tengas WhatsApp listo en tu teléfono.',
  },
}

export function EntryPage({ mode }: { mode: 'entry' | 'reconnect' }) {
  const { login, register, signOut, phone: sessionPhone } = useAuth()
  const { refresh: refreshConn } = useConnection()

  const [phase, setPhase] = useState<Phase>(mode === 'reconnect' ? 'pairing' : 'number')
  // Número completo (solo dígitos, con código de país); es el que usan los pasos siguientes.
  const [number, setNumber] = useState(mode === 'reconnect' ? (sessionPhone ?? '') : '')
  // Lo que se edita en el paso 1: país elegido y número sin el prefijo.
  const [country, setCountry] = useState(() => detectBrowserCountry(DEFAULT_COUNTRY))
  const [national, setNational] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [pairingCode, setPairingCode] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [canceling, setCanceling] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Cómo terminar cuando WhatsApp llegue a 'open': crear la cuenta o solo entrar.
  const finish = useRef<'register' | 'enter'>(mode === 'reconnect' ? 'enter' : 'register')
  const poll = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPoll = () => {
    if (poll.current) clearInterval(poll.current)
    poll.current = null
  }
  useEffect(() => stopPoll, [])

  // Bloqueo temporal tras un 429 (demasiados intentos): deshabilita los envíos con cuenta atrás.
  const [lockedUntil, setLockedUntil] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (lockedUntil === null) return
    const t = setInterval(() => {
      const n = Date.now()
      setNow(n)
      if (n >= lockedUntil) setLockedUntil(null)
    }, 1000)
    return () => clearInterval(t)
  }, [lockedUntil])
  const remaining = lockedUntil === null ? 0 : Math.max(0, Math.ceil((lockedUntil - now) / 1000))
  const locked = remaining > 0

  const message = (e: unknown, fallback: string) => {
    if (e instanceof api.ApiError && e.status === 429) {
      const start = Date.now()
      setNow(start)
      setLockedUntil(start + (e.retryAfter ?? DEFAULT_LOCK_SECONDS) * 1000)
      return ''
    }
    return e instanceof Error ? e.message : fallback
  }

  // ---- Paso 1 ----
  const onSubmitNumber = async (e: React.FormEvent) => {
    e.preventDefault()
    const invalid = numberError(country, national)
    if (invalid) {
      setError(invalid)
      return
    }
    const full = fullNumber(country, national)
    setNumber(full)
    setError(null)
    setLoading(true)
    try {
      const st = await api.authState(full)
      finish.current = st.registered ? 'enter' : 'register'
      setPhase(st.registered ? 'password' : 'setPassword')
    } catch (err) {
      setError(message(err, 'No se pudo conectar con el servidor.'))
    } finally {
      setLoading(false)
    }
  }

  // ---- Paso 2: login ----
  const onLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password) {
      setError('Ingresa tu contraseña.')
      return
    }
    setError(null)
    setLoading(true)
    try {
      await login(number, password)
      await refreshConn()
    } catch (err) {
      setError(message(err, 'No se pudo iniciar sesión.'))
    } finally {
      setLoading(false)
    }
  }

  // ---- Paso 2: crear contraseña (se registra al terminar de vincular) ----
  const onSetPassword = (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < MIN_PASSWORD) {
      setError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`)
      return
    }
    if (password !== password2) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setError(null)
    finish.current = 'register'
    setPairingCode(null)
    setPhase('pairing')
  }

  // ---- Paso 3 ----
  const completeOpen = async () => {
    if (finish.current === 'register') await register(number, password)
    else await refreshConn()
  }

  const pollUntilOpen = () => {
    stopPoll()
    poll.current = setInterval(async () => {
      try {
        const open =
          finish.current === 'enter'
            ? (await api.getWhatsAppStatus()).state === 'open'
            : (await api.authState(number)).state === 'open'
        if (open) {
          stopPoll()
          await completeOpen()
        }
      } catch (err) {
        // Con 429 se deja de consultar (si no, se prolonga el bloqueo); el resto se reintenta.
        if (err instanceof api.ApiError && err.status === 429) {
          stopPoll()
          setError(message(err, ''))
        }
      }
    }, 3000)
  }

  const onGenerateCode = async () => {
    setError(null)
    setCopied(false)
    setGenerating(true)
    try {
      const res =
        finish.current === 'enter'
          ? await api.reconnectWhatsApp()
          : await api.authConnect(number)
      if (res.state === 'open') {
        await completeOpen()
        return
      }
      setPairingCode(res.pairingCode)
      pollUntilOpen()
    } catch (err) {
      setError(message(err, 'No se pudo generar el código.'))
    } finally {
      setGenerating(false)
    }
  }

  const onCancelPairing = async () => {
    stopPoll()
    setError(null)
    setCanceling(true)
    setPairingCode(null)
    try {
      await api.authCancel(number)
    } catch {
      /* si falla el borrado remoto no bloqueamos al usuario */
    } finally {
      setCanceling(false)
    }
  }

  const goBack = async () => {
    if (phase === 'pairing') {
      if (pairingCode || generating) await onCancelPairing()
      setError(null)
      setPhase(finish.current === 'register' ? 'setPassword' : 'password')
      return
    }
    stopPoll()
    setPassword('')
    setPassword2('')
    setPairingCode(null)
    setError(null)
    setPhase('number')
  }

  const onCopy = async () => {
    if (!pairingCode) return
    try {
      await navigator.clipboard.writeText(pairingCode.replace(/[\s-]/g, ''))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('No se pudo copiar. Selecciona el código y cópialo manualmente.')
    }
  }

  const canGoBack = phase !== 'number' && !(mode === 'reconnect' && phase === 'pairing')
  const step = phase === 'number' ? 1 : phase === 'pairing' ? 3 : 2
  const copy = COPY[phase]
  const shownError = locked
    ? `Demasiados intentos. Inténtalo de nuevo en ${formatWait(remaining)}.`
    : error
  const errorEl = shownError && (
    <p role="alert" className="text-center text-sm text-destructive">
      {shownError}
    </p>
  )

  return (
    <div className="relative grid min-h-dvh place-items-center p-4">
      <ThemeToggle className="absolute top-4 right-4 flex-row" />

      <main className="w-full max-w-md rounded-[2rem] bg-panel p-8 ring-1 ring-border">
        <div className="mb-6 flex min-h-8 items-center justify-between">
          {canGoBack ? (
            <Button variant="ghost" className="-ml-2 rounded-full" onClick={goBack}>
              <ArrowLeftIcon /> Atrás
            </Button>
          ) : (
            <span />
          )}
          {mode === 'reconnect' && (
            <Button variant="ghost" className="rounded-full" onClick={signOut}>
              Cerrar sesión
            </Button>
          )}
        </div>

        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-5 grid size-16 place-items-center rounded-full bg-primary text-primary-foreground">
            <BellRingIcon className="size-7" />
          </div>
          <div className="mb-4 flex gap-2" aria-label={`Paso ${step} de 3`} role="img">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={cn(
                  'h-2 rounded-full transition-all',
                  n === step ? 'w-6 bg-primary' : n < step ? 'w-2 bg-primary' : 'w-2 bg-border',
                )}
              />
            ))}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === 'reconnect' && phase === 'pairing' ? 'Reconecta tu WhatsApp' : copy.title}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === 'reconnect' && phase === 'pairing'
              ? 'Tu WhatsApp se desconectó. Vincúlalo de nuevo cuando estés listo.'
              : copy.subtitle}
          </p>
        </div>

        {phase === 'number' && (
          <form onSubmit={onSubmitNumber} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="number">Tu número de WhatsApp</Label>
              <div className="flex gap-2">
                <Select
                  value={country.code}
                  onValueChange={(v) => {
                    const next = countryByCode(v)
                    if (!next) return
                    setCountry(next)
                    setNational((n) => n.slice(0, MAX_TOTAL_DIGITS - next.dialCode.length))
                  }}
                  items={COUNTRY_ITEMS}
                >
                  <SelectTrigger className="w-28 shrink-0 bg-card data-[size=default]:h-12" aria-label="País">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTRIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.flag} +{c.dialCode} {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  id="number"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  enterKeyHint="go"
                  autoFocus
                  value={formatNational(national)}
                  onChange={(e) => {
                    const parsed = parseNumberInput(e.target.value, country)
                    setCountry(parsed.country)
                    setNational(parsed.national)
                  }}
                  placeholder="999 111 222"
                  maxLength={LIMITS.number}
                  className="h-12 bg-card text-lg tracking-wide tabular-nums md:text-lg"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Escríbelo sin el +{country.dialCode}. Si lo pegas con código de país, lo detectamos.
              </p>
            </div>
            {errorEl}
            <SubmitButton loading={loading} locked={locked}>
              Continuar
            </SubmitButton>
          </form>
        )}

        {phase === 'password' && (
          <form onSubmit={onLogin} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="password">Contraseña de {formatPhone(number)}</Label>
              <PasswordInput
                id="password"
                autoComplete="current-password"
                autoFocus
                maxLength={LIMITS.passwordMax}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 bg-card"
              />
            </div>
            {errorEl}
            <SubmitButton loading={loading} locked={locked}>
              Continuar
            </SubmitButton>
          </form>
        )}

        {phase === 'setPassword' && (
          <form onSubmit={onSetPassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">Contraseña</Label>
              <PasswordInput
                id="new-password"
                autoComplete="new-password"
                autoFocus
                maxLength={LIMITS.passwordMax}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={`Mínimo ${MIN_PASSWORD} caracteres`}
                className="h-11 bg-card"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-password2">Repite la contraseña</Label>
              <PasswordInput
                id="new-password2"
                autoComplete="new-password"
                maxLength={LIMITS.passwordMax}
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                className="h-11 bg-card"
              />
            </div>
            {errorEl}
            <SubmitButton>Continuar</SubmitButton>
          </form>
        )}

        {phase === 'pairing' && (
          <div className="space-y-5">
            <ol className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-border">
              {[
                'Abre WhatsApp en tu teléfono.',
                'Ve a Ajustes → Dispositivos vinculados.',
                'Toca Vincular un dispositivo → Vincular con número.',
                'Genera el código aquí abajo e ingrésalo.',
              ].map((t, i) => (
                <li key={t} className="flex items-center gap-3 text-sm">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  {t}
                </li>
              ))}
            </ol>

            {!pairingCode ? (
              <>
                {errorEl}
                <Button
                  className="h-11 w-full rounded-full"
                  onClick={onGenerateCode}
                  disabled={generating || locked}
                >
                  {generating && <Loader2Icon className="animate-spin" />}
                  Generar código
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Ten WhatsApp listo en «Vincular con número» antes de generarlo: el código caduca en
                  pocos segundos.
                </p>
              </>
            ) : (
              <>
                <div className="rounded-2xl bg-accent/40 p-5 text-center ring-1 ring-accent">
                  <p className="text-xs tracking-wider text-muted-foreground uppercase">
                    Tu código de vinculación
                  </p>
                  <p className="mt-2 font-mono text-4xl font-bold tracking-[0.3em] select-all">
                    {pairingCode}
                  </p>
                  <Button
                    variant="outline"
                    className="mt-4 rounded-full bg-card"
                    onClick={onCopy}
                  >
                    {copied ? <CheckIcon /> : <CopyIcon />}
                    {copied ? '¡Copiado!' : 'Copiar código'}
                  </Button>
                </div>
                <p
                  className="flex items-center justify-center gap-2 text-sm text-muted-foreground"
                  role="status"
                >
                  <Loader2Icon className="size-4 animate-spin" /> Esperando vinculación…
                </p>
                {errorEl}
                <div className="grid gap-2">
                  <Button
                    variant="secondary"
                    className="h-10 rounded-full"
                    onClick={onGenerateCode}
                    disabled={generating || locked}
                  >
                    Generar otro código
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-10 rounded-full"
                    onClick={onCancelPairing}
                    disabled={canceling}
                  >
                    Cancelar
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

function SubmitButton({
  loading,
  locked,
  children,
}: {
  loading?: boolean
  /** Bloqueado temporalmente por demasiados intentos (429). */
  locked?: boolean
  children: React.ReactNode
}) {
  return (
    <Button type="submit" className="h-11 w-full rounded-full" disabled={loading || locked}>
      {loading && <Loader2Icon className="animate-spin" />}
      {children}
    </Button>
  )
}
