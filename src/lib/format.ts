/** Utilidades de formato de fecha/hora y teléfono (locale es-PE). */

export const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
export const WEEKDAY_INITIAL = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
export const WEEKDAY_LONG = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
]

export function pad2(n: number): string {
  return n.toString().padStart(2, '0')
}

/** "09:05 PM" desde un Date (hora local). */
export function formatTime(d: Date): string {
  let h = d.getHours()
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12
  if (h === 0) h = 12
  return `${pad2(h)}:${pad2(d.getMinutes())} ${ampm}`
}

/** Convierte una hora guardada en UTC (hour/minute) a hora local legible. */
export function formatUtcTime(hour: number, minute: number): string {
  const d = new Date()
  d.setUTCHours(hour, minute, 0, 0)
  return formatTime(d)
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** "Hoy", "Mañana" o "lun, 22 dic". */
export function relativeDay(d: Date): string {
  const now = new Date()
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  if (isSameDay(d, now)) return 'Hoy'
  if (isSameDay(d, tomorrow)) return 'Mañana'
  return d.toLocaleDateString('es-PE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

export function formatLongDate(d: Date): string {
  return d.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** Solo dígitos: "+51 999 999 999" -> "51999999999". */
export function normalizeNumber(raw: string): string {
  return raw.replace(/\D/g, '')
}

/** "51999888777" -> "+51 999 888 777" (visual, no exacto para todos los países). */
export function formatPhone(digits: string): string {
  const d = normalizeNumber(digits)
  if (d.startsWith('51') && d.length === 11) {
    return `+51 ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`
  }
  return d ? `+${d}` : ''
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '#'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}
