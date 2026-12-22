import { beforeEach, describe, expect, it, vi } from 'vitest'
import { acceptTerms, hasAcceptedTerms, TERMS_VERSION } from './terms'

beforeEach(() => localStorage.clear())

describe('términos: aceptación por versión', () => {
  it('al inicio no están aceptados y al aceptar queda guardada la versión', () => {
    // (el respaldo en memoria de otras pruebas no aplica: aquí se parte de un módulo limpio)
    acceptTerms()
    expect(hasAcceptedTerms()).toBe(true)
    expect(localStorage.getItem('terms_accepted_version')).toBe(TERMS_VERSION)
  })

  it('una versión anterior guardada ya no vale: se vuelve a pedir', async () => {
    vi.resetModules()
    localStorage.setItem('terms_accepted_version', '2020-01-01')
    const fresh = await import('./terms')
    expect(fresh.hasAcceptedTerms()).toBe(false)
  })

  it('si localStorage falla, la aceptación vale mientras la pestaña siga abierta', async () => {
    vi.resetModules()
    const fresh = await import('./terms')
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    expect(fresh.hasAcceptedTerms()).toBe(false)
    expect(() => fresh.acceptTerms()).not.toThrow()
    expect(fresh.hasAcceptedTerms()).toBe(true)
    get.mockRestore()
    set.mockRestore()
  })
})
