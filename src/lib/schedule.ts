/**
 * Lógica de recordatorios en el cliente:
 *  - cálculo de ocurrencias (espejo de `computeNextRun` del backend) para
 *    filtrar "Hoy/Próximos" y mostrar el próximo envío;
 *  - conversión formulario <-> payload.
 *
 * ZONA HORARIA: el backend interpreta hour/minute, el día de la semana y el día
 * del mes de forma UTC. El formulario trabaja en hora LOCAL y aquí se traduce,
 * compensando el desfase de día (p. ej. en Lima, 8:00 PM = 01:00 UTC del día
 * siguiente) para que "lunes" siga siendo lunes.
 */
import { formatTime, isSameDay, pad2 } from './format'
import { LIMITS } from './limits'
import { recipientKey, recipientsOf, toInput } from './recipients'
import type {
  Recipient,
  RepeatType,
  Schedule,
  ScheduleInput,
  ScheduleStatus,
} from './types'

const DAY_MS = 86_400_000

export const REPEAT_OPTIONS: RepeatType[] = [
  'once',
  'daily',
  'weekly',
  'monthly',
  'custom',
]

export const STATUS_META: Record<
  ScheduleStatus,
  { label: string; tone: 'accent' | 'success' | 'danger' | 'muted' }
> = {
  scheduled: { label: 'Programado', tone: 'accent' },
  sent: { label: 'Enviado', tone: 'success' },
  failed: { label: 'Falló', tone: 'danger' },
  disabled: { label: 'Pausado', tone: 'muted' },
}

// ---------------------------------------------------------------------------
// Ocurrencias
// ---------------------------------------------------------------------------

export function atUtc(base: Date, hour: number, minute: number): Date {
  const d = new Date(base)
  d.setUTCHours(hour, minute, 0, 0)
  return d
}

function dayMatches(
  s: Pick<Schedule, 'repeatType' | 'weekDays' | 'scheduleDate'>,
  day: Date,
): boolean {
  const anchor = new Date(s.scheduleDate)
  switch (s.repeatType) {
    case 'daily':
      return true
    case 'weekly':
      return day.getUTCDay() === anchor.getUTCDay()
    case 'monthly':
      return day.getUTCDate() === anchor.getUTCDate()
    case 'custom':
      return s.weekDays.length === 0 || s.weekDays.includes(day.getUTCDay())
    default:
      return false
  }
}

/** Instantes de envío dentro de [from, to), ordenados. */
export function occurrencesBetween(s: Schedule, from: Date, to: Date): Date[] {
  const out: Date[] = []
  const anchor = new Date(s.scheduleDate)
  for (const t of s.times) {
    if (s.repeatType === 'once') {
      const c = atUtc(anchor, t.hour, t.minute)
      if (c.getTime() >= from.getTime() && c.getTime() < to.getTime()) out.push(c)
      continue
    }
    const day = new Date(from)
    day.setUTCHours(0, 0, 0, 0)
    day.setUTCDate(day.getUTCDate() - 1)
    while (day.getTime() < to.getTime()) {
      if (dayMatches(s, day)) {
        const c = atUtc(day, t.hour, t.minute)
        if (c.getTime() >= from.getTime() && c.getTime() < to.getTime()) out.push(c)
      }
      day.setUTCDate(day.getUTCDate() + 1)
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime())
}

/** Próximo envío posterior a `after`, o null (p. ej. un 'once' ya pasado). */
export function nextOccurrence(s: Schedule, after: Date = new Date()): Date | null {
  const anchor = new Date(s.scheduleDate)
  let best: Date | null = null
  for (const t of s.times) {
    let cand: Date | null = null
    if (s.repeatType === 'once') {
      const c = atUtc(anchor, t.hour, t.minute)
      if (c.getTime() > after.getTime()) cand = c
    } else {
      const day = new Date(after)
      day.setUTCHours(0, 0, 0, 0)
      for (let i = 0; i < 400; i++) {
        if (dayMatches(s, day)) {
          const c = atUtc(day, t.hour, t.minute)
          if (c.getTime() > after.getTime()) {
            cand = c
            break
          }
        }
        day.setUTCDate(day.getUTCDate() + 1)
      }
    }
    if (cand && (!best || cand.getTime() < best.getTime())) best = cand
  }
  return best
}

export function startOfLocalDay(d: Date): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export type ScheduleTab = 'today' | 'upcoming' | 'all' | 'paused'

export type DecoratedSchedule = {
  schedule: Schedule
  next: Date | null
  today: Date[]
}

/** Calcula una sola vez por recordatorio lo que necesitan los filtros y la card. */
export function decorate(schedules: Schedule[], now: Date = new Date()): DecoratedSchedule[] {
  const from = startOfLocalDay(now)
  const to = new Date(from)
  to.setDate(to.getDate() + 1)
  return schedules.map((schedule) => ({
    schedule,
    next: nextOccurrence(schedule, now),
    today: occurrencesBetween(schedule, from, to),
  }))
}

const byNext = (a: DecoratedSchedule, b: DecoratedSchedule) => {
  if (a.next && b.next) return a.next.getTime() - b.next.getTime()
  if (a.next) return -1
  if (b.next) return 1
  return b.schedule.createdAt.localeCompare(a.schedule.createdAt)
}

export function filterByTab(items: DecoratedSchedule[], tab: ScheduleTab): DecoratedSchedule[] {
  switch (tab) {
    case 'today':
      return items
        .filter((i) => i.today.length > 0)
        .sort((a, b) => a.today[0].getTime() - b.today[0].getTime())
    case 'upcoming':
      return items.filter((i) => i.schedule.enabled && i.next).sort(byNext)
    case 'paused':
      return items.filter((i) => !i.schedule.enabled).sort(byNext)
    default:
      return [...items].sort(byNext)
  }
}

/** "Hoy · 09:00 PM", "Mañana · …", "lun, 22 dic · …". */
export function describeNext(next: Date | null): string {
  if (!next) return '—'
  const now = new Date()
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  const day = isSameDay(next, now)
    ? 'Hoy'
    : isSameDay(next, tomorrow)
      ? 'Mañana'
      : next.toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' })
  return `${day} · ${formatTime(next)}`
}

// ---------------------------------------------------------------------------
// Formulario <-> payload
// ---------------------------------------------------------------------------

export type TimeSlotForm = {
  id: string
  /** "HH:mm" en hora local (formato de <input type="time">). */
  time: string
  message: string
}

export type ScheduleForm = {
  title: string
  message: string
  /** Personas y grupos a los que se envía (≥1, hasta el máximo del servidor). */
  recipients: Recipient[]
  /** Día local elegido (medianoche local). */
  date: Date
  times: TimeSlotForm[]
  repeatType: RepeatType
  /** Días de semana en LOCAL (0=domingo). Solo para 'custom'. */
  weekDays: number[]
  sameMessage: boolean
  variants: string[]
  enabled: boolean
}

let slotSeq = 0
export const newSlotId = () => `slot-${Date.now()}-${slotSeq++}`

export function emptyForm(): ScheduleForm {
  const d = new Date()
  d.setMinutes(d.getMinutes() + 30)
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0)
  return {
    title: '',
    message: '',
    recipients: [],
    date: startOfLocalDay(d),
    times: [{ id: newSlotId(), time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`, message: '' }],
    repeatType: 'once',
    weekDays: [],
    sameMessage: true,
    variants: [],
    enabled: true,
  }
}

/** Número de día absoluto (para comparar fecha UTC vs. fecha local). */
const utcDayNum = (d: Date) => Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / DAY_MS)
const localDayNum = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS)
/** Días que la fecha UTC de este instante se adelanta (+1) o atrasa (-1) respecto a la local. */
const utcDayShift = (d: Date) => utcDayNum(d) - localDayNum(d)

/** Días de la semana del recordatorio en hora LOCAL (el servidor los guarda en UTC). */
export function localWeekDays(s: Schedule): number[] {
  const first = [...s.times].sort((a, b) => a.sortOrder - b.sortOrder)[0]
  const shift = first ? utcDayShift(atUtc(new Date(s.scheduleDate), first.hour, first.minute)) : 0
  return s.weekDays.map((d) => (((d - shift) % 7) + 7) % 7).sort()
}

export function formFromSchedule(s: Schedule): ScheduleForm {
  const anchor = new Date(s.scheduleDate)
  const times = [...s.times].sort((a, b) => a.sortOrder - b.sortOrder)
  const instants = times.map((t) => atUtc(anchor, t.hour, t.minute))
  const first = instants[0] ?? anchor
  return {
    title: s.title,
    message: s.message,
    recipients: recipientsOf(s).map((r) => ({ ...r })),
    date: startOfLocalDay(first),
    times: times.map((t, i) => ({
      id: t.id,
      time: `${pad2(instants[i].getHours())}:${pad2(instants[i].getMinutes())}`,
      message: t.message ?? '',
    })),
    repeatType: s.repeatType,
    weekDays: localWeekDays(s),
    sameMessage: s.sameMessage,
    variants: [...s.messageVariants],
    enabled: s.enabled,
  }
}

function localInstant(date: Date, time: string): Date {
  const [h, m] = time.split(':').map(Number)
  const d = new Date(date)
  d.setHours(h, m, 0, 0)
  return d
}

export function validTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
}

export function buildInput(
  f: ScheduleForm,
  maxRecipients: number = LIMITS.recipients,
): { input: ScheduleInput } | { error: string } {
  if (!f.title.trim()) return { error: 'El título es obligatorio.' }
  if (!f.message.trim()) return { error: 'El mensaje es obligatorio.' }
  if (f.title.trim().length > LIMITS.title) {
    return { error: `El título admite hasta ${LIMITS.title} caracteres.` }
  }
  const texts = [f.message, ...f.variants, ...(f.sameMessage ? [] : f.times.map((t) => t.message))]
  if (texts.some((t) => t.trim().length > LIMITS.message)) {
    return { error: `Cada mensaje admite hasta ${LIMITS.message} caracteres.` }
  }
  if (f.times.length > LIMITS.times) {
    return { error: `Máximo ${LIMITS.times} horas por recordatorio.` }
  }
  if (f.variants.filter((v) => v.trim()).length > LIMITS.variants) {
    return { error: `Máximo ${LIMITS.variants} variantes del mensaje.` }
  }
  if (f.recipients.length === 0) return { error: 'Elige al menos un destinatario.' }
  if (f.recipients.length > maxRecipients) {
    return { error: `Máximo ${maxRecipients} destinatarios por recordatorio.` }
  }
  if (new Set(f.recipients.map(recipientKey)).size !== f.recipients.length) {
    return { error: 'Hay destinatarios repetidos.' }
  }
  if (f.times.length === 0) return { error: 'Añade al menos una hora.' }
  if (f.times.some((t) => !validTime(t.time))) return { error: 'Revisa las horas: alguna no es válida.' }
  if (f.repeatType === 'custom' && f.weekDays.length === 0) {
    return { error: 'Elige al menos un día de la semana.' }
  }

  const instants = f.times.map((t) => localInstant(f.date, t.time))
  if (f.repeatType === 'once' && instants.every((d) => d.getTime() < Date.now())) {
    return { error: 'Todas las horas ya pasaron. Elige una fecha u hora futura.' }
  }

  // El servidor aplica fecha / día de semana / día del mes en UTC. Si las horas
  // caen en días UTC distintos (cruzan la medianoche UTC), no puede mantenerlas
  // todas en el mismo día local salvo que el recordatorio sea diario.
  const shifts = instants.map(utcDayShift)
  const sameShift = shifts.every((s) => s === shifts[0])
  if (f.repeatType !== 'daily' && !sameShift) {
    const offsetMin = -instants[0].getTimezoneOffset()
    const boundary = (((24 * 60 + offsetMin) % 1440) + 1440) % 1440
    const label = `${pad2(Math.floor(boundary / 60))}:${pad2(boundary % 60)}`
    return {
      error: `Estas horas quedan en días distintos para el servidor (UTC), que corta a las ${label} hora local. Crea un recordatorio con las horas anteriores a ${label} y otro con las demás.`,
    }
  }

  const shift = shifts[0]
  const anchor = new Date(Math.min(...instants.map((d) => d.getTime())))

  return {
    input: {
      title: f.title.trim(),
      message: f.message.trim(),
      // El primero va también como contactName/contactNumber (compatibilidad con el servidor).
      contactName: f.recipients[0].name.trim(),
      contactNumber: f.recipients[0].id,
      recipients: f.recipients.map(toInput),
      scheduleDate: anchor.toISOString(),
      repeatType: f.repeatType,
      enabled: f.enabled,
      weekDays:
        f.repeatType === 'custom'
          ? f.weekDays.map((d) => (((d + shift) % 7) + 7) % 7).sort()
          : [],
      sameMessage: f.sameMessage,
      times: instants.map((d, i) => ({
        hour: d.getUTCHours(),
        minute: d.getUTCMinutes(),
        message: f.sameMessage ? null : f.times[i].message.trim() || null,
      })),
      messageVariants:
        f.repeatType === 'once'
          ? []
          : f.variants.map((v) => v.trim()).filter(Boolean),
    },
  }
}
