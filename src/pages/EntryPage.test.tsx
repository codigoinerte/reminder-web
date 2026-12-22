import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from 'next-themes'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '@/lib/api'
import { EntryPage } from './EntryPage'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  authState: vi.fn(),
}))
vi.mock('@/auth/AuthContext', () => ({
  useAuth: () => ({ login: vi.fn(), register: vi.fn(), signOut: vi.fn(), phone: null }),
}))
vi.mock('@/whatsapp/ConnectionContext', () => ({
  useConnection: () => ({ refresh: vi.fn() }),
}))

const authState = vi.mocked(api.authState)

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
  authState.mockReset()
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
