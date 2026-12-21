import type { Schedule } from '@/lib/types'

/** Instante fijo para las pruebas: lunes 21-dic-2026, 10:00 en Lima (15:00 UTC). */
export const NOW = new Date('2026-12-21T15:00:00Z')

let seq = 0

/** Recordatorio de prueba. Por defecto: diario a las 18:00 UTC (13:00 en Lima), activo. */
export function makeSchedule(overrides: Partial<Schedule> = {}): Schedule {
  seq += 1
  const id = overrides.id ?? `s${seq}`
  return {
    id,
    title: `Recordatorio ${id}`,
    message: 'Mensaje de prueba',
    contactName: `Contacto ${id}`,
    contactNumber: '51999111222',
    scheduleDate: '2026-12-21T00:00:00Z',
    repeatType: 'daily',
    weekDays: [],
    sameMessage: true,
    times: [{ id: `${id}-t1`, sortOrder: 0, hour: 18, minute: 0, message: null }],
    enabled: true,
    messageVariants: [],
    lastSentAt: null,
    status: 'scheduled',
    createdAt: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}
