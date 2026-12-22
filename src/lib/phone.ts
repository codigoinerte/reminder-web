import { COUNTRIES, splitDialCode, type Country } from './countries'

/** Máximo de dígitos de un número internacional (E.164), código de país incluido. */
export const MAX_TOTAL_DIGITS = 15

/** Mínimo de dígitos totales que acepta el backend. */
const MIN_TOTAL_DIGITS = 10

export const digitsOf = (text: string) => text.replace(/\D/g, '')

/** "999111222" -> "999 111 222"; "3001234567" -> "300 123 4567". */
export function formatNational(digits: string): string {
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)].filter(Boolean).join(' ')
}

/**
 * Interpreta lo que el usuario escribe o pega en el campo del número.
 *
 * - Quita espacios, guiones y paréntesis.
 * - Si el texto empieza por "+" (o "00"), trae código de país: se detecta y se cambia el país.
 * - Si no, solo se quita el prefijo del país ya elegido cuando el número es lo bastante largo
 *   (p. ej. "51999111222" en Perú), para que pegar el número completo funcione.
 */
export function parseNumberInput(
  raw: string,
  country: Country,
): { country: Country; national: string } {
  const trimmed = raw.trim()
  let digits = digitsOf(trimmed)
  const international = trimmed.startsWith('+') || trimmed.startsWith('00')
  if (trimmed.startsWith('00')) digits = digits.slice(2)

  let next = country
  if (international && digits) {
    if (digits.startsWith(country.dialCode)) {
      digits = digits.slice(country.dialCode.length)
    } else {
      const split = splitDialCode(digits)
      if (split.country) {
        next = split.country
        digits = split.local
      }
    }
  } else if (digits.startsWith(country.dialCode) && digits.length >= country.dialCode.length + 9) {
    digits = digits.slice(country.dialCode.length)
  }

  return { country: next, national: digits.slice(0, MAX_TOTAL_DIGITS - next.dialCode.length) }
}

/** Número completo, solo dígitos y con código de país: "51999111222". */
export const fullNumber = (country: Country, national: string) => country.dialCode + national

/** Mensaje de error si el número no es válido; null si lo es. */
export function numberError(country: Country, national: string): string | null {
  if (!national) return 'Ingresa tu número de WhatsApp.'
  if (country.code === 'PE' && national.length !== 9) {
    return 'Los números de Perú tienen 9 dígitos (por ejemplo, 999 111 222).'
  }
  const total = fullNumber(country, national).length
  if (total < MIN_TOTAL_DIGITS) return 'El número es demasiado corto. Revísalo.'
  if (total > MAX_TOTAL_DIGITS) return 'El número es demasiado largo. Revísalo.'
  return null
}

/**
 * País inicial según el idioma del navegador: solo si está en español ("es-CO" -> Colombia).
 * Un navegador en inglés no indica dónde está la persona, así que ahí se usa el país por defecto.
 */
export function countryFromLocale(language: string, fallback: Country): Country {
  const [lang, region] = language.split('-')
  if (lang.toLowerCase() !== 'es' || !region) return fallback
  return COUNTRIES.find((c) => c.code === region.toUpperCase()) ?? fallback
}

/**
 * Zonas horarias (IANA) de cada país del selector. Una entrada que termina en "/" es un
 * prefijo (por ejemplo, "America/Argentina/" cubre todas las provincias).
 */
const TIME_ZONES: Record<string, string[]> = {
  PE: ['America/Lima'],
  AR: ['America/Argentina/', 'America/Buenos_Aires', 'America/Cordoba', 'America/Mendoza'],
  BO: ['America/La_Paz'],
  BR: [
    'America/Sao_Paulo', 'America/Bahia', 'America/Fortaleza', 'America/Recife', 'America/Belem',
    'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Porto_Velho',
    'America/Rio_Branco', 'America/Maceio', 'America/Araguaina', 'America/Santarem',
    'America/Boa_Vista', 'America/Eirunepe', 'America/Noronha',
  ],
  CL: ['America/Santiago', 'America/Punta_Arenas', 'Pacific/Easter'],
  CO: ['America/Bogota'],
  CR: ['America/Costa_Rica'],
  CU: ['America/Havana'],
  DO: ['America/Santo_Domingo'],
  EC: ['America/Guayaquil', 'Pacific/Galapagos'],
  SV: ['America/El_Salvador'],
  ES: ['Europe/Madrid', 'Africa/Ceuta', 'Atlantic/Canary'],
  US: [
    'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
    'America/Phoenix', 'America/Anchorage', 'America/Detroit', 'America/Boise', 'America/Adak',
    'America/Indiana/', 'America/Kentucky/', 'America/North_Dakota/', 'Pacific/Honolulu',
  ],
  GT: ['America/Guatemala'],
  HN: ['America/Tegucigalpa'],
  MX: [
    'America/Mexico_City', 'America/Cancun', 'America/Merida', 'America/Monterrey',
    'America/Tijuana', 'America/Chihuahua', 'America/Hermosillo', 'America/Mazatlan',
    'America/Matamoros', 'America/Ojinaga', 'America/Bahia_Banderas', 'America/Ciudad_Juarez',
  ],
  NI: ['America/Managua'],
  PA: ['America/Panama'],
  PY: ['America/Asuncion'],
  PR: ['America/Puerto_Rico'],
  UY: ['America/Montevideo'],
  VE: ['America/Caracas'],
};

/** País de una zona horaria IANA ("America/Bogota" -> Colombia), o undefined si no se reconoce. */
export function countryFromTimeZone(timeZone: string): Country | undefined {
  if (!timeZone) return undefined
  const code = Object.keys(TIME_ZONES).find((c) =>
    TIME_ZONES[c].some((z) => (z.endsWith('/') ? timeZone.startsWith(z) : timeZone === z)),
  )
  return COUNTRIES.find((c) => c.code === code)
}

/**
 * País inicial del selector, sin servidor ni permisos: primero la zona horaria del dispositivo
 * (refleja dónde está la persona), luego el idioma si está en español y, si nada coincide, el
 * país por defecto.
 */
export function detectCountry(language: string, timeZone: string, fallback: Country): Country {
  return countryFromTimeZone(timeZone) ?? countryFromLocale(language, fallback)
}

/** `detectCountry` con los datos del navegador actual. */
export function detectBrowserCountry(fallback: Country): Country {
  const language = typeof navigator === 'undefined' ? '' : navigator.language
  let timeZone = ''
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    /* sin Intl: se usa solo el idioma */
  }
  return detectCountry(language, timeZone, fallback)
}
