import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '@/lib/api'
import { makeSchedule, NOW } from '@/test/factories'
import { SchedulesPage } from './SchedulesPage'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  listSchedules: vi.fn(),
  toggleSchedule: vi.fn(),
}))

// El formulario tiene sus propias dependencias (calendario, contactos): aquí solo importa si se abre.
vi.mock('@/components/ScheduleSheet', () => ({
  ScheduleSheet: ({ open }: { open: boolean }) =>
    open ? <div role="dialog">Formulario de recordatorio</div> : null,
}))

const listSchedules = vi.mocked(api.listSchedules)
const toggleSchedule = vi.mocked(api.toggleSchedule)

const hoy = makeSchedule({ id: 'hoy', contactName: 'Mamá' })
const pausado = makeSchedule({ id: 'pausado', contactName: 'Equipo', enabled: false, status: 'disabled' })
const futuro = makeSchedule({
  id: 'futuro',
  contactName: 'Hermano',
  repeatType: 'once',
  scheduleDate: '2026-12-25T00:00:00Z',
})

function renderPage(entry = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <SchedulesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const tab = (name: RegExp) => screen.findByRole('tab', { name })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  listSchedules.mockResolvedValue([hoy, pausado, futuro])
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('SchedulesPage', () => {
  it('muestra el contador de cada filtro', async () => {
    renderPage()
    await screen.findByText('Mamá') // ya cargó la lista
    const count = async (name: RegExp) => within(await tab(name)).getByText(/^\d+$/).textContent
    expect(await count(/Hoy/)).toBe('2')
    expect(await count(/Próximos/)).toBe('2')
    expect(await count(/Todos/)).toBe('3')
    expect(await count(/Pausados/)).toBe('1')
  })

  it('abre en "Hoy" y cambia la lista al elegir otro filtro', async () => {
    const user = renderPage()
    expect(await screen.findByText('Mamá')).toBeInTheDocument()
    expect(screen.queryByText('Hermano')).not.toBeInTheDocument()

    await user.click(await tab(/Pausados/))
    expect(await screen.findByText('Equipo')).toBeInTheDocument()
    expect(screen.queryByText('Mamá')).not.toBeInTheDocument()

    await user.click(await tab(/Todos/))
    expect(await screen.findByText('Hermano')).toBeInTheDocument()
  })

  it('muestra un estado vacío cuando no hay recordatorios', async () => {
    listSchedules.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText('Nada para hoy')).toBeInTheDocument()
  })

  it('muestra un error con "Reintentar" si falla la carga', async () => {
    listSchedules.mockRejectedValueOnce(new Error('sin red'))
    const user = renderPage()
    expect(await screen.findByText('No se pudieron cargar los recordatorios')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Mamá')).toBeInTheDocument()
  })

  it('"Pausar" llama a la API con enabled=false', async () => {
    toggleSchedule.mockResolvedValue({ ...hoy, enabled: false, status: 'disabled' })
    const user = renderPage()
    await screen.findByText('Mamá')
    await user.click(screen.getAllByRole('button', { name: /Pausar/ })[0])
    await waitFor(() => expect(toggleSchedule).toHaveBeenCalledWith('hoy', false))
  })

  it('abre el formulario con "Nuevo recordatorio"', async () => {
    const user = renderPage()
    await screen.findByText('Mamá')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Nuevo recordatorio/ }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('abre el formulario al llegar con ?nuevo=1 (botón "+" de la barra móvil)', async () => {
    renderPage('/?nuevo=1')
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })
})
