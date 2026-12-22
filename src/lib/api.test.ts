import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, authLogin, getLimits, getWhatsAppGroups, GroupsError } from './api'

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async () => new Response(JSON.stringify(body), { status, headers })),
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

describe('grupos y límites', () => {
  it('devuelve la lista y pide refresh solo cuando se indica', async () => {
    respond(200, { groups: [{ id: '1@g.us', name: 'Familia', size: 3 }] })
    expect(await getWhatsAppGroups()).toEqual([{ id: '1@g.us', name: 'Familia', size: 3 }])
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toMatch(/\/whatsapp\/groups$/)
    await getWhatsAppGroups(true)
    expect(String(vi.mocked(fetch).mock.calls[1][0])).toMatch(/\/whatsapp\/groups\?refresh=1$/)
  })

  it('409 = WhatsApp desconectado y 503 = sincronizando (errores con motivo)', async () => {
    respond(409, { error: 'WhatsApp no está conectado', groups: [] })
    expect(await getWhatsAppGroups().catch((e) => e)).toMatchObject({ reason: 'disconnected' })
    respond(503, { error: 'sincronizando', groups: [] })
    const err = await getWhatsAppGroups().catch((e) => e)
    expect(err).toBeInstanceOf(GroupsError)
    expect(err.reason).toBe('syncing')
  })

  it('otros fallos siguen siendo ApiError normales', async () => {
    respond(500, { error: 'boom' })
    expect(await getWhatsAppGroups().catch((e) => e)).toBeInstanceOf(ApiError)
  })

  it('getLimits lee el máximo de destinatarios', async () => {
    respond(200, { maxRecipients: 7 })
    expect(await getLimits()).toEqual({ maxRecipients: 7 })
  })
})

