/** Asistente IA: tipos y textos del panel. Los límites son los mismos que valida el backend. */
export const AI_PROVIDERS = [
  { id: 'openrouter', name: 'OpenRouter', hint: 'Una sola clave para muchos modelos. Ejemplo: openrouter/auto' },
  { id: 'openai', name: 'OpenAI', hint: 'Usa «Ver modelos» para elegir uno disponible en tu cuenta.' },
  { id: 'gemini', name: 'Gemini', hint: 'Clave de Google AI Studio.' },
  { id: 'anthropic', name: 'Anthropic', hint: 'Clave de la consola de Claude.' },
] as const

export type AiProviderId = (typeof AI_PROVIDERS)[number]['id']

export type AiState = {
  enabled: boolean
  provider: AiProviderId | null
  instructions: string
  hourlyLimit: number
  dailyLimit: number
  /** El servidor pudo pedirle a WhatsApp que avise de los mensajes nuevos. */
  webhookOk: boolean
  consentRequired: boolean
  consentVersion: string
  /** Claves guardadas: el servidor solo devuelve los últimos 4 caracteres. */
  providers: { provider: AiProviderId; model: string; last4: string }[]
  usage: { hour: number; day: number }
}

export type AiPreferences = Pick<AiState, 'instructions' | 'hourlyLimit' | 'dailyLimit'>

export const AI_LIMITS = { instructions: 2000, hourly: 60, daily: 500, apiKey: 400, model: 120 } as const

/** Lo que se acepta al encender la IA. Si cambia, subir AI_CONSENT_VERSION en el backend. */
export const AI_CONSENT = [
  'Lo que escribas a la IA, y los mensajes que cites, se envían al proveedor que elijas (OpenRouter, OpenAI, Google o Anthropic), que los trata según sus propias condiciones. No envíes datos sensibles.',
  'Para detectar tus comandos, el servidor recibe un aviso de cada mensaje nuevo de tu WhatsApp. Solo atiende los de tu propio chat y, si los activas, los de los contactos que elijas y las preguntas con /chat de los grupos que elijas; los demás los descarta al instante, sin guardarlos ni enviarlos a la IA.',
  'El costo de las consultas se cobra en tu cuenta del proveedor.',
  'La IA puede equivocarse: verifica lo importante.',
  'WhatsApp puede restringir números que usan automatizaciones. Ese riesgo es tuyo.',
]

export const AI_COMMANDS = [
  ['/startai', 'Inicia un chat con la IA'],
  ['/endai', 'Lo cierra y borra la conversación'],
  ['/chat <pregunta>', 'Una sola pregunta, sin iniciar el chat'],
  ['/config', 'Muestra el estado y cambia de proveedor'],
  ['/config auto off', 'Apaga las respuestas automáticas (on: las enciende)'],
  ['/config grupos off', 'Apaga la IA en los grupos (on: la enciende)'],
  ['/ayuda', 'Lista los comandos'],
] as const

// ---- Respuestas automáticas a contactos ----

/** Días como en JavaScript: 0 = domingo. */
export type AutoSchedule = { days: number[]; from: string; to: string }

export type AutoContactInput = {
  name: string
  /** away = aviso fijo, sin IA. ai = responde la IA usando `text` como información. */
  mode: 'away' | 'ai'
  text: string
  enabled: boolean
  /** null = a cualquier hora. */
  schedule: AutoSchedule | null
  /** PDF que la IA puede usar con este contacto. */
  documentIds: string[]
}
export type AutoContact = AutoContactInput & { phone: string; pausedUntil: string | null }

export type AutoState = {
  enabled: boolean
  consentRequired: boolean
  consentVersion: string
  pauseMinutes: number
  dailyLimit: number
  usedToday: number
  maxContacts: number
  contacts: AutoContact[]
}

export const AUTO_LIMITS = { away: 1000, ai: 4000, name: 100, pauseMin: 5, pauseMax: 1440, daily: 500 } as const

/** Lo que se acepta al encenderlas. Si cambia, subir AUTO_CONSENT_VERSION en el backend. */
export const AUTO_CONSENT = [
  'Se enviarán mensajes desde tu WhatsApp, sin que los revises, a los contactos que agregues.',
  'En el modo IA, lo que esos contactos te escriban se envía a tu proveedor de IA. Avísales y pide su permiso cuando corresponda.',
  'La conversación se guarda cifrada hasta 24 horas, para que la IA la recuerde, y se borra si respondes tú.',
  'La IA puede equivocarse o decir algo que no querías. No escribas en la información nada que no le dirías a ese contacto.',
  'WhatsApp puede restringir números que usan automatizaciones, y aquí el riesgo es mayor. Ese riesgo es tuyo.',
]

// ---- PDF ----

export type AiDocument = { id: string; name: string; pages: number; ownChat: boolean; createdAt: string }
export type DocumentsState = { maxDocuments: number; maxLinked: number; documents: AiDocument[] }

export const PDF_MAX_BYTES = 10 * 1024 * 1024

// ---- IA en grupos ----

export type AiGroup = {
  groupId: string
  name: string
  /** me = solo el usuario puede preguntar. members = cualquiera del grupo. */
  who: 'me' | 'members'
  text: string
  enabled: boolean
  documentIds: string[]
}
export type GroupsState = {
  enabled: boolean
  consentRequired: boolean
  consentVersion: string
  maxGroups: number
  groups: AiGroup[]
}

export const GROUP_TEXT_MAX = 4000

/** Lo que se acepta al encenderlos. Si cambia, subir GROUPS_CONSENT_VERSION en el backend. */
export const GROUPS_CONSENT = [
  'La IA responderá desde tu WhatsApp, a la vista de todo el grupo y sin que lo revises.',
  'Solo atiende mensajes que empiecen con /chat. Esa pregunta, y el mensaje que cite, se envían a tu proveedor de IA. Avisa al grupo y pide permiso cuando corresponda.',
  'Si permites que pregunte cualquier miembro, las consultas se cobran en tu cuenta del proveedor.',
  'La IA puede equivocarse o decir algo que no querías. No escribas en la información, ni pongas en los PDF, nada que no compartirías con el grupo.',
  'WhatsApp puede restringir números que usan automatizaciones. Ese riesgo es tuyo.',
]

/** De lunes a domingo, con su número de JavaScript. */
export const WEEK = [
  [1, 'Lu', 'Lunes'],
  [2, 'Ma', 'Martes'],
  [3, 'Mi', 'Miércoles'],
  [4, 'Ju', 'Jueves'],
  [5, 'Vi', 'Viernes'],
  [6, 'Sá', 'Sábado'],
  [0, 'Do', 'Domingo'],
] as const

export function describeSchedule(s: AutoSchedule | null): string {
  if (!s) return 'A cualquier hora'
  const days = s.days.length === 7 ? 'Todos los días' : WEEK.filter(([d]) => s.days.includes(d)).map(([, short]) => short).join(', ')
  return `${days}, ${s.from} a ${s.to}`
}
