import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { decorate } from '@/lib/schedule'
import { makeSchedule, NOW } from '@/test/factories'
import type { Schedule } from '@/lib/types'
import { ScheduleCard } from './ScheduleCard'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

function setup(schedule: Schedule, toggling = false) {
  const onEdit = vi.fn()
  const onToggle = vi.fn()
  render(
    <ScheduleCard
      item={decorate([schedule], NOW)[0]}
      toggling={toggling}
      onEdit={onEdit}
      onToggle={onToggle}
    />,
  )
  return { onEdit, onToggle, user: userEvent.setup() }
}

describe('ScheduleCard', () => {
  it('muestra contacto, título, mensaje, estado y hora de envío', () => {
    setup(
      makeSchedule({
        contactName: 'Mamá',
        contactNumber: '51999111222',
        title: 'Tomar la medicina',
        message: 'Hola mamá, recuerda tu medicina.',
      }),
    )
    expect(screen.getByText('Mamá')).toBeInTheDocument()
    expect(screen.getByText('+51 999 111 222')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tomar la medicina' })).toBeInTheDocument()
    expect(screen.getByText('Hola mamá, recuerda tu medicina.')).toBeInTheDocument()
    expect(screen.getByText('Programado')).toBeInTheDocument()
    expect(screen.getByText('Diario')).toBeInTheDocument()
    expect(screen.getByLabelText('Horas de envío')).toHaveTextContent('01:00 PM')
  })

  it('usa "Sin nombre" si el contacto no tiene nombre', () => {
    setup(makeSchedule({ contactName: '' }))
    expect(screen.getByText('Sin nombre')).toBeInTheDocument()
  })

  it('activo: ofrece "Pausar" y llama a onToggle', async () => {
    const { onToggle, user } = setup(makeSchedule())
    await user.click(screen.getByRole('button', { name: /Pausar/ }))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('pausado: ofrece "Activar" y muestra "Pausado" como próximo envío', () => {
    setup(makeSchedule({ enabled: false, status: 'disabled' }))
    expect(screen.getByRole('button', { name: /Activar/ })).toBeInTheDocument()
    expect(screen.getAllByText('Pausado')).toHaveLength(2) // etiqueta de estado + próximo envío
  })

  it('fallido: muestra la etiqueta "Falló"', () => {
    setup(makeSchedule({ status: 'failed' }))
    expect(screen.getByText('Falló')).toBeInTheDocument()
  })

  it('deshabilita el botón mientras se actualiza', () => {
    setup(makeSchedule(), true)
    expect(screen.getByRole('button', { name: /Pausar/ })).toBeDisabled()
  })

  it('"Editar" llama a onEdit', async () => {
    const { onEdit, user } = setup(makeSchedule())
    await user.click(screen.getByRole('button', { name: /Editar/ }))
    expect(onEdit).toHaveBeenCalledTimes(1)
  })

  it('en "personalizado" lista los días de la semana abreviados', () => {
    // Lun (1) y mié (3) en UTC a las 18:00 UTC = 13:00 Lima: sin cambio de día.
    setup(makeSchedule({ repeatType: 'custom', weekDays: [1, 3] }))
    expect(screen.getByText('Lun · Mié')).toBeInTheDocument()
  })

  describe('varios destinatarios', () => {
    const when = '2026-12-21T15:00:00Z'
    const people = (extra: object[] = []) =>
      makeSchedule({
        contactName: 'Ana',
        recipients: [
          { type: 'contact', id: '51999111222', name: 'Ana', personalize: false },
          { type: 'contact', id: '51988777666', name: 'Luis', personalize: false },
          { type: 'group', id: '120363000000000001@g.us', name: 'Familia', personalize: false },
          ...(extra as never[]),
        ],
      })

    it('muestra al primero y «+N más» con los nombres', () => {
      setup(people())
      expect(screen.getByText('Ana')).toBeInTheDocument()
      expect(screen.getByText('+2 más: Luis, Familia')).toBeInTheDocument()
    })

    it('un grupo se muestra como grupo, sin número', () => {
      setup(makeSchedule({ recipients: [{ type: 'group', id: '120363000000000001@g.us', name: 'Familia', personalize: false }] }))
      expect(screen.getByText('Familia')).toBeInTheDocument()
      expect(screen.getByText('Grupo de WhatsApp')).toBeInTheDocument()
    })

    it('resume el último envío y detalla los que fallaron', () => {
      const s = people()
      s.recipients![0].lastDelivery = { status: 'sent', error: null, at: when }
      s.recipients![1].lastDelivery = { status: 'failed', error: 'El número no tiene WhatsApp', at: when }
      s.recipients![2].lastDelivery = { status: 'sent', error: null, at: when }
      setup(s)
      expect(screen.getByText(/2 de 3 enviados · 1 con error/)).toBeInTheDocument()
      expect(screen.getByText('Luis: El número no tiene WhatsApp')).toBeInTheDocument()
    })

    it('un recordatorio de una sola persona sin problemas no muestra el resumen', () => {
      const s = makeSchedule()
      s.recipients = [{ type: 'contact', id: '51999111222', name: 'Mamá', personalize: false, lastDelivery: { status: 'sent', error: null, at: when } }]
      setup(s)
      expect(screen.queryByText(/Último envío/)).not.toBeInTheDocument()
    })

    it('pero si esa única persona falló, se avisa', () => {
      const s = makeSchedule()
      s.recipients = [{ type: 'contact', id: '51999111222', name: 'Mamá', personalize: false, lastDelivery: { status: 'failed', error: 'WhatsApp desconectado', at: when } }]
      setup(s)
      expect(screen.getByText(/0 de 1 enviados · 1 con error/)).toBeInTheDocument()
      expect(screen.getByText('Mamá: WhatsApp desconectado')).toBeInTheDocument()
    })
  })
})
