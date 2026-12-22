import { describe, expect, it } from 'vitest'
import { countryByCode, DEFAULT_COUNTRY } from './countries'
import {
  countryFromLocale,
  countryFromTimeZone,
  detectCountry,
  formatNational,
  fullNumber,
  numberError,
  parseNumberInput,
} from './phone'

const PE = DEFAULT_COUNTRY
const CO = countryByCode('CO')!
const US = countryByCode('US')!

describe('formatNational', () => {
  it('agrupa de 3 en 3', () => {
    expect(formatNational('')).toBe('')
    expect(formatNational('99')).toBe('99')
    expect(formatNational('999111')).toBe('999 111')
    expect(formatNational('999111222')).toBe('999 111 222')
    expect(formatNational('3001234567')).toBe('300 123 4567')
  })
})

describe('parseNumberInput', () => {
  it('deja solo los dígitos', () => {
    expect(parseNumberInput('999-111 222', PE)).toEqual({ country: PE, national: '999111222' })
    expect(parseNumberInput('(999) 111.222', PE).national).toBe('999111222')
  })

  it('ignora las letras', () => {
    expect(parseNumberInput('9a9b9', PE).national).toBe('999')
  })

  it('quita el prefijo del país elegido cuando se pega el número completo', () => {
    expect(parseNumberInput('51999111222', PE).national).toBe('999111222')
    expect(parseNumberInput('51 999 111 222', PE).national).toBe('999111222')
  })

  it('no confunde un número corto que empieza como el prefijo', () => {
    expect(parseNumberInput('519', PE).national).toBe('519')
    expect(parseNumberInput('51999', PE).national).toBe('51999')
  })

  it('con "+" quita el prefijo del país actual', () => {
    expect(parseNumberInput('+51 999 111 222', PE)).toEqual({ country: PE, national: '999111222' })
  })

  it('con "+" detecta otro país y lo cambia', () => {
    const r = parseNumberInput('+57 300 123 4567', PE)
    expect(r.country.code).toBe('CO')
    expect(r.national).toBe('3001234567')
  })

  it('con "00" se trata como internacional', () => {
    const r = parseNumberInput('0057 300 123 4567', PE)
    expect(r.country.code).toBe('CO')
    expect(r.national).toBe('3001234567')
  })

  it('con "+1" prefiere el país actual si comparte prefijo', () => {
    expect(parseNumberInput('+1 555 123 4567', US).country.code).toBe('US')
  })

  it('limita el total a 15 dígitos con el código de país', () => {
    expect(parseNumberInput('1234567890123456789', PE).national).toHaveLength(13)
  })

  it('un campo vacío da un número vacío', () => {
    expect(parseNumberInput('', PE).national).toBe('')
  })
})

describe('numberError', () => {
  it('pide el número si está vacío', () => {
    expect(numberError(PE, '')).toMatch(/Ingresa/)
  })

  it('en Perú exige 9 dígitos', () => {
    expect(numberError(PE, '99911122')).toMatch(/9 dígitos/)
    expect(numberError(PE, '9991112223')).toMatch(/9 dígitos/)
    expect(numberError(PE, '999111222')).toBeNull()
  })

  it('en otros países valida el total (código incluido)', () => {
    expect(numberError(CO, '30012')).toMatch(/corto/)
    expect(numberError(CO, '3001234567')).toBeNull()
  })
})

describe('fullNumber y país del dispositivo', () => {
  it('junta el código de país y el número', () => {
    expect(fullNumber(PE, '999111222')).toBe('51999111222')
  })

  it('elige el país por el idioma del navegador', () => {
    expect(countryFromLocale('es-CO', PE).code).toBe('CO')
    expect(countryFromLocale('es-PE', CO).code).toBe('PE')
  })

  it('cae en el país por defecto si no hay región o no está en la lista', () => {
    expect(countryFromLocale('es', PE).code).toBe('PE')
    expect(countryFromLocale('es-ZZ', PE).code).toBe('PE')
  })

  it('ignora el idioma si no es español (un navegador en inglés no indica dónde estás)', () => {
    expect(countryFromLocale('en-US', PE).code).toBe('PE')
    expect(countryFromLocale('pt-BR', PE).code).toBe('PE')
  })
})

describe('detección del país', () => {
  it('reconoce la zona horaria de cada país', () => {
    expect(countryFromTimeZone('America/Lima')?.code).toBe('PE')
    expect(countryFromTimeZone('America/Bogota')?.code).toBe('CO')
    expect(countryFromTimeZone('America/Argentina/Cordoba')?.code).toBe('AR')
    expect(countryFromTimeZone('America/Sao_Paulo')?.code).toBe('BR')
    expect(countryFromTimeZone('America/Indiana/Indianapolis')?.code).toBe('US')
    expect(countryFromTimeZone('Europe/Madrid')?.code).toBe('ES')
  })

  it('devuelve undefined si la zona no está en la lista o viene vacía', () => {
    expect(countryFromTimeZone('Asia/Tokyo')).toBeUndefined()
    expect(countryFromTimeZone('UTC')).toBeUndefined()
    expect(countryFromTimeZone('')).toBeUndefined()
  })

  it('la zona horaria manda sobre el idioma', () => {
    expect(detectCountry('es-MX', 'America/Lima', CO).code).toBe('PE')
  })

  it('sin zona reconocida usa el idioma en español, y si no, el país por defecto', () => {
    expect(detectCountry('es-CL', 'UTC', PE).code).toBe('CL')
    expect(detectCountry('en-US', 'UTC', PE).code).toBe('PE')
    expect(detectCountry('en-US', 'Asia/Tokyo', CO).code).toBe('CO')
  })
})
