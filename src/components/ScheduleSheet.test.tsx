import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '@/lib/api'
import { makeSchedule, NOW } from '@/test/factories'
import { ScheduleSheet } from './ScheduleSheet'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getLimits: vi.fn(),
  getWhatsAppContacts: vi.fn(),
  getWhatsAppGroups: vi.fn(),
  createSchedule: vi.fn(),
  updateSchedule: vi.fn(),
}))

const GROUP = { id: '120363000000000001@g.us', name: 'Familia', size: 12 }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  vi.mocked(api.getLimits).mockResolvedValue({ maxRecipients: 3 })
  vi.mocked(api.getWhatsAppContacts).mockResolvedValue([
    { number: '51999111222', name: 'Ana Pérez' },
    { number: '51988777666', name: 'Luis' },
  ])
  vi.mocked(api.getWhatsAppGroups).mockResolvedValue([GROUP, { id: '120363000000000002@g.us', name: 'Trabajo', size: 5 }])
  vi.mocked(api.createSchedule).mockResolvedValue(makeSchedule())
  vi.mocked(api.updateSchedule).mockResolvedValue(makeSchedule())
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

function setup(schedule = null as ReturnType<typeof makeSchedule> | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const onOpenChange = vi.fn()
  render(
    <QueryClientProvider client={client}>
      <ScheduleSheet open onOpenChange={onOpenChange} schedule={schedule} />
    </QueryClientProvider>,
  )
  return { user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) }), onOpenChange }
}

const dialog = () => screen.getByRole('dialog', { name: /elegir destinatario/i })
async function addContact(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: /(elegir|añadir) destinatario/i }))
  await user.click(await within(dialog()).findByRole('button', { name: new RegExp(name) }))
}
async function addGroup(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: /(elegir|añadir) destinatario/i }))
  await user.click(within(dialog()).getByRole('tab', { name: 'Grupos' }))
  await user.click(await within(dialog()).findByRole('button', { name: new RegExp(name) }))
}

describe('ScheduleSheet: destinatarios', () => {
  it('empieza sin destinatarios y con el contador del máximo del servidor', async () => {
    setup()
    expect(await screen.findByText('0 de 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /elegir destinatario/i })).toBeInTheDocument()
  })

  it('añade personas y grupos, y los quita', async () => {
    const { user } = setup()
    await addContact(user, 'Ana Pérez')
    await addGroup(user, 'Familia')
    expect(screen.getByText('2 de 3')).toBeInTheDocument()
    expect(screen.getByText('Grupo de WhatsApp')).toBeInTheDocument()
    expect(screen.getByText('+51 999 111 222')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Quitar a Ana Pérez' }))
    expect(screen.queryByText('Ana Pérez')).not.toBeInTheDocument()
    expect(screen.getByText('1 de 3')).toBeInTheDocument()
  })

  it('un destinatario ya añadido sale marcado y no se puede repetir', async () => {
    const { user } = setup()
    await addContact(user, 'Ana Pérez')
    await user.click(screen.getByRole('button', { name: /añadir destinatario/i }))
    const ana = await within(dialog()).findByRole('button', { name: /Ana Pérez/ })
    expect(ana).toBeDisabled()
    expect(within(ana).getByText('Añadido')).toBeInTheDocument()
  })

  it('al llegar al máximo se bloquea «Añadir» y se avisa', async () => {
    const { user } = setup()
    await addContact(user, 'Ana Pérez')
    await addContact(user, 'Luis')
    await addGroup(user, 'Familia')
    expect(screen.getByText('3 de 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /añadir destinatario/i })).toBeDisabled()
    expect(screen.getByText(/Llegaste al máximo de 3/)).toBeInTheDocument()
  })

  it('«personalizar» solo aparece si el mensaje usa {nombre}, y solo para personas', async () => {
    const { user } = setup()
    await addContact(user, 'Ana Pérez')
    await addGroup(user, 'Familia')
    expect(screen.queryByRole('switch', { name: /Personalizar para/ })).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Mensaje'), 'Hola {{nombre}')
    expect(screen.getByRole('switch', { name: 'Personalizar para Ana Pérez' })).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Personalizar para Familia' })).not.toBeInTheDocument()
  })

  it('explica el reparto de 5 minutos solo cuando hay más de un destinatario', async () => {
    const { user } = setup()
    await addContact(user, 'Ana Pérez')
    expect(screen.queryByText(/repartido en unos 5 minutos/)).not.toBeInTheDocument()
    await addContact(user, 'Luis')
    expect(screen.getByText(/repartido en unos 5 minutos/)).toBeInTheDocument()
  })

  it('sin destinatarios no deja guardar y lo explica', async () => {
    const { user } = setup()
    await user.type(screen.getByLabelText('Título'), 'Aviso')
    await user.type(screen.getByLabelText('Mensaje'), 'Hola')
    await user.click(screen.getByRole('button', { name: /crear recordatorio/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Elige al menos un destinatario.')
    expect(api.createSchedule).not.toHaveBeenCalled()
  })

  it('guarda con la lista completa y la personalización elegida por destinatario', async () => {
    const { user } = setup()
    await user.type(screen.getByLabelText('Título'), 'Aviso')
    await user.type(screen.getByLabelText('Mensaje'), 'Hola {{nombre}')
    await addContact(user, 'Ana Pérez')
    await addContact(user, 'Luis')
    await addGroup(user, 'Familia')
    await user.click(screen.getByRole('switch', { name: 'Personalizar para Ana Pérez' }))
    await user.click(screen.getByRole('button', { name: /crear recordatorio/i }))

    await waitFor(() => expect(api.createSchedule).toHaveBeenCalledTimes(1))
    const input = vi.mocked(api.createSchedule).mock.calls[0][0]
    expect(input.recipients).toEqual([
      { type: 'contact', id: '51999111222', name: 'Ana Pérez', personalize: true },
      { type: 'contact', id: '51988777666', name: 'Luis', personalize: false },
      { type: 'group', id: GROUP.id, name: 'Familia', personalize: false },
    ])
    expect(input.contactNumber).toBe('51999111222')
  })

  it('al editar carga los destinatarios y el resultado del último envío', async () => {
    setup(
      makeSchedule({
        recipients: [
          { type: 'contact', id: '51999111222', name: 'Ana', personalize: false, lastDelivery: { status: 'sent', error: null, at: '2026-12-21T15:00:00Z' } },
          { type: 'group', id: GROUP.id, name: 'Familia', personalize: false, lastDelivery: { status: 'failed', error: 'WhatsApp desconectado', at: '2026-12-21T15:00:00Z' } },
        ],
      }),
    )
    expect(await screen.findByText('2 de 3')).toBeInTheDocument()
    expect(screen.getByText('Último envío: Enviado')).toBeInTheDocument()
    expect(screen.getByText('Último envío: No se pudo enviar · WhatsApp desconectado')).toBeInTheDocument()
  })

  it('si el servidor no responde el límite, usa 5 por defecto', async () => {
    vi.mocked(api.getLimits).mockRejectedValue(new Error('x'))
    setup()
    expect(await screen.findByText('0 de 5')).toBeInTheDocument()
  })
})

describe('selector de grupos', () => {
  async function openGroups() {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: /elegir destinatario/i }))
    await user.click(within(dialog()).getByRole('tab', { name: 'Grupos' }))
    return user
  }

  it('lista los grupos con su tamaño y filtra por nombre', async () => {
    const user = await openGroups()
    expect(await within(dialog()).findByText('12 miembros')).toBeInTheDocument()
    await user.type(within(dialog()).getByLabelText('Buscar grupo'), 'trab')
    expect(within(dialog()).queryByText('Familia')).not.toBeInTheDocument()
    expect(within(dialog()).getByText('Trabajo')).toBeInTheDocument()
  })

  it('WhatsApp desconectado: lo explica en vez de un error genérico', async () => {
    vi.mocked(api.getWhatsAppGroups).mockRejectedValue(new api.GroupsError('disconnected'))
    await openGroups()
    expect(await within(dialog()).findByText(/WhatsApp no está conectado/)).toBeInTheDocument()
  })

  it('WhatsApp sincronizando: pide esperar un momento', async () => {
    vi.mocked(api.getWhatsAppGroups).mockRejectedValue(new api.GroupsError('syncing'))
    await openGroups()
    expect(await within(dialog()).findByText(/aún está sincronizando/)).toBeInTheDocument()
  })

  it('«Actualizar» pide la lista con refresh y reemplaza lo mostrado', async () => {
    const user = await openGroups()
    await within(dialog()).findByText('Familia')
    vi.mocked(api.getWhatsAppGroups).mockResolvedValue([{ id: '120363000000000009@g.us', name: 'Nuevo grupo', size: 2 }])
    await user.click(within(dialog()).getByRole('button', { name: 'Actualizar grupos' }))
    expect(await within(dialog()).findByText('Nuevo grupo')).toBeInTheDocument()
    expect(api.getWhatsAppGroups).toHaveBeenLastCalledWith(true)
    expect(within(dialog()).queryByText('Familia')).not.toBeInTheDocument()
  })

  it('una lista vacía no se da por buena: al volver a la pestaña se pide otra vez', async () => {
    vi.mocked(api.getWhatsAppGroups).mockResolvedValueOnce([]).mockResolvedValue([GROUP])
    const user = await openGroups()
    expect(await within(dialog()).findByText(/No encontramos grupos/)).toBeInTheDocument()
    await user.click(within(dialog()).getByRole('tab', { name: 'Contactos' }))
    await user.click(within(dialog()).getByRole('tab', { name: 'Grupos' }))
    expect(await within(dialog()).findByText('Familia')).toBeInTheDocument()
    expect(api.getWhatsAppGroups).toHaveBeenCalledTimes(2)
  })

  it('una lista con grupos sí se reutiliza (no vuelve a tardar 10 s)', async () => {
    const user = await openGroups()
    await within(dialog()).findByText('Familia')
    await user.click(within(dialog()).getByRole('tab', { name: 'Contactos' }))
    await user.click(within(dialog()).getByRole('tab', { name: 'Grupos' }))
    expect(await within(dialog()).findByText('Familia')).toBeInTheDocument()
    expect(api.getWhatsAppGroups).toHaveBeenCalledTimes(1)
  })

  it('sin grupos disponibles lo dice', async () => {
    vi.mocked(api.getWhatsAppGroups).mockResolvedValue([])
    await openGroups()
    expect(await within(dialog()).findByText(/No encontramos grupos/)).toBeInTheDocument()
  })
})
