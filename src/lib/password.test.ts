import { describe, expect, it } from 'vitest'
import { isCommonPassword, passwordChecks, passwordError, passwordStrength } from './password'

describe('password', () => {
  it('rechaza las demasiado cortas y las comunes, sin distinguir mayúsculas', () => {
    expect(passwordError('abc123')).toMatch(/al menos 8/)
    expect(passwordError('Password123')).toMatch(/común/)
    expect(isCommonPassword('QWERTY123')).toBe(true)
    expect(passwordError('mi-clave-2026')).toBeNull()
  })

  it('marca cada regla por separado', () => {
    const ok = (p: string) => Object.fromEntries(passwordChecks(p).map((c) => [c.id, c.ok]))
    expect(ok('abcdefgh')).toEqual({ length: true, mix: false, common: true })
    expect(ok('abc12345')).toEqual({ length: true, mix: true, common: false })
    expect(ok('')).toEqual({ length: false, mix: false, common: false })
  })

  it('clasifica la fortaleza', () => {
    expect(passwordStrength('').level).toBe(0)
    expect(passwordStrength('abc').level).toBe(1)
    expect(passwordStrength('password').level).toBe(1)
    expect(passwordStrength('abcdefgh').level).toBe(2)
    expect(passwordStrength('mi-clave-2026!').level).toBe(3)
  })
})
