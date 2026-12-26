import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { describeSchedule, type AutoContact, type AutoState } from '@/lib/ai'
import * as api from '@/lib/api'
import { AutoReplies } from './AutoReplies'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAutoState: vi.fn(),
  setAutoEnabled: vi.fn(),
  saveAutoPreferences: vi.fn(),
  saveAutoContact: vi.fn(),
  deleteAutoContact: vi.fn(),
  resumeAutoContact: vi.fn(),
  getDocuments: vi.fn(async () => ({ maxDocuments: 20, maxLinked: 5, documents: [] })),
  getWhatsAppContacts: vi.fn(async () => [{ number: '51999111222', name: 'Ana' }]),
}))
const m = vi.mocked(api)

const ana: AutoContact = {
  phone: '51999111222',
  name: 'Ana',
  mode: 'ai',
  text: 'Vendo tortas',
  enabled: true,
  schedule: null,
  pausedUntil: null,
  documentIds: [],
}
const base: AutoState = {
  enabled: false,
  consentRequired: true,
  consentVersion: 'v-auto',
  pauseMinutes: 60,
  dailyLimit: 50,
  usedToday: 3,
  maxContacts: 50,
  contacts: [],
}

function renderIt(state: AutoState, aiEnabled = true) {
  m.getAutoState.mockResolvedValue(state)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AutoReplies aiEnabled={aiEnabled} />
      <Toaster />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
const theSwitch = () => screen.findByRole('switch', { name: 'Encender las respuestas automáticas' })

beforeEach(() => vi.clearAllMocks())

describe('AutoReplies', () => {
  it('sin la IA encendida no se pueden encender', async () => {
    renderIt(base, false)
    expect(await theSwitch()).toHaveAttribute('aria-disabled', 'true')
  })

  it('encender exige aceptar que se escribe a otras personas', async () => {
    const user = renderIt(base)
    m.setAutoEnabled.mockResolvedValue({ ...base, enabled: true, consentRequired: false })
    await user.click(await theSwitch())
    expect(m.setAutoEnabled).not.toHaveBeenCalled()
    expect(await screen.findByText(/sin que los revises/)).toBeInTheDocument()
    const accept = screen.getByRole('button', { name: 'Aceptar y encender' })
    expect(accept).toBeDisabled()
    await user.click(screen.getByRole('checkbox'))
    await user.click(accept)
    expect(m.setAutoEnabled).toHaveBeenCalledWith(true, 'v-auto')
    await waitFor(async () => expect(await theSwitch()).toBeChecked())
  })

  it('agregar un contacto: sin grupos, con aviso fijo por defecto y texto obligatorio', async () => {
    const user = renderIt(base)
    m.saveAutoContact.mockResolvedValue({ ...base, contacts: [ana] })
    await user.click(await screen.findByRole('button', { name: /Agregar contacto/ }))
    expect(screen.queryByRole('tab', { name: 'Grupos' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /Ana/ }))

    expect(await screen.findByRole('radio', { name: /Aviso fijo/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Guardar contacto' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe el aviso.')
    expect(m.saveAutoContact).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Aviso'), 'Estoy de viaje')
    await user.click(screen.getByRole('button', { name: 'Guardar contacto' }))
    expect(m.saveAutoContact).toHaveBeenCalledWith('51999111222', {
      name: 'Ana', mode: 'away', text: 'Estoy de viaje', enabled: true, schedule: null, documentIds: [],
    })
    expect(await screen.findByRole('button', { name: 'Editar Ana' })).toBeInTheDocument()
  })

  it('avisa si hay contactos pero están apagadas, y solo entonces', async () => {
    const user = renderIt({ ...base, consentRequired: false, contacts: [ana] })
    m.setAutoEnabled.mockResolvedValue({ ...base, enabled: true, consentRequired: false, contacts: [ana] })
    expect(await screen.findByRole('alert')).toHaveTextContent('Están apagadas')
    await user.click(await theSwitch())
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('avisa cuando se agotó el límite diario de la IA', async () => {
    const user = renderIt({ ...base, enabled: true, usedToday: 1, dailyLimit: 1, contacts: [ana] })
    m.saveAutoPreferences.mockResolvedValue({ ...base, enabled: true, usedToday: 1, dailyLimit: 50, contacts: [ana] })
    expect(await screen.findByRole('alert')).toHaveTextContent('límite de hoy (1)')
    const daily = screen.getByLabelText(/Máximo de respuestas/)
    await user.clear(daily)
    await user.type(daily, '50')
    await user.click(screen.getByRole('button', { name: 'Guardar ajustes' }))
    expect(m.saveAutoPreferences).toHaveBeenCalledWith({ pauseMinutes: 60, dailyLimit: 50 })
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('horario: exige un día y avisa si termina al día siguiente', async () => {
    const user = renderIt({ ...base, contacts: [ana] })
    m.saveAutoContact.mockResolvedValue(base)
    await user.click(await screen.findByRole('button', { name: 'Editar Ana' }))
    await user.click(await screen.findByRole('switch', { name: 'Solo en un horario' }))
    expect(screen.getByText(/Termina al día siguiente/)).toBeInTheDocument()
    const days = within(screen.getByRole('group', { name: 'Días' }))
    for (const d of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']) await user.click(days.getByRole('button', { name: d }))
    await user.click(screen.getByRole('button', { name: 'Guardar contacto' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Elige al menos un día.')
    await user.click(days.getByRole('button', { name: 'Domingo' }))
    await user.click(screen.getByRole('button', { name: 'Guardar contacto' }))
    expect(m.saveAutoContact).toHaveBeenCalledWith(ana.phone, expect.objectContaining({ schedule: { days: [0], from: '18:00', to: '08:00' } }))
  })

  it('un contexto largo no se puede guardar como aviso', async () => {
    const user = renderIt({ ...base, contacts: [{ ...ana, text: 'x'.repeat(1500) }] })
    await user.click(await screen.findByRole('button', { name: 'Editar Ana' }))
    await user.click(await screen.findByRole('radio', { name: /Aviso fijo/ }))
    await user.click(screen.getByRole('button', { name: 'Guardar contacto' }))
    expect(screen.getByRole('alert')).toHaveTextContent('hasta 1000')
    expect(m.saveAutoContact).not.toHaveBeenCalled()
  })

  it('muestra la pausa y permite reanudar', async () => {
    const user = renderIt({ ...base, contacts: [{ ...ana, pausedUntil: new Date(Date.now() + 3_600_000).toISOString() }] })
    m.resumeAutoContact.mockResolvedValue({ ...base, contacts: [ana] })
    expect(await screen.findByText(/En pausa hasta las/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reanudar' }))
    expect(m.resumeAutoContact).toHaveBeenCalledWith(ana.phone)
    await waitFor(() => expect(screen.queryByText(/En pausa/)).not.toBeInTheDocument())
  })

  it('si el servidor rechaza, muestra el motivo y no pierde lo escrito', async () => {
    const user = renderIt({ ...base, contacts: [ana] })
    m.saveAutoContact.mockRejectedValue(new api.ApiError(409, 'Puedes tener hasta 50 contactos'))
    await user.click(await screen.findByRole('button', { name: 'Editar Ana' }))
    await user.click(await screen.findByRole('button', { name: 'Guardar contacto' }))
    expect(await screen.findByText('Puedes tener hasta 50 contactos')).toBeInTheDocument()
    expect(screen.getByLabelText('Información para la IA')).toHaveValue('Vendo tortas')
  })

  it('no guarda ajustes fuera de rango', async () => {
    const user = renderIt(base)
    const pause = await screen.findByLabelText(/pausar/)
    for (const bad of ['4', '1441', 'x']) {
      await user.clear(pause)
      await user.type(pause, bad)
      expect(screen.getByRole('button', { name: 'Guardar ajustes' })).toBeDisabled()
    }
  })

  it('describe el horario', () => {
    expect(describeSchedule(null)).toBe('A cualquier hora')
    expect(describeSchedule({ days: [0, 1], from: '09:00', to: '10:00' })).toBe('Lu, Do, 09:00 a 10:00')
    expect(describeSchedule({ days: [0, 1, 2, 3, 4, 5, 6], from: '09:00', to: '10:00' })).toBe('Todos los días, 09:00 a 10:00')
  })
})
