import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, authLogin } from './api'

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers })),
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('request (errores de la API)', () => {
  it('un 429 trae el mensaje del servidor y los segundos de Retry-After', async () => {
    respond(429, { error: 'Demasiados intentos, intenta más tarde' }, { 'Retry-After': '540' })
    const err = await authLogin('51999111222', 'x').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(429)
    expect(err.message).toBe('Demasiados intentos, intenta más tarde')
    expect(err.retryAfter).toBe(540)
  })

  it('un 429 sin cabecera legible deja retryAfter sin definir', async () => {
    respond(429, { error: 'Demasiados intentos, intenta más tarde' })
    const err = await authLogin('51999111222', 'x').catch((e) => e)
    expect(err.status).toBe(429)
    expect(err.retryAfter).toBeUndefined()
  })

  it('otros errores no llevan retryAfter', async () => {
    respond(401, { error: 'Contraseña incorrecta' }, { 'Retry-After': '10' })
    const err = await authLogin('51999111222', 'x').catch((e) => e)
    expect(err.status).toBe(401)
    expect(err.retryAfter).toBeUndefined()
  })
})
