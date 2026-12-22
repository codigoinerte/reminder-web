/**
 * Destinatarios de un recordatorio (personas y grupos): construcción, claves y resumen del
 * último envío. El backend guarda el primero también como contactName/contactNumber para
 * la app antigua; aquí siempre se trabaja con la lista completa.
 */
import { formatPhone } from './format'
import type { DeliveryStatus, Recipient, RecipientInput, Schedule } from './types'

export const NAME_TOKEN = '{nombre}'

export const recipientKey = (r: Pick<Recipient, 'type' | 'id'>) => `${r.type}:${r.id}`

/** Destinatarios de un recordatorio, incluso si el servidor es antiguo y no envía la lista. */
export function recipientsOf(s: Schedule): Recipient[] {
  if (s.recipients && s.recipients.length > 0) return s.recipients
  if (!s.contactNumber) return []
  return [{ type: 'contact', id: s.contactNumber, name: s.contactName, personalize: false }]
}

/** Nombre para mostrar: el nombre o, si no hay, el número (o «Grupo»). */
export function recipientLabel(r: Pick<Recipient, 'type' | 'id' | 'name'>): string {
  if (r.name.trim()) return r.name.trim()
  return r.type === 'group' ? 'Grupo sin nombre' : formatPhone(r.id)
}

export function toInput(r: Recipient): RecipientInput {
  return {
    type: r.type,
    id: r.id,
    name: r.name.trim(),
    // Un grupo no tiene «primer nombre» útil: nunca se personaliza.
    personalize: r.type === 'contact' && r.personalize,
  }
}

/** ¿Alguno de los textos usa {nombre}? (si no, el interruptor «personalizar» no hace nada). */
export function usesNameToken(texts: string[]): boolean {
  return texts.some((t) => /\{nombre\}/i.test(t))
}

export const DELIVERY_LABEL: Record<DeliveryStatus, string> = {
  pending: 'En espera',
  sending: 'Enviando',
  sent: 'Enviado',
  failed: 'No se pudo enviar',
  skipped: 'Omitido',
  canceled: 'Cancelado',
}

export type DeliverySummary = {
  sent: number
  failed: number
  pending: number
  /** true si hay algo que mostrar (algún envío registrado). */
  any: boolean
}

export function summarizeDeliveries(rs: Recipient[]): DeliverySummary {
  let sent = 0
  let failed = 0
  let pending = 0
  let any = false
  for (const r of rs) {
    const st = r.lastDelivery?.status
    if (!st) continue
    any = true
    if (st === 'sent') sent++
    else if (st === 'failed' || st === 'skipped') failed++
    else if (st === 'pending' || st === 'sending') pending++
  }
  return { sent, failed, pending, any }
}
