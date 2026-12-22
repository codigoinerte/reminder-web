import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeSchedule, NOW } from '@/test/factories'
import { LIMITS } from './limits'
import {
  buildInput,
  decorate,
  describeNext,
  emptyForm,
  filterByTab,
  formFromSchedule,
  nextOccurrence,
  STATUS_META,
  validTime,
  type ScheduleForm,
} from './schedule'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

describe('nextOccurrence', () => {
  it('devuelve la hora de hoy si un recordatorio "una vez" aún no pasa', () => {
    const s = makeSchedule({
      repeatType: 'once',
      times: [{ id: 't', sortOrder: 0, hour: 23, minute: 30, message: null }],
    })
    expect(nextOccurrence(s, NOW)?.toISOString()).toBe('2026-12-21T23:30:00.000Z')
  })

  it('devuelve null si un recordatorio "una vez" ya pasó', () => {
    const s = makeSchedule({
      repeatType: 'once',
      times: [{ id: 't', sortOrder: 0, hour: 10, minute: 0, message: null }],
    })
    expect(nextOccurrence(s, NOW)).toBeNull()
  })

  it('en uno diario pasa al día siguiente cuando la hora de hoy ya pasó', () => {
    const s = makeSchedule({
      times: [{ id: 't', sortOrder: 0, hour: 10, minute: 0, message: null }],
    })
    expect(nextOccurrence(s, NOW)?.toISOString()).toBe('2026-12-22T10:00:00.000Z')
  })

  it('en uno semanal espera al mismo día de la semana del ancla', () => {
    // 2026-12-21 es lunes: la hora de hoy (10:00 UTC) ya pasó, el siguiente lunes es el 28.
    const s = makeSchedule({
      repeatType: 'weekly',
      times: [{ id: 't', sortOrder: 0, hour: 10, minute: 0, message: null }],
    })
    expect(nextOccurrence(s, NOW)?.toISOString()).toBe('2026-12-28T10:00:00.000Z')
  })

  it('con varias horas elige la más cercana', () => {
    const s = makeSchedule({
      times: [
        { id: 'a', sortOrder: 0, hour: 22, minute: 0, message: null },
        { id: 'b', sortOrder: 1, hour: 16, minute: 0, message: null },
      ],
    })
    expect(nextOccurrence(s, NOW)?.toISOString()).toBe('2026-12-21T16:00:00.000Z')
  })
})

describe('filtros por pestaña', () => {
  const daily = makeSchedule({ id: 'daily', contactName: 'Diario' })
  const paused = makeSchedule({ id: 'paused', enabled: false, status: 'disabled' })
  const pastOnce = makeSchedule({
    id: 'past',
    repeatType: 'once',
    times: [{ id: 't', sortOrder: 0, hour: 10, minute: 0, message: null }],
  })
  const futureOnce = makeSchedule({
    id: 'future',
    repeatType: 'once',
    scheduleDate: '2026-12-25T00:00:00Z',
    times: [{ id: 't', sortOrder: 0, hour: 10, minute: 0, message: null }],
  })
  const items = decorate([daily, paused, pastOnce, futureOnce], NOW)
  const ids = (tab: Parameters<typeof filterByTab>[1]) =>
    filterByTab(items, tab).map((i) => i.schedule.id)

  it('"Todos" incluye todo', () => {
    expect(ids('all')).toHaveLength(4)
  })

  it('"Pausados" solo trae los desactivados', () => {
    expect(ids('paused')).toEqual(['paused'])
  })

  it('"Próximos" excluye pausados y los que ya no tienen próximo envío', () => {
    expect(ids('upcoming')).toEqual(['daily', 'future'])
  })

  it('"Hoy" trae los que tienen un envío en el día local (incluso si ya pasó)', () => {
    expect(ids('today').sort()).toEqual(['daily', 'past', 'paused'])
  })
})

describe('describeNext', () => {
  it('muestra un guion si no hay próximo envío', () => {
    expect(describeNext(null)).toBe('—')
  })

  it('antepone "Hoy" o "Mañana" según el día local', () => {
    expect(describeNext(new Date('2026-12-21T23:30:00Z'))).toMatch(/^Hoy · 06:30 PM$/)
    expect(describeNext(new Date('2026-12-22T15:00:00Z'))).toMatch(/^Mañana · 10:00 AM$/)
  })
})

describe('buildInput', () => {
  const valid = (over: Partial<ScheduleForm> = {}): ScheduleForm => {
    const f = emptyForm()
    return {
      ...f,
      title: '  Tomar medicina ',
      message: ' Hola ',
      recipients: [{ type: 'contact', id: '51999111222', name: 'Mamá', personalize: false }],
      repeatType: 'daily',
      date: new Date(2026, 11, 22),
      times: [{ id: 'x', time: '10:00', message: '' }],
      ...over,
    }
  }

  it('exige título, mensaje, destinatario y al menos una hora', () => {
    expect(buildInput(valid({ title: ' ' }))).toEqual({ error: 'El título es obligatorio.' })
    expect(buildInput(valid({ message: '' }))).toEqual({ error: 'El mensaje es obligatorio.' })
    expect(buildInput(valid({ recipients: [] }))).toEqual({ error: 'Elige al menos un destinatario.' })
    expect(buildInput(valid({ times: [] }))).toEqual({ error: 'Añade al menos una hora.' })
  })

  it('rechaza horas con formato inválido', () => {
    expect(buildInput(valid({ times: [{ id: 'x', time: '25:00', message: '' }] }))).toEqual({
      error: 'Revisa las horas: alguna no es válida.',
    })
  })

  it('en "personalizado" exige al menos un día de la semana', () => {
    expect(buildInput(valid({ repeatType: 'custom', weekDays: [] }))).toEqual({
      error: 'Elige al menos un día de la semana.',
    })
  })

  it('rechaza un "una vez" con todas las horas en el pasado', () => {
    const r = buildInput(valid({ repeatType: 'once', date: new Date(2026, 11, 20) }))
    expect('error' in r && r.error).toMatch(/ya pasaron/)
  })

  it('convierte la hora local (Lima, UTC-5) a UTC y recorta los textos', () => {
    const r = buildInput(valid())
    if (!('input' in r)) throw new Error('se esperaba un payload')
    expect(r.input.title).toBe('Tomar medicina')
    expect(r.input.message).toBe('Hola')
    expect(r.input.times).toEqual([{ hour: 15, minute: 0, message: null }])
    expect(r.input.scheduleDate).toBe('2026-12-22T15:00:00.000Z')
  })

  it('aplica los límites de largo y cantidad', () => {
    const err = (r: ReturnType<typeof buildInput>) => ('error' in r ? r.error : '')
    expect(err(buildInput(valid({ title: 'a'.repeat(LIMITS.title + 1) })))).toMatch(/título admite/)
    expect(err(buildInput(valid({ message: 'a'.repeat(LIMITS.message + 1) })))).toMatch(/mensaje admite/)
    expect(err(buildInput(valid({ variants: ['b'.repeat(LIMITS.message + 1)] })))).toMatch(/mensaje admite/)
    const many = Array.from({ length: LIMITS.times + 1 }, (_, i) => ({ id: `t${i}`, time: '10:00', message: '' }))
    expect(err(buildInput(valid({ times: many })))).toMatch(/Máximo 10 horas/)
    const variants = Array.from({ length: LIMITS.variants + 1 }, (_, i) => `v${i}`)
    expect(err(buildInput(valid({ variants })))).toMatch(/Máximo 10 variantes/)
  })

  it('un texto con sintaxis SQL se trata como texto normal', () => {
    const r = buildInput(valid({ title: "'; DROP TABLE schedules;--" }))
    if (!('input' in r)) throw new Error('se esperaba un payload')
    expect(r.input.title).toBe("'; DROP TABLE schedules;--")
  })

  it('no manda variantes de mensaje en un recordatorio "una vez"', () => {
    const r = buildInput(valid({ repeatType: 'once', variants: ['otro'], date: new Date(2026, 11, 22) }))
    if (!('input' in r)) throw new Error('se esperaba un payload')
    expect(r.input.messageVariants).toEqual([])
  })
})

describe('utilidades', () => {
  it('validTime acepta HH:mm y rechaza el resto', () => {
    expect(validTime('09:05')).toBe(true)
    expect(validTime('23:59')).toBe(true)
    expect(validTime('24:00')).toBe(false)
    expect(validTime('9:05')).toBe(false)
  })

  it('STATUS_META tiene las etiquetas en español', () => {
    expect(Object.values(STATUS_META).map((m) => m.label)).toEqual([
      'Programado',
      'Enviado',
      'Falló',
      'Pausado',
    ])
  })
})

describe('buildInput: varios destinatarios', () => {
  const person = (n: number, over = {}) => ({
    type: 'contact' as const,
    id: `5199911122${n}`,
    name: `Persona ${n}`,
    personalize: false,
    ...over,
  })
  const group = { type: 'group' as const, id: '120363000000000001@g.us', name: 'Familia', personalize: false }
  const form = (recipients: ScheduleForm['recipients']): ScheduleForm => ({
    ...emptyForm(),
    title: 'T',
    message: 'Hola {nombre}',
    recipients,
    repeatType: 'daily',
    date: new Date(2026, 11, 22),
    times: [{ id: 'x', time: '10:00', message: '' }],
  })
  const ok = (r: ReturnType<typeof buildInput>) => {
    if ('error' in r) throw new Error(r.error)
    return r.input
  }

  it('envía la lista completa y el primero también como contactName/contactNumber', () => {
    const input = ok(buildInput(form([person(1, { personalize: true }), group])))
    expect(input.recipients).toEqual([
      { type: 'contact', id: '51999111221', name: 'Persona 1', personalize: true },
      { type: 'group', id: '120363000000000001@g.us', name: 'Familia', personalize: false },
    ])
    expect(input.contactNumber).toBe('51999111221')
    expect(input.contactName).toBe('Persona 1')
  })

  it('un grupo nunca se personaliza, aunque el formulario lo diga', () => {
    const input = ok(buildInput(form([{ ...group, personalize: true }])))
    expect(input.recipients![0].personalize).toBe(false)
  })

  it('respeta el máximo del servidor (por defecto 5)', () => {
    const six = [1, 2, 3, 4, 5, 6].map((n) => person(n))
    expect(buildInput(form(six.slice(0, 5)))).toHaveProperty('input')
    expect(buildInput(form(six))).toEqual({ error: 'Máximo 5 destinatarios por recordatorio.' })
    expect(buildInput(form(six.slice(0, 3)), 2)).toEqual({ error: 'Máximo 2 destinatarios por recordatorio.' })
    expect(buildInput(form(six), 8)).toHaveProperty('input')
  })

  it('rechaza repetidos (misma persona o mismo grupo)', () => {
    expect(buildInput(form([person(1), person(1)]))).toEqual({ error: 'Hay destinatarios repetidos.' })
    expect(buildInput(form([group, { ...group }]))).toEqual({ error: 'Hay destinatarios repetidos.' })
  })

  it('una persona y un grupo con el mismo id no chocan (clave = tipo + id)', () => {
    expect(buildInput(form([person(1), { ...person(1), type: 'group' as const }]))).toHaveProperty('input')
  })
})

describe('formFromSchedule: destinatarios', () => {
  it('toma la lista del servidor y conserva el resultado del último envío', () => {
    const s = makeSchedule({
      recipients: [
        { type: 'contact', id: '51999111222', name: 'Ana', personalize: true, lastDelivery: { status: 'sent', error: null, at: '2026-12-21T15:00:00Z' } },
        { type: 'group', id: '120363000000000001@g.us', name: 'Familia', personalize: false, lastDelivery: null },
      ],
    })
    const f = formFromSchedule(s)
    expect(f.recipients.map((r) => [r.type, r.name, r.personalize])).toEqual([
      ['contact', 'Ana', true],
      ['group', 'Familia', false],
    ])
    expect(f.recipients[0].lastDelivery?.status).toBe('sent')
  })

  it('con un servidor antiguo (sin recipients) arma uno solo desde contactNumber', () => {
    const f = formFromSchedule(makeSchedule({ recipients: undefined, contactName: 'Mamá', contactNumber: '51999111222' }))
    expect(f.recipients).toEqual([{ type: 'contact', id: '51999111222', name: 'Mamá', personalize: false }])
  })
})

