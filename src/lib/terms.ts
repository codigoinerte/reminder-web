/**
 * Aceptación de los términos y condiciones. Solo vive en el navegador (no hay backend para
 * esto): se guarda la versión aceptada, así que al cambiar `TERMS_VERSION` se vuelve a pedir.
 */
export const TERMS_VERSION = '2026-12-26.2'
export const TERMS_UPDATED = '26 de diciembre de 2026'

const KEY = 'terms_accepted_version'

// Respaldo en memoria por si el navegador bloquea localStorage (modo privado estricto).
let memory: string | null = null

export function hasAcceptedTerms(): boolean {
  try {
    return localStorage.getItem(KEY) === TERMS_VERSION
  } catch {
    return memory === TERMS_VERSION
  }
}

export function acceptTerms(): void {
  memory = TERMS_VERSION
  try {
    localStorage.setItem(KEY, TERMS_VERSION)
  } catch {
    /* sin almacenamiento: vale solo mientras la pestaña siga abierta */
  }
}
