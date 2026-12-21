import type { ConnectionState } from './types'

export const STATE_META: Record<ConnectionState, { label: string; dot: string; text: string }> = {
  open: { label: 'WhatsApp conectado', text: 'Conectado', dot: 'bg-success' },
  connecting: { label: 'Conectando…', text: 'Conectando…', dot: 'bg-warning' },
  close: { label: 'WhatsApp desconectado', text: 'Desconectado', dot: 'bg-destructive' },
  unknown: { label: 'Sin información', text: 'Desconocido', dot: 'bg-muted-foreground' },
}
