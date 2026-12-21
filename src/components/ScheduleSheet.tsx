import {
  CalendarIcon,
  ChevronRightIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'
import { es } from 'react-day-picker/locale'
import { toast } from 'sonner'
import { ContactPicker } from '@/components/ContactPicker'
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
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { formatLongDate, formatPhone, initials, WEEKDAY_INITIAL, WEEKDAY_LONG } from '@/lib/format'
import { LIMITS } from '@/lib/limits'
import { useDeleteSchedule, useSaveSchedule } from '@/lib/queries'
import {
  buildInput,
  emptyForm,
  formFromSchedule,
  newSlotId,
  REPEAT_OPTIONS,
  startOfLocalDay,
  type ScheduleForm,
} from '@/lib/schedule'
import { REPEAT_LABELS, type RepeatType, type Schedule } from '@/lib/types'
import { cn } from '@/lib/utils'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Recordatorio a editar; null = crear uno nuevo. */
  schedule: Schedule | null
}

export function ScheduleSheet({ open, onOpenChange, schedule }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 bg-panel p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="border-b border-border px-6 py-5">
          <SheetTitle className="text-lg">
            {schedule ? 'Editar recordatorio' : 'Nuevo recordatorio'}
          </SheetTitle>
          <SheetDescription>
            El mensaje se enviará por WhatsApp a la hora indicada, aunque cierres esta página.
          </SheetDescription>
        </SheetHeader>
        <ScheduleFormView
          key={schedule?.id ?? 'new'}
          schedule={schedule}
          onDone={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  )
}

function ScheduleFormView({ schedule, onDone }: { schedule: Schedule | null; onDone: () => void }) {
  const [form, setForm] = useState<ScheduleForm>(() =>
    schedule ? formFromSchedule(schedule) : emptyForm(),
  )
  const [error, setError] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [dateOpen, setDateOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [today] = useState(() => startOfLocalDay(new Date()))
  const save = useSaveSchedule()
  const remove = useDeleteSchedule()

  const patch = (p: Partial<ScheduleForm>) => setForm((f) => ({ ...f, ...p }))

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const result = buildInput(form)
    if ('error' in result) {
      setError(result.error)
      return
    }
    setError(null)
    save.mutate(
      { id: schedule?.id, input: result.input },
      {
        onSuccess: onDone,
        onError: (err) => {
          setError(err.message || 'No se pudo guardar el recordatorio.')
          toast.error('No se pudo guardar el recordatorio.')
        },
      },
    )
  }

  return (
    <>
      <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          <Field label="Título" htmlFor="title">
            <Input
              id="title"
              value={form.title}
              onChange={(e) => patch({ title: e.target.value })}
              placeholder="Recordar medicina"
              maxLength={LIMITS.title}
              className="h-10 bg-card"
              autoFocus
            />
          </Field>

          <Field label="Mensaje" htmlFor="message">
            <Textarea
              id="message"
              value={form.message}
              onChange={(e) => patch({ message: e.target.value })}
              placeholder="Hola, recuerda tomar tu medicina."
              maxLength={LIMITS.message}
              className="min-h-24 bg-card"
            />
          </Field>

          <Field label="Destinatario">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="flex h-14 w-full items-center gap-3 rounded-2xl bg-card px-3 text-left ring-1 ring-border transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-tile text-xs font-semibold">
                {form.contactNumber ? initials(form.contactName || form.contactNumber) : '+'}
              </span>
              <span className="min-w-0 flex-1">
                {form.contactNumber ? (
                  <>
                    <span className="block truncate text-sm font-medium">
                      {form.contactName || formatPhone(form.contactNumber)}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatPhone(form.contactNumber)}
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">Elegir contacto</span>
                )}
              </span>
              <ChevronRightIcon className="size-4 text-muted-foreground" />
            </button>
          </Field>

          <Field label="Fecha">
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 w-full justify-start gap-2 bg-card font-normal"
                  />
                }
              >
                <CalendarIcon className="text-muted-foreground" />
                <span className="first-letter:uppercase">{formatLongDate(form.date)}</span>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-0">
                <Calendar
                  mode="single"
                  locale={es}
                  selected={form.date}
                  defaultMonth={form.date}
                  disabled={{ before: today }}
                  onSelect={(d) => {
                    if (d) {
                      patch({ date: d })
                      setDateOpen(false)
                    }
                  }}
                />
              </PopoverContent>
            </Popover>
            {form.repeatType !== 'once' && (
              <p className="text-xs text-muted-foreground">
                Es el día de inicio; el patrón de repetición se calcula desde aquí.
              </p>
            )}
          </Field>

          <section className="space-y-3" aria-labelledby="times-label">
            <div className="flex items-center justify-between gap-3">
              <Label id="times-label">Horas</Label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                Mismo mensaje en todas
                <Switch
                  checked={form.sameMessage}
                  onCheckedChange={(v) => patch({ sameMessage: v })}
                />
              </label>
            </div>
            {form.times.map((slot, i) => (
              <div key={slot.id} className="space-y-2">
                <div className="flex items-center gap-2">
                  <Input
                    type="time"
                    required
                    value={slot.time}
                    aria-label={`Hora ${i + 1}`}
                    onChange={(e) =>
                      patch({
                        times: form.times.map((t) =>
                          t.id === slot.id ? { ...t, time: e.target.value } : t,
                        ),
                      })
                    }
                    className="h-10 w-40 bg-card tabular-nums"
                  />
                  {form.times.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar hora ${i + 1}`}
                      onClick={() => patch({ times: form.times.filter((t) => t.id !== slot.id) })}
                    >
                      <XIcon />
                    </Button>
                  )}
                </div>
                {!form.sameMessage && (
                  <Textarea
                    value={slot.message}
                    aria-label={`Mensaje de la hora ${i + 1}`}
                    placeholder="Mensaje para esta hora (vacío = usa el mensaje principal)"
                    onChange={(e) =>
                      patch({
                        times: form.times.map((t) =>
                          t.id === slot.id ? { ...t, message: e.target.value } : t,
                        ),
                      })
                    }
                    maxLength={LIMITS.message}
                    className="min-h-16 bg-card"
                  />
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="h-10 w-full border-dashed bg-transparent"
              disabled={form.times.length >= LIMITS.times}
              onClick={() => {
                const last = form.times[form.times.length - 1]?.time ?? '09:00'
                const [h, m] = last.split(':').map(Number)
                const next = `${String((h + 1) % 24).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`
                patch({ times: [...form.times, { id: newSlotId(), time: next, message: '' }] })
              }}
            >
              <PlusIcon /> Añadir hora
            </Button>
          </section>

          <Field label="Repetición">
            <div className="flex flex-wrap gap-2">
              {REPEAT_OPTIONS.map((opt: RepeatType) => (
                <Chip
                  key={opt}
                  active={form.repeatType === opt}
                  onClick={() => patch({ repeatType: opt })}
                >
                  {REPEAT_LABELS[opt]}
                </Chip>
              ))}
            </div>
          </Field>

          {form.repeatType === 'custom' && (
            <Field label="Días de la semana">
              <div className="flex flex-wrap gap-2">
                {WEEKDAY_INITIAL.map((initial, d) => {
                  const active = form.weekDays.includes(d)
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={active}
                      aria-label={WEEKDAY_LONG[d]}
                      onClick={() =>
                        patch({
                          weekDays: active
                            ? form.weekDays.filter((x) => x !== d)
                            : [...form.weekDays, d].sort(),
                        })
                      }
                      className={cn(
                        'size-10 rounded-full text-sm font-semibold ring-1 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        active
                          ? 'bg-primary text-primary-foreground ring-primary'
                          : 'bg-card ring-border hover:bg-muted',
                      )}
                    >
                      {initial}
                    </button>
                  )
                })}
              </div>
            </Field>
          )}

          {form.repeatType !== 'once' && (
            <section className="space-y-3" aria-labelledby="variants-label">
              <div>
                <Label id="variants-label">Variantes del mensaje (opcional)</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Al repetirse, se alterna entre el mensaje principal y estas variantes para que no
                  se envíe siempre el mismo texto.
                </p>
              </div>
              {form.variants.map((v, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Textarea
                    value={v}
                    aria-label={`Variante ${i + 1}`}
                    placeholder={`Variante ${i + 1}`}
                    onChange={(e) =>
                      patch({ variants: form.variants.map((x, idx) => (idx === i ? e.target.value : x)) })
                    }
                    maxLength={LIMITS.message}
                    className="min-h-12 bg-card"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar variante ${i + 1}`}
                    onClick={() => patch({ variants: form.variants.filter((_, idx) => idx !== i) })}
                  >
                    <XIcon />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full border-dashed bg-transparent"
                disabled={form.variants.length >= LIMITS.variants}
                onClick={() => patch({ variants: [...form.variants, ''] })}
              >
                <PlusIcon /> Añadir variante
              </Button>
            </section>
          )}

          <label className="flex items-center justify-between gap-4 rounded-2xl bg-card px-4 py-3.5 ring-1 ring-border">
            <span>
              <span className="block text-sm font-medium">Activo</span>
              <span className="block text-xs text-muted-foreground">
                Si lo desactivas, se guarda pero no se envía.
              </span>
            </span>
            <Switch checked={form.enabled} onCheckedChange={(v) => patch({ enabled: v })} />
          </label>
        </div>

        <footer className="space-y-3 border-t border-border bg-panel px-6 py-4">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex items-center gap-2">
            {schedule && (
              <Button
                type="button"
                variant="destructive"
                className="h-10 rounded-full"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2Icon /> Eliminar
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              className="ml-auto h-10 rounded-full"
              onClick={onDone}
            >
              Cancelar
            </Button>
            <Button type="submit" className="h-10 rounded-full px-5" disabled={save.isPending}>
              {save.isPending ? 'Guardando…' : schedule ? 'Guardar cambios' : 'Crear recordatorio'}
            </Button>
          </div>
        </footer>
      </form>

      <ContactPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={(name, number) => patch({ contactName: name, contactNumber: number })}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este recordatorio?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará «{schedule?.title}» y dejará de enviarse. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => schedule && remove.mutate(schedule.id, { onSuccess: onDone })}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  )
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-full px-4 py-2 text-sm font-medium ring-1 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        active
          ? 'bg-primary text-primary-foreground ring-primary'
          : 'bg-card ring-border hover:bg-muted',
      )}
    >
      {children}
    </button>
  )
}
