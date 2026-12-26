import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiState } from '@/lib/ai'
import * as api from '@/lib/api'
import { AssistantPage } from './AssistantPage'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAiState: vi.fn(),
  saveAiPreferences: vi.fn(),
  setAiEnabled: vi.fn(),
  setAiActive: vi.fn(),
  saveAiProvider: vi.fn(),
  deleteAiProvider: vi.fn(),
  testAiProvider: vi.fn(),
  listAiModels: vi.fn(),
  getAutoState: vi.fn(() => new Promise(() => {})), // se prueba en AutoReplies.test.tsx
}))
const m = vi.mocked(api)

const SECRET = 'sk-or-v1-muy-secreta-1234'
const base: AiState = {
  enabled: false,
  provider: null,
  instructions: '',
  hourlyLimit: 20,
  dailyLimit: 100,
  webhookOk: false,
  consentRequired: true,
  consentVersion: 'v-servidor',
  providers: [],
  usage: { hour: 0, day: 0 },
}
const configured: AiState = {
  ...base,
  provider: 'openrouter',
  providers: [{ provider: 'openrouter', model: 'openrouter/auto', last4: '1234' }],
}

let client: QueryClient
function renderPage(state: AiState | null) {
  m.getAiState.mockResolvedValue(state)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <AssistantPage />
      <Toaster />
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), ...view }
}
const theSwitch = () => screen.findByRole('switch', { name: /Encender el asistente/ })

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('AssistantPage', () => {
  it('avisa si el servidor no tiene el asistente', async () => {
    renderPage(null)
    expect(await screen.findByText(/no está activado en este servidor/)).toBeInTheDocument()
  })

  it('si falla la carga ofrece reintentar', async () => {
    const { user } = renderPage(base)
    m.getAiState.mockReset().mockRejectedValueOnce(new Error('red')).mockResolvedValue(base)
    await client.resetQueries()
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await theSwitch()).toBeInTheDocument()
  })

  it('no se puede encender sin un proveedor', async () => {
    renderPage(base)
    expect(await theSwitch()).toHaveAttribute('aria-disabled', 'true')
  })

  it('encender exige aceptar las condiciones y envía la versión del servidor', async () => {
    const { user } = renderPage(configured)
    m.setAiEnabled.mockResolvedValue({ ...configured, enabled: true, webhookOk: true, consentRequired: false })
    await user.click(await theSwitch())
    expect(m.setAiEnabled).not.toHaveBeenCalled()
    const accept = await screen.findByRole('button', { name: 'Aceptar y encender' })
    expect(accept).toBeDisabled()
    expect(screen.getByText(/se envían al proveedor que elijas/)).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox'))
    await user.click(accept)
    expect(m.setAiEnabled).toHaveBeenCalledWith(true, 'v-servidor')
    await waitFor(async () => expect(await theSwitch()).toBeChecked())
  })

  it('apagar no pide nada', async () => {
    const { user } = renderPage({ ...configured, enabled: true, webhookOk: true, consentRequired: false })
    m.setAiEnabled.mockResolvedValue({ ...configured, consentRequired: false })
    await user.click(await theSwitch())
    expect(m.setAiEnabled).toHaveBeenCalledWith(false, undefined)
  })

  it('avisa si WhatsApp todavía no quedó conectado', async () => {
    renderPage({ ...configured, enabled: true, webhookOk: false })
    expect(await screen.findByRole('alert')).toHaveTextContent(/no se pudo conectar con tu WhatsApp/)
  })

  it('la API key se escribe oculta y, al guardar, no queda en la pantalla ni en la caché', async () => {
    const { user, container } = renderPage(base)
    m.saveAiProvider.mockResolvedValue(configured)
    await user.click(await screen.findByRole('button', { name: /OpenRouter/ }))
    const input = screen.getByLabelText('API key de OpenRouter')
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveAttribute('autocomplete', 'off')
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled()
    await user.type(input, SECRET)
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(m.saveAiProvider).toHaveBeenCalledWith('openrouter', { apiKey: SECRET, model: 'openrouter/auto' })
    expect(await screen.findByText(/Clave ••••1234/)).toBeInTheDocument()
    expect(input).toHaveValue('')
    expect(container.innerHTML).not.toContain(SECRET)
    const cached = [client.getQueryCache().getAll(), client.getMutationCache().getAll()].flat().map((x) => x.state)
    expect(JSON.stringify(cached)).not.toContain(SECRET)
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(SECRET)
  })

  it('cambiar solo el modelo no envía una clave vacía', async () => {
    const { user } = renderPage(configured)
    m.saveAiProvider.mockResolvedValue(configured)
    await user.click(await screen.findByRole('button', { name: /OpenRouter/ }))
    const model = screen.getByLabelText('Modelo')
    await user.clear(model)
    await user.type(model, 'a/b')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(m.saveAiProvider).toHaveBeenCalledWith('openrouter', { model: 'a/b' })
  })

  it('probar la conexión muestra el motivo del fallo', async () => {
    const { user } = renderPage(configured)
    m.testAiProvider.mockRejectedValue(new api.ApiError(422, 'El proveedor rechazó la API key.'))
    await user.click(await screen.findByRole('button', { name: /OpenRouter/ }))
    await user.click(screen.getByRole('button', { name: 'Probar conexión' }))
    expect(await screen.findByText('El proveedor rechazó la API key.')).toBeInTheDocument()
  })

  it('no guarda límites fuera de rango', async () => {
    const { user } = renderPage(configured)
    m.saveAiPreferences.mockResolvedValue(configured)
    const hourly = await screen.findByLabelText(/Consultas por hora/)
    const save = screen.getByRole('button', { name: 'Guardar preferencias' })
    for (const bad of ['0', '61', '-1', '1.5', "1'; DROP", ' ']) {
      await user.clear(hourly)
      await user.type(hourly, bad)
      expect(save).toBeDisabled()
    }
    await user.clear(hourly)
    await user.type(hourly, '60')
    await user.click(save)
    expect(m.saveAiPreferences).toHaveBeenCalledWith({ instructions: '', hourlyLimit: 60, dailyLimit: 100 })
  })

  it('el texto malicioso se muestra como texto, nunca como HTML', async () => {
    const evil = '<img src=x onerror="alert(1)">'
    const { user, container } = renderPage({
      ...configured,
      instructions: evil,
      providers: [{ provider: 'openrouter', model: evil, last4: '<b>x' }],
    })
    m.testAiProvider.mockRejectedValue(new api.ApiError(422, evil))
    await user.click(await screen.findByRole('button', { name: /OpenRouter/ }))
    await user.click(screen.getByRole('button', { name: 'Probar conexión' }))
    expect(await screen.findByText(evil, { selector: '[data-title]' })).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
    expect(document.querySelector('[onerror]')).toBeNull()
  })
})

describe('api.getAiState', () => {
  it('traduce el 404 a «no disponible» y deja pasar otros errores', async () => {
    const real = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    const f = vi.spyOn(globalThis, 'fetch')
    f.mockResolvedValueOnce(new Response('Cannot GET', { status: 404 }))
    expect(await real.getAiState()).toBeNull()
    f.mockResolvedValueOnce(new Response('{"error":"x"}', { status: 500 }))
    await expect(real.getAiState()).rejects.toMatchObject({ status: 500 })
  })
})
