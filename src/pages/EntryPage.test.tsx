import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from 'next-themes'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '@/lib/api'
import { hasAcceptedTerms } from '@/lib/terms'
import { EntryPage } from './EntryPage'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  authState: vi.fn(),
  authForgot: vi.fn(),
  // Nunca responde: basta con saber que se llegó a la vinculación, sin tocar la red.
  authConnect: vi.fn(() => new Promise(() => {})),
}))
const auth = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  resetPassword: vi.fn(),
  signOut: vi.fn(),
  phone: null,
}))
vi.mock('@/auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/whatsapp/ConnectionContext', () => ({
  useConnection: () => ({ refresh: vi.fn() }),
}))

const authState = vi.mocked(api.authState)
const authForgot = vi.mocked(api.authForgot)

function setup() {
  render(
    <ThemeProvider attribute="class">
      <EntryPage mode="entry" />
    </ThemeProvider>,
  )
  return userEvent.setup()
}

// La promesa rechazada se crea al llamar (no antes), para que no cuente como rechazo sin manejar.
const failWith = (make: () => Error) => {
  authState.mockImplementation(async () => {
    throw make()
  })
}

// Con llaves: lo que devuelve un beforeEach se ejecuta como limpieza, y devolver el mock lo llamaría.
beforeEach(() => {
  localStorage.clear()
  authState.mockReset()
  authForgot.mockReset()
  auth.login.mockReset()
  auth.resetPassword.mockReset()
})

const numberInput = () => screen.getByLabelText(/Tu número de WhatsApp/)

describe('EntryPage: número de teléfono', () => {
  it('ofrece teclado numérico y autocompletado del número nacional', () => {
    setup()
    expect(numberInput()).toHaveAttribute('inputmode', 'numeric')
    expect(numberInput()).toHaveAttribute('autocomplete', 'tel-national')
    expect(numberInput()).toHaveAttribute('enterkeyhint', 'go')
  })

  it('muestra el prefijo del país y empieza en Perú', () => {
    setup()
    expect(screen.getByRole('combobox', { name: 'País' })).toHaveTextContent('+51')
  })

  it('preselecciona el país según la zona horaria del dispositivo', () => {
    const spy = vi
      .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
      .mockReturnValue({ timeZone: 'America/Bogota' } as Intl.ResolvedDateTimeFormatOptions)
    setup()
    expect(screen.getByRole('combobox', { name: 'País' })).toHaveTextContent('+57')
    spy.mockRestore()
  })

  it('da formato mientras se escribe', async () => {
    const user = setup()
    await user.type(numberInput(), '999111222')
    expect(numberInput()).toHaveValue('999 111 222')
  })

  it('al pegar un número con +51 y símbolos deja solo los 9 dígitos', async () => {
    const user = setup()
    await user.click(numberInput())
    await user.paste('+51 (999) 111-222')
    expect(numberInput()).toHaveValue('999 111 222')
    expect(screen.getByRole('combobox', { name: 'País' })).toHaveTextContent('+51')
  })

  it('al pegar un número de otro país cambia el prefijo', async () => {
    const user = setup()
    await user.click(numberInput())
    await user.paste('+57 300 123 4567')
    expect(numberInput()).toHaveValue('300 123 4567')
    expect(screen.getByRole('combobox', { name: 'País' })).toHaveTextContent('+57')
  })

  it('envía el número completo con código de país', async () => {
    authState.mockResolvedValue({ state: 'close', registered: true })
    const user = setup()
    await user.type(numberInput(), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(authState).toHaveBeenCalledWith('51999111222')
    expect(await screen.findByLabelText(/Contraseña de \+51 999 111 222/)).toBeInTheDocument()
  })

  it('en el paso de contraseña se puede mostrar y ocultar con el ojo', async () => {
    authState.mockResolvedValue({ state: 'close', registered: true })
    const user = setup()
    await user.type(numberInput(), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    const field = await screen.findByLabelText(/Contraseña de/)
    expect(field).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(field).toHaveAttribute('type', 'text')
  })

  it('avisa si el número de Perú no tiene 9 dígitos, sin llamar al servidor', async () => {
    const user = setup()
    await user.type(numberInput(), '99911')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('9 dígitos')
    expect(authState).not.toHaveBeenCalled()
  })
})

describe('EntryPage: demasiados intentos (429)', () => {
  it('bloquea el botón y avisa cuánto esperar', async () => {
    failWith(() => new api.ApiError(429, 'Demasiados intentos, intenta más tarde', 540))
    const user = setup()

    await user.type(numberInput(), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Demasiados intentos. Inténtalo de nuevo en 9 minutos.',
    )
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()
  })

  it('usa 1 minuto si el navegador no pudo leer Retry-After', async () => {
    failWith(() => new api.ApiError(429, 'Demasiados intentos, intenta más tarde'))
    const user = setup()

    await user.type(numberInput(), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('en 1 minuto.')
  })

  it('se desbloquea cuando termina la espera', async () => {
    failWith(() => new api.ApiError(429, 'Demasiados intentos', 1))
    const user = setup()

    await user.type(numberInput(), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()

    // La cuenta atrás avanza cada segundo: tras 1 s el bloqueo termina.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled(), {
      timeout: 3000,
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('un error normal no bloquea el botón', async () => {
    failWith(() => new api.ApiError(400, 'Número inválido'))
    const user = setup()

    await user.type(numberInput(), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Número inválido')
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled()
  })
})

/** Escribe el número y avanza hasta el paso de contraseña (cuenta ya registrada). */
async function goToLogin(user: ReturnType<typeof setup>) {
  authState.mockResolvedValue({ state: 'close', registered: true })
  await user.type(numberInput(), '930299310')
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  await screen.findByLabelText(/Contraseña de/)
}

describe('EntryPage: iniciar sesión', () => {
  it('incluye un campo de usuario oculto para los gestores de contraseñas', async () => {
    const user = setup()
    await goToLogin(user)
    const username = document.querySelector('input[autocomplete="username"]') as HTMLInputElement
    expect(username).toHaveValue('+51930299310')
    expect(username).toHaveAttribute('aria-hidden', 'true')
  })

  it('permite cambiar de número y vuelve al paso 1', async () => {
    const user = setup()
    await goToLogin(user)
    await user.click(screen.getByRole('button', { name: 'Cambiar' }))
    expect(numberInput()).toBeInTheDocument()
  })

  it('tras un error devuelve el foco al campo con el texto seleccionado', async () => {
    auth.login.mockRejectedValue(new Error('Contraseña incorrecta'))
    const user = setup()
    await goToLogin(user)
    const field = screen.getByLabelText(/Contraseña de/) as HTMLInputElement
    await user.type(field, 'equivocada1')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Contraseña incorrecta')
    await waitFor(() => expect(field).toHaveFocus())
    expect(field.selectionStart).toBe(0)
    expect(field.selectionEnd).toBe('equivocada1'.length)
  })

  it('muestra «Entrando…» mientras envía', async () => {
    let resolve!: () => void
    auth.login.mockReturnValue(new Promise<void>((r) => (resolve = r)))
    const user = setup()
    await goToLogin(user)
    await user.type(screen.getByLabelText(/Contraseña de/), 'una-clave-1')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('button', { name: 'Entrando…' })).toBeDisabled()
    resolve()
  })
})

describe('EntryPage: crear contraseña', () => {
  async function goToCreate(user: ReturnType<typeof setup>) {
    authState.mockResolvedValue({ state: 'close', registered: false })
    await user.type(numberInput(), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    return screen.findByLabelText('Contraseña')
  }

  it('usa un solo campo, visible por defecto, con reglas y fortaleza', async () => {
    const user = setup()
    const field = await goToCreate(user)
    expect(field).toHaveAttribute('type', 'text')
    expect(screen.queryByLabelText(/Repite/)).not.toBeInTheDocument()
    expect(screen.getByText(/8 o más caracteres/)).toBeInTheDocument()

    await user.type(field, 'mi-clave-2026!')
    expect(screen.getByText('Fuerte')).toBeInTheDocument()
  })

  it('rechaza una contraseña común', async () => {
    const user = setup()
    const field = await goToCreate(user)
    await user.type(field, 'password123')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/muy común/)
  })

  it('exige aceptar los términos para crear la cuenta', async () => {
    const user = setup()
    const field = await goToCreate(user)
    await user.type(field, 'mi-clave-2026!')
    expect(screen.getByRole('checkbox', { name: /términos y condiciones/i })).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/aceptar los términos y condiciones/)
    expect(hasAcceptedTerms()).toBe(false)
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument() // no avanzó
  })

  it('al aceptar avanza a vincular WhatsApp y recuerda la aceptación', async () => {
    const user = setup()
    const field = await goToCreate(user)
    await user.type(field, 'mi-clave-2026!')
    await user.click(screen.getByRole('checkbox', { name: /términos y condiciones/i }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    await waitFor(() => expect(screen.queryByLabelText('Contraseña')).not.toBeInTheDocument())
    expect(hasAcceptedTerms()).toBe(true)
  })

  it('quien ya aceptó los términos los ve marcados', async () => {
    localStorage.setItem('terms_accepted_version', (await import('@/lib/terms')).TERMS_VERSION)
    const user = setup()
    await goToCreate(user)
    expect(screen.getByRole('checkbox', { name: /términos y condiciones/i })).toBeChecked()
  })

  it('el enlace abre el texto de los términos', async () => {
    const user = setup()
    await goToCreate(user)
    await user.click(screen.getByRole('button', { name: 'términos y condiciones' }))
    expect(await screen.findByText(/Eliminar tu cuenta y tus datos/)).toBeInTheDocument()
  })
})

describe('EntryPage: olvidé mi contraseña', () => {
  async function goToReset(user: ReturnType<typeof setup>) {
    authForgot.mockResolvedValue({ ok: true })
    await goToLogin(user)
    await user.click(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' }))
    await screen.findByLabelText('Código de WhatsApp')
  }

  it('pide el código al backend y muestra el paso de recuperación', async () => {
    const user = setup()
    await goToReset(user)
    expect(authForgot).toHaveBeenCalledWith('51930299310')
    expect(screen.getByRole('heading', { name: 'Recupera tu contraseña' })).toBeInTheDocument()
    expect(screen.getByLabelText('Código de WhatsApp')).toHaveAttribute('autocomplete', 'one-time-code')
  })

  it('avisa que el código llega al propio chat y que revise los archivados', async () => {
    const user = setup()
    await goToReset(user)
    const note = screen.getByRole('note')
    expect(note).toHaveTextContent(/propio chat/)
    expect(note).toHaveTextContent(/Mensaje a ti mismo/)
    expect(note).toHaveTextContent(/archivados/)
  })

  it('el código admite solo 6 dígitos', async () => {
    const user = setup()
    await goToReset(user)
    await user.type(screen.getByLabelText('Código de WhatsApp'), '12a3-45678')
    expect(screen.getByLabelText('Código de WhatsApp')).toHaveValue('123456')
  })

  it('cambia la contraseña con el código y la contraseña nueva', async () => {
    auth.resetPassword.mockResolvedValue(undefined)
    const user = setup()
    await goToReset(user)
    await user.type(screen.getByLabelText('Código de WhatsApp'), '123456')
    await user.type(screen.getByLabelText('Contraseña nueva'), 'mi-clave-2026!')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    await waitFor(() =>
      expect(auth.resetPassword).toHaveBeenCalledWith('51930299310', '123456', 'mi-clave-2026!'),
    )
  })

  it('no llama al servidor si el código está incompleto o la contraseña es común', async () => {
    const user = setup()
    await goToReset(user)
    await user.type(screen.getByLabelText('Código de WhatsApp'), '123')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('El código tiene 6 dígitos')

    await user.type(screen.getByLabelText('Código de WhatsApp'), '456')
    await user.type(screen.getByLabelText('Contraseña nueva'), 'qwerty123')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/muy común/)
    expect(auth.resetPassword).not.toHaveBeenCalled()
  })

  it('muestra el error del servidor (código incorrecto) y deja reintentar', async () => {
    auth.resetPassword.mockRejectedValue(new Error('Código incorrecto o vencido'))
    const user = setup()
    await goToReset(user)
    await user.type(screen.getByLabelText('Código de WhatsApp'), '000000')
    await user.type(screen.getByLabelText('Contraseña nueva'), 'mi-clave-2026!')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorrecto o vencido')
    expect(screen.getByRole('button', { name: 'Cambiar contraseña' })).toBeEnabled()
  })

  it('el reenvío espera 60 s y «Atrás» vuelve al inicio de sesión', async () => {
    const user = setup()
    await goToReset(user)
    expect(screen.getByRole('button', { name: /Reenviar en \d+ s/ })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /Atrás/ }))
    expect(screen.getByLabelText(/Contraseña de/)).toBeInTheDocument()
  })

  it('si el servidor no puede enviar el código, lo dice y se queda en el login', async () => {
    authForgot.mockRejectedValue(new Error('Tu WhatsApp no está conectado.'))
    const user = setup()
    await goToLogin(user)
    await user.click(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Tu WhatsApp no está conectado.')
    expect(screen.getByLabelText(/Contraseña de/)).toBeInTheDocument()
  })
})
