/**
 * Límites de entrada que aplica el formulario. El backend debe imponer los
 * mismos valores (la validación del cliente es comodidad, no seguridad).
 */
export const LIMITS = {
  title: 100,
  message: 1000,
  /** Máximo de horas por recordatorio. */
  times: 10,
  /** Máximo de variantes del mensaje. */
  variants: 10,
  /** Mínimo que acepta el backend al registrar. */
  passwordMin: 8,
  /** bcrypt solo usa los primeros 72 bytes de la contraseña. */
  passwordMax: 72,
  /** Número de teléfono con código de país, con espacios o guiones. */
  number: 20,
  /** Destinatarios por recordatorio si el servidor no informa otro (MAX_RECIPIENTS). */
  recipients: 5,
} as const
