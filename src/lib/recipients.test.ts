import { describe, expect, it } from 'vitest'
import { makeSchedule } from '@/test/factories'
import {
  recipientKey,
  recipientLabel,
  recipientsOf,
  summarizeDeliveries,
  toInput,
  usesNameToken,
} from './recipients'
import type { Recipient } from './types'

const ana: Recipient = { type: 'contact', id: '51999111222', name: ' Ana ', personalize: true }
const grupo: Recipient = { type: 'group', id: '120363000000000001@g.us', name: 'Familia', personalize: true }
const d = (status: NonNullable<Recipient['lastDelivery']>['status']) => ({ status, error: null, at: '2026-12-21T15:00:00Z' })

describe('recipientsOf', () => {
  it('usa la lista del servidor', () => {
    expect(recipientsOf(makeSchedule({ recipients: [ana, grupo] }))).toHaveLength(2)
  })
  it('con un servidor antiguo arma uno desde contactNumber; sin nada, vacío', () => {
    expect(recipientsOf(makeSchedule({ recipients: undefined, contactName: 'Mamá' }))).toEqual([
      { type: 'contact', id: '51999111222', name: 'Mamá', personalize: false },
    ])
    expect(recipientsOf(makeSchedule({ recipients: [], contactNumber: '' }))).toEqual([])
  })
})

describe('recipientLabel / recipientKey / toInput', () => {
  it('nombre, o número formateado, o «Grupo sin nombre»', () => {
    expect(recipientLabel(ana)).toBe('Ana')
    expect(recipientLabel({ ...ana, name: '' })).toBe('+51 999 111 222')
    expect(recipientLabel({ ...grupo, name: ' ' })).toBe('Grupo sin nombre')
  })
  it('la clave distingue persona de grupo', () => {
    expect(recipientKey(ana)).not.toBe(recipientKey({ ...ana, type: 'group' }))
  })
  it('toInput recorta, quita el estado de envío y nunca personaliza un grupo', () => {
    expect(toInput({ ...ana, lastDelivery: d('sent') })).toEqual({ type: 'contact', id: '51999111222', name: 'Ana', personalize: true })
    expect(toInput(grupo).personalize).toBe(false)
  })
})

describe('usesNameToken', () => {
  it('detecta {nombre} sin importar mayúsculas', () => {
    expect(usesNameToken(['Hola {nombre}'])).toBe(true)
    expect(usesNameToken(['hola', 'Buenas {NOMBRE}'])).toBe(true)
    expect(usesNameToken(['Hola', 'nombre', '{ nombre }'])).toBe(false)
    expect(usesNameToken([])).toBe(false)
  })
})

describe('summarizeDeliveries', () => {
  it('cuenta enviados, con error (fallidos y omitidos) y en espera; ignora los cancelados', () => {
    const rs: Recipient[] = [
      { ...ana, lastDelivery: d('sent') },
      { ...ana, id: '2', lastDelivery: d('failed') },
      { ...ana, id: '3', lastDelivery: d('skipped') },
      { ...ana, id: '4', lastDelivery: d('pending') },
      { ...ana, id: '5', lastDelivery: d('canceled') },
      { ...ana, id: '6', lastDelivery: null },
    ]
    expect(summarizeDeliveries(rs)).toEqual({ sent: 1, failed: 2, pending: 1, any: true })
  })
  it('sin envíos registrados no hay nada que mostrar', () => {
    expect(summarizeDeliveries([ana, grupo]).any).toBe(false)
  })
})
