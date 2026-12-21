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

describe('EntryPage: límites de entrada', () => {
  it('el campo de número limita su largo', () => {
    setup()
    expect(screen.getByLabelText(/Tu número de WhatsApp/)).toHaveAttribute('maxlength', '20')
  })
})

describe('EntryPage: demasiados intentos (429)', () => {
  it('bloquea el botón y avisa cuánto esperar', async () => {
    failWith(() => new api.ApiError(429, 'Demasiados intentos, intenta más tarde', 540))
    const user = setup()

    await user.type(screen.getByLabelText(/Tu número de WhatsApp/), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Demasiados intentos. Inténtalo de nuevo en 9 minutos.',
    )
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()
  })

  it('usa 1 minuto si el navegador no pudo leer Retry-After', async () => {
    failWith(() => new api.ApiError(429, 'Demasiados intentos, intenta más tarde'))
    const user = setup()

    await user.type(screen.getByLabelText(/Tu número de WhatsApp/), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('en 1 minuto.')
  })

  it('se desbloquea cuando termina la espera', async () => {
    failWith(() => new api.ApiError(429, 'Demasiados intentos', 1))
    const user = setup()

    await user.type(screen.getByLabelText(/Tu número de WhatsApp/), '999111222')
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

    await user.type(screen.getByLabelText(/Tu número de WhatsApp/), '999111222')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Número inválido')
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled()
  })
})
