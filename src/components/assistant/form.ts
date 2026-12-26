import { ApiError } from '@/lib/api'

export const errorText = (e: unknown) =>
  e instanceof ApiError && e.status !== 0 ? e.message : 'No se pudo conectar. Inténtalo de nuevo.'

export const inRange = (v: string, max: number, min = 1) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max

export const DOCUMENTS_KEY = ['ai', 'documents'] as const
