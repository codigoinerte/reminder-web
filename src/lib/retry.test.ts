import { describe, expect, it } from 'vitest'
import { formatWait, parseRetryAfter } from './retry'

describe('parseRetryAfter', () => {
  it('lee segundos', () => {
    expect(parseRetryAfter('120')).toBe(120)
    expect(parseRetryAfter(' 30 ')).toBe(30)
  })

  it('lee una fecha HTTP y devuelve los segundos que faltan', () => {
    const now = Date.parse('2026-12-21T10:00:00Z')
    expect(parseRetryAfter('Mon, 21 Dec 2026 10:01:30 GMT', now)).toBe(90)
  })

  it('no devuelve negativos si la fecha ya pasó', () => {
    const now = Date.parse('2026-12-21T10:00:00Z')
    expect(parseRetryAfter('Mon, 21 Dec 2026 09:00:00 GMT', now)).toBe(0)
  })

  it('devuelve undefined si falta o no se entiende', () => {
    expect(parseRetryAfter(null)).toBeUndefined()
    expect(parseRetryAfter('')).toBeUndefined()
    expect(parseRetryAfter('pronto')).toBeUndefined()
  })
})

describe('formatWait', () => {
  it('usa segundos por debajo de un minuto', () => {
    expect(formatWait(45)).toBe('45 segundos')
    expect(formatWait(1)).toBe('1 segundos')
  })

  it('redondea hacia arriba en minutos', () => {
    expect(formatWait(60)).toBe('1 minuto')
    expect(formatWait(61)).toBe('2 minutos')
    expect(formatWait(15 * 60)).toBe('15 minutos')
  })
})
