/** Respuestas automáticas: a qué contactos se les contesta, cómo y a qué horas. */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusIcon, TriangleAlertIcon, UsersRoundIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { ContactPicker } from '@/components/ContactPicker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  AUTO_CONSENT,
  AUTO_LIMITS,
  describeSchedule,
  WEEK,
  type AutoContact,
  type AutoContactInput,
  type AutoState,
} from '@/lib/ai'
import * as api from '@/lib/api'
import { formatPhone } from '@/lib/format'
import { recipientKey } from '@/lib/recipients'
import { cn } from '@/lib/utils'
import { errorText, inRange } from './form'
import { ConsentDialog, Section } from './shared'

const KEY = ['ai', 'auto'] as const

export function AutoReplies({ aiEnabled }: { aiEnabled: boolean }) {
  const qc = useQueryClient()
  // Apagar la IA apaga también esto en el servidor: la clave incluye el estado para releerlo.
  const key = [...KEY, aiEnabled]
  const { data, isError, refetch } = useQuery({ queryKey: key, queryFn: api.getAutoState })
  if (isError) {
    return (
      <Section title="Respuestas automáticas">
        <div className="flex flex-wrap items-center gap-3 p-5 text-sm">
          <p className="flex-1">No se pudieron cargar.</p>
          <Button variant="secondary" className="rounded-full" onClick={() => void refetch()}>
            Reintentar
          </Button>
        </div>
      </Section>
    )
  }
  if (!data) return null
  return <Content state={data} aiEnabled={aiEnabled} apply={(s) => qc.setQueryData(key, s)} />
}

type Editing = { phone: string; isNew: boolean; value: AutoContactInput }

function Content({ state, aiEnabled, apply }: { state: AutoState; aiEnabled: boolean; apply: (s: AutoState) => void }) {
  const [consentOpen, setConsentOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [busy, setBusy] = useState(false)

  /** true si salió bien. */
  const run = async (fn: () => Promise<AutoState>, done?: string) => {
    setBusy(true)
    try {
      apply(await fn())
      if (done) toast.success(done)
      return true
    } catch (e) {
      toast.error(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  const change = async (on: boolean, consentVersion?: string) => {
    const ok = await run(
      () => api.setAutoEnabled(on, consentVersion),
      on ? 'Respuestas automáticas encendidas' : 'Respuestas automáticas apagadas',
    )
    if (ok) setConsentOpen(false)
  }

  return (
    <Section title="Respuestas automáticas">
      <div className="flex items-center gap-3 px-5 py-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-tile">
          <UsersRoundIcon className="size-4" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-medium">Contestar por ti a los contactos que elijas</p>
          <p className="text-sm text-muted-foreground">
            {aiEnabled
              ? `Respuestas con IA hoy: ${state.usedToday} de ${state.dailyLimit}`
              : 'Primero enciende el asistente IA.'}
          </p>
        </div>
        <Switch
          aria-label="Encender las respuestas automáticas"
          checked={state.enabled}
          disabled={busy || (!aiEnabled && !state.enabled)}
          onCheckedChange={(on) => (on && state.consentRequired ? setConsentOpen(true) : void change(on))}
        />
      </div>

      {!state.enabled && aiEnabled && state.contacts.length > 0 && (
        <p role="alert" className="flex gap-2 px-5 py-3 text-sm text-warning">
          <TriangleAlertIcon className="size-4 shrink-0" />
          Están apagadas: no se le contesta a nadie. Enciende el interruptor de arriba para empezar.
        </p>
      )}

      {state.enabled && state.usedToday >= state.dailyLimit && state.contacts.some((c) => c.mode === 'ai') && (
        <p role="alert" className="flex gap-2 px-5 py-3 text-sm text-warning">
          <TriangleAlertIcon className="size-4 shrink-0" />
          Llegaste al límite de hoy ({state.dailyLimit}): la IA ya no contesta a tus contactos. Puedes subirlo más abajo.
        </p>
      )}

      {state.contacts.map((c) => (
        <ContactRow
          key={c.phone}
          contact={c}
          busy={busy}
          onEdit={() => {
            const { phone, pausedUntil: _paused, ...value } = c
            setEditing({ phone, isNew: false, value })
          }}
          onResume={() => void run(() => api.resumeAutoContact(c.phone), 'Pausa quitada')}
        />
      ))}

      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <p className="flex-1 text-sm text-muted-foreground">
          {state.contacts.length === 0
            ? 'Aún no hay contactos. A quien no esté aquí nunca se le contesta.'
            : `${state.contacts.length} de ${state.maxContacts} contactos`}
        </p>
        <Button
          variant="secondary"
          className="rounded-full"
          disabled={busy || state.contacts.length >= state.maxContacts}
          onClick={() => setPickerOpen(true)}
        >
          <PlusIcon /> Agregar contacto
        </Button>
      </div>

      <Preferences state={state} busy={busy} save={(p) => void run(() => api.saveAutoPreferences(p), 'Ajustes guardados')} />

      <ConsentDialog
        title="Antes de encenderlas"
        description="Aquí se les escribe a otras personas en tu nombre."
        items={AUTO_CONSENT}
        accept="Lo entiendo y acepto usarlas bajo mi responsabilidad."
        open={consentOpen}
        onOpenChange={setConsentOpen}
        busy={busy}
        onAccept={() => void change(true, state.consentVersion)}
      />
      <ContactPicker
        contactsOnly
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        selected={new Set(state.contacts.map((c) => recipientKey({ type: 'contact', id: c.phone })))}
        onSelect={(r) =>
          setEditing({
            phone: r.id,
            isNew: true,
            value: { name: r.name.slice(0, AUTO_LIMITS.name), mode: 'away', text: '', enabled: true, schedule: null },
          })
        }
      />
      {editing && (
        <ContactEditor
          key={editing.phone}
          editing={editing}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (value) => {
            if (await run(() => api.saveAutoContact(editing.phone, value), state.enabled ? 'Contacto guardado' : 'Contacto guardado. Falta encender las respuestas automáticas')) setEditing(null)
          }}
          onDelete={async () => {
            if (await run(() => api.deleteAutoContact(editing.phone), 'Contacto quitado')) setEditing(null)
          }}
        />
      )}
    </Section>
  )
}

const isPaused = (c: AutoContact) => !!c.pausedUntil && new Date(c.pausedUntil) > new Date()

function ContactRow({
  contact: c,
  busy,
  onEdit,
  onResume,
}: {
  contact: AutoContact
  busy: boolean
  onEdit: () => void
  onResume: () => void
}) {
  const paused = c.enabled && isPaused(c)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3">
      <button type="button" className="min-w-0 flex-1 text-left" onClick={onEdit} aria-label={`Editar ${c.name}`}>
        <span className="block truncate text-sm font-medium">{c.name}</span>
        <span className="block text-sm text-muted-foreground">
          {c.mode === 'ai' ? 'Responde la IA' : 'Aviso fijo'} · {describeSchedule(c.schedule)}
        </span>
      </button>
      {!c.enabled && <span className="rounded-full bg-tile px-3 py-1 text-xs font-medium">Desactivado</span>}
      {paused && (
        <>
          <span className="rounded-full bg-tile px-3 py-1 text-xs font-medium">
            En pausa hasta las {new Date(c.pausedUntil!).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
          </span>
          <Button variant="secondary" size="sm" className="rounded-full" disabled={busy} onClick={onResume}>
            Reanudar
          </Button>
        </>
      )}
    </div>
  )
}

function ContactEditor({
  editing: { phone, isNew, value: initial },
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  editing: Editing
  busy: boolean
  onClose: () => void
  onSave: (v: AutoContactInput) => void
  onDelete: () => void
}) {
  const [v, setV] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const set = (p: Partial<AutoContactInput>) => setV((x) => ({ ...x, ...p }))
  const id = useId()
  const max = AUTO_LIMITS[v.mode]

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const text = v.text.trim()
    const problem = !v.name.trim()
      ? 'Escribe un nombre.'
      : !text
        ? v.mode === 'ai'
          ? 'Escribe la información para la IA.'
          : 'Escribe el aviso.'
        : text.length > max
          ? `El texto admite hasta ${max} caracteres.`
          : v.schedule && v.schedule.days.length === 0
            ? 'Elige al menos un día.'
            : v.schedule && (!v.schedule.from || !v.schedule.to || v.schedule.from === v.schedule.to)
              ? 'Revisa las horas: deben ser distintas.'
              : null
    setError(problem)
    if (!problem) onSave({ ...v, name: v.name.trim(), text })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isNew ? 'Agregar contacto' : 'Editar contacto'}</DialogTitle>
          <DialogDescription>{formatPhone(phone)}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-name`}>Nombre</Label>
            <Input id={`${id}-name`} value={v.name} maxLength={AUTO_LIMITS.name} onChange={(e) => set({ name: e.target.value })} />
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-sm font-medium">Cómo responder</legend>
            {(
              [
                ['away', 'Aviso fijo', 'Cuando te escriba, recibe siempre el mismo texto, sin IA. No se repite a la misma persona en 4 horas.'],
                ['ai', 'Con IA', 'La IA conversa usando solo la información que escribas aquí.'],
              ] as const
            ).map(([mode, title, hint]) => (
              <label key={mode} className="flex cursor-pointer gap-2.5 rounded-2xl p-3 ring-1 ring-border has-checked:bg-tile">
                <input
                  type="radio"
                  name={`${id}-mode`}
                  className="mt-0.5 size-4 accent-primary"
                  checked={v.mode === mode}
                  onChange={() => set({ mode })}
                />
                <span>
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-sm text-muted-foreground">{hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <div className="space-y-1.5">
            <Label htmlFor={`${id}-text`}>{v.mode === 'ai' ? 'Información para la IA' : 'Aviso'}</Label>
            <Textarea
              id={`${id}-text`}
              rows={5}
              value={v.text}
              maxLength={max}
              onChange={(e) => set({ text: e.target.value })}
              placeholder={
                v.mode === 'ai'
                  ? 'Ejemplo: vendo tortas por encargo, con 2 días de anticipación. Atiendo de lunes a sábado.'
                  : 'Ejemplo: Hola, ahora no puedo responder. Te escribo mañana.'
              }
            />
            {v.mode === 'ai' && (
              <p className="text-xs text-muted-foreground">
                Este contacto podría llegar a leerlo: no escribas nada que no le dirías.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <Row label="Solo en un horario" checked={!!v.schedule} onChange={(on) => set({ schedule: on ? { days: [1, 2, 3, 4, 5], from: '18:00', to: '08:00' } : null })} />
            {v.schedule && <ScheduleFields value={v.schedule} onChange={(schedule) => set({ schedule })} />}
          </div>
          <Row label="Activado" checked={v.enabled} onChange={(enabled) => set({ enabled })} />

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            {!isNew && (
              <Button type="button" variant="destructive" className="rounded-full" disabled={busy} onClick={onDelete}>
                Quitar contacto
              </Button>
            )}
            <Button type="submit" className="rounded-full" disabled={busy}>
              Guardar contacto
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Row({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex-1 text-sm font-medium" aria-hidden>
        {label}
      </span>
      <Switch aria-label={label} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

type Schedule = NonNullable<AutoContactInput['schedule']>

function ScheduleFields({ value, onChange }: { value: Schedule; onChange: (s: Schedule) => void }) {
  const id = useId()
  const toggle = (d: number) =>
    onChange({ ...value, days: value.days.includes(d) ? value.days.filter((x) => x !== d) : [...value.days, d] })
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Días" className="flex flex-wrap gap-1.5">
        {WEEK.map(([d, short, long]) => {
          const on = value.days.includes(d)
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              aria-label={long}
              onClick={() => toggle(d)}
              className={cn(
                'size-10 rounded-full text-sm font-medium ring-1 ring-border',
                on ? 'bg-primary text-primary-foreground' : 'bg-card',
              )}
            >
              {short}
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ['from', 'Desde'],
            ['to', 'Hasta'],
          ] as const
        ).map(([k, label]) => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`${id}-${k}`}>{label}</Label>
            <Input id={`${id}-${k}`} type="time" value={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      {value.from > value.to && value.to && (
        <p className="text-xs text-muted-foreground">Termina al día siguiente, a las {value.to}.</p>
      )}
    </div>
  )
}

function Preferences({
  state,
  busy,
  save,
}: {
  state: AutoState
  busy: boolean
  save: (p: { pauseMinutes: number; dailyLimit: number }) => void
}) {
  const [pause, setPause] = useState(String(state.pauseMinutes))
  const [daily, setDaily] = useState(String(state.dailyLimit))
  const id = useId()
  const pauseOk = inRange(pause, AUTO_LIMITS.pauseMax, AUTO_LIMITS.pauseMin)
  const dailyOk = inRange(daily, AUTO_LIMITS.daily)
  return (
    <form
      className="space-y-4 p-5"
      onSubmit={(e) => {
        e.preventDefault()
        save({ pauseMinutes: Number(pause), dailyLimit: Number(daily) })
      }}
    >
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-p`}>Si respondo yo, pausar (minutos)</Label>
          <Input id={`${id}-p`} inputMode="numeric" value={pause} aria-invalid={!pauseOk} onChange={(e) => setPause(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-d`}>Máximo de respuestas con IA al día (1 a {AUTO_LIMITS.daily})</Label>
          <Input id={`${id}-d`} inputMode="numeric" value={daily} aria-invalid={!dailyOk} onChange={(e) => setDaily(e.target.value)} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        El máximo suma las respuestas a todos los contactos. Al llegar, la IA se calla hasta el día siguiente.
      </p>
      <Button type="submit" variant="secondary" className="rounded-full" disabled={busy || !pauseOk || !dailyOk}>
        Guardar ajustes
      </Button>
    </form>
  )
}
