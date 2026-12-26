/**
 * Cliente HTTP hacia el backend (mismo contrato que usa la app móvil).
 * La web nunca habla con Evolution: todo pasa por el backend.
 */
import { API_BASE_URL } from '@/config'
import type {
  AiGroup,
  AiPreferences,
  AiProviderId,
  AiState,
  AutoContactInput,
  AutoState,
  DocumentsState,
  GroupsState,
} from './ai'
import { parseRetryAfter } from './retry'
import type {
  ConnectionState,
  Schedule,
  ScheduleInput,
  WhatsAppGroup,
  WhatsAppStatus,
} from './types'

let authToken: string | null = null
export function setAuthToken(token: string | null) {
  authToken = token
}

// Se dispara cuando una petición AUTENTICADA recibe 401 (JWT de 7 días vencido).
let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

/** Error con el status HTTP para que la UI distinga 401/404/etc. */
export class ApiError extends Error {
  status: number
  /** Segundos que indica `Retry-After` en un 429 (si el navegador pudo leer la cabecera). */
  retryAfter?: number
  constructor(status: number, message: string, retryAfter?: number) {
    super(message)
    this.status = status
    this.retryAfter = retryAfter
  }
}

const REQUEST_TIMEOUT_MS = 12000

async function request<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) ?? {}),
  }
  // Solo declaramos JSON si hay body: un body vacío con Content-Type JSON
  // hace que el backend responda 400 (entity.parse.failed).
  if (options.body != null) headers['Content-Type'] ??= 'application/json'
  const wasAuthenticated = !!authToken
  if (authToken) headers.Authorization = `Bearer ${authToken}`

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') {
      throw new ApiError(0, 'Tiempo de espera agotado. Revisa tu conexión.')
    }
    throw new ApiError(0, 'No se pudo conectar con el servidor.')
  } finally {
    clearTimeout(timeout)
  }

  const text = await res.text()
  const body: unknown = text ? safeJson(text) : undefined
  if (!res.ok) {
    if (res.status === 401 && wasAuthenticated) onUnauthorized?.()
    const msg =
      body && typeof body === 'object' && 'error' in body
        ? String((body as { error: unknown }).error)
        : `HTTP ${res.status}`
    const retryAfter =
      res.status === 429 ? parseRetryAfter(res.headers.get('Retry-After')) : undefined
    throw new ApiError(res.status, msg, retryAfter)
  }
  return body as T
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

// ---- Auth ----

export type PairingResult = {
  pairingCode: string | null
  state: ConnectionState
}

export const authConnect = (number: string) =>
  request<PairingResult>('/auth/connect', {
    method: 'POST',
    body: JSON.stringify({ number }),
  })

/** Cancela una vinculación en curso (borra la instancia temporal). */
export const authCancel = (number: string) =>
  request<{ ok: boolean }>('/auth/cancel', {
    method: 'POST',
    body: JSON.stringify({ number }),
  })

export const authState = (number: string) =>
  request<{ state: ConnectionState; registered: boolean }>(
    `/auth/state?number=${encodeURIComponent(number)}`,
  )

export const authRegister = (number: string, password: string) =>
  request<{ token: string; phone: string }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ number, password }),
  })

export const authLogin = (number: string, password: string) =>
  request<{ token: string; phone: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ number, password }),
  })

/** Pide un código de 6 dígitos que llega al propio WhatsApp de la cuenta (recuperar contraseña). */
export const authForgot = (number: string) =>
  request<{ ok: boolean }>('/auth/forgot', {
    method: 'POST',
    body: JSON.stringify({ number }),
  })

/** Cambia la contraseña con el código recibido y abre sesión. */
export const authReset = (number: string, code: string, password: string) =>
  request<{ token: string; phone: string }>('/auth/reset', {
    method: 'POST',
    body: JSON.stringify({ number, code, password }),
  })

// ---- Schedules ----

export const listSchedules = () => request<Schedule[]>('/schedules')

export const createSchedule = (input: ScheduleInput) =>
  request<Schedule>('/schedules', {
    method: 'POST',
    body: JSON.stringify(input),
  })

export const updateSchedule = (id: string, input: ScheduleInput) =>
  request<Schedule>(`/schedules/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })

export const deleteSchedule = (id: string) =>
  request<void>(`/schedules/${id}`, { method: 'DELETE' })

export const toggleSchedule = (id: string, enabled: boolean) =>
  request<Schedule>(`/schedules/${id}/enabled`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  })

// ---- WhatsApp ----

export const getWhatsAppStatus = () =>
  request<WhatsAppStatus>('/whatsapp/status')

export type WhatsAppContact = { number: string; name: string }

/** Contactos de la instancia de WhatsApp. [] si no está conectado. */
export async function getWhatsAppContacts(): Promise<WhatsAppContact[]> {
  try {
    const res = await request<{ contacts: WhatsAppContact[] }>(
      '/whatsapp/contacts',
    )
    return res.contacts ?? []
  } catch (e) {
    // 409 = WhatsApp no conectado: lo tratamos como lista vacía.
    if (e instanceof ApiError && e.status === 409) return []
    throw e
  }
}

/** Listar grupos obliga a WhatsApp a sincronizar (~10 s, hasta 1 min tras reconectar). */
const GROUPS_TIMEOUT_MS = 45_000

/** Error de «grupos» con el motivo, para que la UI explique qué hacer. */
export type GroupsFailure = 'disconnected' | 'syncing'

/**
 * Grupos donde el usuario puede escribir (los «solo administradores» no vienen). El servidor
 * tarda ~10 s en la primera consulta y la cachea 10 min; `refresh` fuerza una nueva.
 */
export async function getWhatsAppGroups(refresh = false): Promise<WhatsAppGroup[]> {
  try {
    const res = await request<{ groups: WhatsAppGroup[] }>(
      `/whatsapp/groups${refresh ? '?refresh=1' : ''}`,
      {},
      GROUPS_TIMEOUT_MS,
    )
    return res.groups ?? []
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) throw new GroupsError('disconnected')
    if (e instanceof ApiError && e.status === 503) throw new GroupsError('syncing')
    throw e
  }
}

export class GroupsError extends Error {
  reason: GroupsFailure
  constructor(reason: GroupsFailure) {
    super(reason)
    this.reason = reason
  }
}

/** Límites configurados en el servidor (.env). */
export const getLimits = () => request<{ maxRecipients: number }>('/schedules/limits')

export const reconnectWhatsApp = () =>
  request<PairingResult>('/whatsapp/reconnect', { method: 'POST' })

export const logoutWhatsApp = () =>
  request<void>('/whatsapp/logout', { method: 'DELETE' })

export const deleteAccount = () =>
  request<void>('/whatsapp/account', { method: 'DELETE' })

// ---- Asistente IA ----

/** El proveedor puede tardar: el servidor espera hasta 60 s. */
const AI_TIMEOUT_MS = 65_000

const put = (body: unknown): RequestInit => ({ method: 'PUT', body: JSON.stringify(body) })

/** null = este servidor no tiene el asistente activado (sus rutas no existen). */
export async function getAiState(): Promise<AiState | null> {
  try {
    return await request<AiState>('/ai/settings')
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

export const saveAiPreferences = (p: AiPreferences) => request<AiState>('/ai/settings', put(p))

export const setAiEnabled = (enabled: boolean, consentVersion?: string) =>
  request<AiState>('/ai/enabled', put({ enabled, consentVersion }), 20_000)

export const setAiActive = (provider: AiProviderId) => request<AiState>('/ai/active', put({ provider }))

/** Sin `apiKey` solo cambia el modelo y conserva la clave guardada. */
export const saveAiProvider = (provider: AiProviderId, data: { apiKey?: string; model: string }) =>
  request<AiState>(`/ai/providers/${provider}`, put(data))

export const deleteAiProvider = (provider: AiProviderId) =>
  request<AiState>(`/ai/providers/${provider}`, { method: 'DELETE' })

export const testAiProvider = (provider: AiProviderId) =>
  request<{ ok: boolean }>(`/ai/providers/${provider}/test`, { method: 'POST' }, AI_TIMEOUT_MS)

export const listAiModels = (provider: AiProviderId) =>
  request<{ models: string[] }>(`/ai/providers/${provider}/models`, {}, AI_TIMEOUT_MS)

export const getAutoState = () => request<AutoState>('/ai/auto')

export const setAutoEnabled = (enabled: boolean, consentVersion?: string) =>
  request<AutoState>('/ai/auto', put({ enabled, consentVersion }))

export const saveAutoPreferences = (p: { pauseMinutes: number; dailyLimit: number }) =>
  request<AutoState>('/ai/auto/settings', put(p))

export const saveAutoContact = (phone: string, c: AutoContactInput) =>
  request<AutoState>(`/ai/auto/contacts/${encodeURIComponent(phone)}`, put(c))

export const deleteAutoContact = (phone: string) =>
  request<AutoState>(`/ai/auto/contacts/${encodeURIComponent(phone)}`, { method: 'DELETE' })

export const resumeAutoContact = (phone: string) =>
  request<AutoState>(`/ai/auto/contacts/${encodeURIComponent(phone)}/resume`, { method: 'POST' })

export const getGroupsState = () => request<GroupsState>('/ai/groups')

export const setGroupsEnabled = (enabled: boolean, consentVersion?: string) =>
  request<GroupsState>('/ai/groups', put({ enabled, consentVersion }))

export const saveAiGroup = ({ groupId, ...g }: AiGroup) =>
  request<GroupsState>(`/ai/groups/${encodeURIComponent(groupId)}`, put(g))

export const deleteAiGroup = (groupId: string) =>
  request<GroupsState>(`/ai/groups/${encodeURIComponent(groupId)}`, { method: 'DELETE' })

export const getDocuments = () => request<DocumentsState>('/ai/documents')

/** Subir y leer un PDF grande puede tardar con una conexión lenta. */
export const uploadDocument = (file: File) =>
  request<DocumentsState>(
    `/ai/documents?name=${encodeURIComponent(file.name.slice(0, 200))}`,
    { method: 'POST', body: file, headers: { 'Content-Type': 'application/pdf' } },
    120_000,
  )

export const setDocumentOwnChat = (id: string, ownChat: boolean) =>
  request<DocumentsState>(`/ai/documents/${encodeURIComponent(id)}`, put({ ownChat }))

export const deleteDocument = (id: string) =>
  request<DocumentsState>(`/ai/documents/${encodeURIComponent(id)}`, { method: 'DELETE' })
