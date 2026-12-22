import { LIMITS } from '@/lib/limits'

/**
 * Contraseñas muy comunes que se rechazan. El backend aplica la misma lista (la del cliente es
 * comodidad: evita un viaje al servidor; la defensa real está en el servidor).
 */
export const COMMON_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', '123123123', '11111111', '00000000', '87654321',
  'password', 'password1', 'password123', 'passw0rd', 'qwerty123', 'qwertyuiop', 'qwerty12',
  'abc12345', 'abcd1234', 'iloveyou', 'admin123', 'welcome1', 'letmein1', 'monkey123',
  'contraseña', 'contrasena', 'contraseña1', 'contrasena1', 'contrasena123', 'peru1234',
  'whatsapp', 'whatsapp1', 'whatsapp123', 'recordatorio', 'recordatorios',
])

export type PasswordCheck = { id: 'length' | 'mix' | 'common'; label: string; ok: boolean }

export function isCommonPassword(password: string): boolean {
  return COMMON_PASSWORDS.has(password.toLowerCase())
}

/** Reglas visibles al crear la contraseña. */
export function passwordChecks(password: string): PasswordCheck[] {
  return [
    { id: 'length', label: `${LIMITS.passwordMin} o más caracteres`, ok: password.length >= LIMITS.passwordMin },
    { id: 'mix', label: 'Mezcla letras y números', ok: /[a-zA-ZñÑáéíóúÁÉÍÓÚ]/.test(password) && /\d/.test(password) },
    { id: 'common', label: 'No es una contraseña común', ok: password.length > 0 && !isCommonPassword(password) },
  ]
}

/** Error bloqueante (lo que rechazaría el backend), o null si se puede enviar. */
export function passwordError(password: string): string | null {
  if (password.length < LIMITS.passwordMin) {
    return `La contraseña debe tener al menos ${LIMITS.passwordMin} caracteres.`
  }
  if (isCommonPassword(password)) {
    return 'Esa contraseña es muy común. Elige otra más difícil de adivinar.'
  }
  return null
}

export type Strength = { level: 0 | 1 | 2 | 3; label: string }

/** 0 = vacía, 1 = débil, 2 = aceptable, 3 = fuerte. */
export function passwordStrength(password: string): Strength {
  if (!password) return { level: 0, label: '' }
  const checks = passwordChecks(password)
  if (!checks[0].ok || !checks[2].ok) return { level: 1, label: 'Débil' }
  let score = 0
  if (checks[1].ok) score++
  if (password.length >= 12) score++
  if (/[^a-zA-Z0-9ñÑáéíóúÁÉÍÓÚ]/.test(password)) score++
  if (score >= 2) return { level: 3, label: 'Fuerte' }
  return { level: 2, label: 'Aceptable' }
}
