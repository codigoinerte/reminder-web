import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon, SparklesIcon, TriangleAlertIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { PasswordInput } from '@/components/PasswordInput'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  AI_COMMANDS,
  AI_CONSENT,
  AI_LIMITS,
  AI_PROVIDERS,
  type AiProviderId,
  type AiState,
} from '@/lib/ai'
import * as api from '@/lib/api'

const KEY = ['ai'] as const
const errorText = (e: unknown) =>
  e instanceof api.ApiError && e.status !== 0 ? e.message : 'No se pudo conectar. Inténtalo de nuevo.'

export function AssistantPage() {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: KEY, queryFn: api.getAiState })

  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-[2rem] bg-panel p-5 ring-1 ring-border md:p-8">
      <div className="mx-auto max-w-2xl space-y-8">
        {isPending ? (
          <div role="status" aria-label="Cargando" className="grid place-items-center py-20">
            <Loader2Icon className="size-7 animate-spin text-muted-foreground" />
          </div>
        ) : isError ? (
          <Empty title="No se pudo cargar el asistente">
            <Button variant="secondary" className="rounded-full" onClick={() => void refetch()}>
              Reintentar
            </Button>
          </Empty>
        ) : data === null ? (
          <Empty title="El asistente IA no está activado en este servidor" />
        ) : (
          <Panel state={data} />
        )}
      </div>
    </div>
  )
}

function Panel({ state }: { state: AiState }) {
  const qc = useQueryClient()
  // Sin useMutation: guardaría sus argumentos (la API key) en la caché de React Query.
  const apply = (next: AiState) => qc.setQueryData(KEY, next)

  return (
    <>
      <EnableCard state={state} apply={apply} />
      <Section title="Proveedores">
        {AI_PROVIDERS.map((p) => (
          <ProviderForm key={p.id} info={p} state={state} apply={apply} />
        ))}
      </Section>
      <Preferences state={state} apply={apply} />
      <Section title="Comandos en tu propio chat de WhatsApp">
        <dl className="space-y-2 p-5 text-sm">
          {AI_COMMANDS.map(([command, text]) => (
            <div key={command} className="flex flex-wrap gap-x-3">
              <dt className="font-mono font-medium">{command}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
          <p className="pt-2 text-muted-foreground">
            El chat con la IA se cierra solo tras 30 minutos sin actividad y la conversación se borra.
          </p>
        </dl>
      </Section>
    </>
  )
}

type CardProps = { state: AiState; apply: (s: AiState) => void }

function EnableCard({ state, apply }: CardProps) {
  const [consentOpen, setConsentOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const change = async (enabled: boolean, consentVersion?: string) => {
    setBusy(true)
    try {
      apply(await api.setAiEnabled(enabled, consentVersion))
      setConsentOpen(false)
      toast.success(enabled ? 'Asistente encendido' : 'Asistente apagado')
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="Asistente IA">
      <div className="flex items-center gap-3 px-5 py-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-tile">
          <SparklesIcon className="size-4" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-medium">Responder en tu propio chat</p>
          <p className="text-sm text-muted-foreground">
            {state.provider
              ? `Consultas: ${state.usage.hour} de ${state.hourlyLimit} esta hora, ${state.usage.day} de ${state.dailyLimit} hoy`
              : 'Primero configura un proveedor.'}
          </p>
        </div>
        <Switch
          aria-label="Encender el asistente IA"
          checked={state.enabled}
          disabled={busy || (!state.enabled && !state.provider)}
          onCheckedChange={(on) => (on && state.consentRequired ? setConsentOpen(true) : void change(on))}
        />
      </div>
      {state.enabled && !state.webhookOk && (
        <p role="alert" className="flex gap-2 px-5 py-3 text-sm text-warning">
          <TriangleAlertIcon className="size-4 shrink-0" />
          Todavía no se pudo conectar con tu WhatsApp. Se reintenta solo cada 10 minutos.
        </p>
      )}
      {state.enabled && !state.provider && (
        <p role="alert" className="flex gap-2 px-5 py-3 text-sm text-warning">
          <TriangleAlertIcon className="size-4 shrink-0" />
          No hay un proveedor en uso: la IA no puede responder.
        </p>
      )}
      <ConsentDialog
        open={consentOpen}
        onOpenChange={setConsentOpen}
        busy={busy}
        onAccept={() => void change(true, state.consentVersion)}
      />
    </Section>
  )
}

function ConsentDialog({
  open,
  onOpenChange,
  busy,
  onAccept,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  busy: boolean
  onAccept: () => void
}) {
  const [checked, setChecked] = useState(false)
  const id = useId()
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setChecked(false)
        onOpenChange(o)
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Antes de encender la IA</DialogTitle>
          <DialogDescription>Lee qué pasa con tus mensajes.</DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {AI_CONSENT.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <div className="flex items-start gap-2.5 text-sm">
          <input
            id={id}
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <label htmlFor={id}>Lo entiendo y acepto usar la IA bajo mi responsabilidad.</label>
        </div>
        <DialogFooter>
          <Button className="rounded-full" disabled={!checked || busy} onClick={onAccept}>
            Aceptar y encender
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ProviderForm({ info, state, apply }: CardProps & { info: (typeof AI_PROVIDERS)[number] }) {
  const saved = state.providers.find((p) => p.provider === info.id)
  const active = state.provider === info.id
  const [open, setOpen] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(saved?.model ?? (info.id === 'openrouter' ? 'openrouter/auto' : ''))
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const id = useId()

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name)
    try {
      await fn()
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const save = () =>
    run('save', async () => {
      apply(await api.saveAiProvider(info.id, { model: model.trim(), ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}) }))
      setApiKey('') // la clave no se queda en la pantalla ni en memoria
      toast.success(`${info.name} guardado`)
    })

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-16 w-full items-center gap-3 px-5 py-3 text-left"
      >
        <span className="flex-1">
          <span className="block text-sm font-medium">{info.name}</span>
          <span className="block text-sm break-all text-muted-foreground">
            {saved ? `Clave ••••${saved.last4} · ${saved.model}` : 'Sin configurar'}
          </span>
        </span>
        {active && (
          <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">En uso</span>
        )}
      </button>

      {open && (
        <form
          className="space-y-4 px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-key`}>API key de {info.name}</Label>
            <PasswordInput
              id={`${id}-key`}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              maxLength={AI_LIMITS.apiKey}
              autoComplete="off"
              spellCheck={false}
              placeholder={saved ? `Guardada (termina en ${saved.last4})` : 'Pega tu clave'}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-model`}>Modelo</Label>
            <Input
              id={`${id}-model`}
              list={`${id}-models`}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              maxLength={AI_LIMITS.model}
              autoComplete="off"
              spellCheck={false}
            />
            <datalist id={`${id}-models`}>
              {models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            <p className="text-xs text-muted-foreground">{info.hint}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              className="rounded-full"
              disabled={!!busy || !model.trim() || (!saved && !apiKey.trim())}
            >
              Guardar
            </Button>
            {/* Se puede guardar la clave con un modelo provisional y elegir después de la lista. */}
            {saved && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  className="rounded-full"
                  disabled={!!busy}
                  onClick={() =>
                    void run('models', async () => {
                      const list = (await api.listAiModels(info.id)).models
                      setModels(list)
                      toast.success(`${list.length} modelos disponibles: escribe en el campo Modelo para filtrarlos`)
                    })
                  }
                >
                  {busy === 'models' ? 'Buscando…' : 'Ver modelos'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="rounded-full"
                  disabled={!!busy}
                  onClick={() =>
                    void run('test', async () => {
                      await api.testAiProvider(info.id)
                      toast.success('La conexión funciona')
                    })
                  }
                >
                  {busy === 'test' ? 'Probando…' : 'Probar conexión'}
                </Button>
                {!active && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="rounded-full"
                    disabled={!!busy}
                    onClick={() => void run('use', async () => apply(await api.setAiActive(info.id as AiProviderId)))}
                  >
                    Usar este
                  </Button>
                )}
                <Button
                  type="button"
                  variant="destructive"
                  className="rounded-full"
                  disabled={!!busy}
                  onClick={() =>
                    void run('delete', async () => {
                      apply(await api.deleteAiProvider(info.id))
                      toast.success('Clave eliminada')
                    })
                  }
                >
                  Eliminar clave
                </Button>
              </>
            )}
          </div>
        </form>
      )}
    </div>
  )
}

const inRange = (v: string, max: number) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= max

function Preferences({ state, apply }: CardProps) {
  const [instructions, setInstructions] = useState(state.instructions)
  const [hourly, setHourly] = useState(String(state.hourlyLimit))
  const [daily, setDaily] = useState(String(state.dailyLimit))
  const [busy, setBusy] = useState(false)
  const id = useId()
  const hourlyOk = inRange(hourly, AI_LIMITS.hourly)
  const dailyOk = inRange(daily, AI_LIMITS.daily)

  const save = async () => {
    setBusy(true)
    try {
      apply(await api.saveAiPreferences({ instructions, hourlyLimit: Number(hourly), dailyLimit: Number(daily) }))
      toast.success('Preferencias guardadas')
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="Preferencias">
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-i`}>Instrucciones para la IA</Label>
          <Textarea
            id={`${id}-i`}
            rows={4}
            value={instructions}
            maxLength={AI_LIMITS.instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Ejemplo: responde corto y con ejemplos de Perú."
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-h`}>Consultas por hora (1 a {AI_LIMITS.hourly})</Label>
            <Input
              id={`${id}-h`}
              inputMode="numeric"
              value={hourly}
              aria-invalid={!hourlyOk}
              onChange={(e) => setHourly(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-d`}>Consultas por día (1 a {AI_LIMITS.daily})</Label>
            <Input
              id={`${id}-d`}
              inputMode="numeric"
              value={daily}
              aria-invalid={!dailyOk}
              onChange={(e) => setDaily(e.target.value)}
            />
          </div>
        </div>
        <Button type="submit" className="rounded-full" disabled={busy || !hourlyOk || !dailyOk}>
          Guardar preferencias
        </Button>
      </form>
    </Section>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h2 className="px-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{title}</h2>
      <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card ring-1 ring-border">{children}</div>
    </section>
  )
}

function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-4 py-20 text-center">
      <SparklesIcon className="size-8 text-muted-foreground" />
      <p className="font-medium">{title}</p>
      {children}
    </div>
  )
}
