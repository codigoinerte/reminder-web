import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TERMS_VERSION } from '@/lib/terms'
import App from './App'

const auth = vi.hoisted(() => ({ isAuthenticated: true, signOut: vi.fn() }))
vi.mock('@/auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/whatsapp/ConnectionContext', () => ({
  useConnection: () => ({ checking: false, forceReconnect: false }),
}))
vi.mock('@/pages/EntryPage', () => ({ EntryPage: () => <p>Pantalla de entrada</p> }))
vi.mock('@/components/layout/AppShell', async () => {
  const { Outlet } = await import('react-router-dom')
  return { AppShell: () => <Outlet /> }
})
vi.mock('@/pages/SchedulesPage', () => ({ SchedulesPage: () => <p>Mis recordatorios</p> }))
vi.mock('@/pages/SettingsPage', () => ({ SettingsPage: () => <p>Ajustes</p> }))

const setup = () =>
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )

beforeEach(() => {
  localStorage.clear()
  auth.isAuthenticated = true
  auth.signOut.mockReset()
})

describe('App: términos y condiciones', () => {
  it('con sesión pero sin haberlos aceptado, muestra los términos en vez de la app', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Términos y condiciones' })).toBeInTheDocument()
    expect(screen.queryByText('Mis recordatorios')).not.toBeInTheDocument()
  })

  it('al aceptar entra a la app y lo recuerda', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('checkbox', { name: /términos y condiciones/i }))
    await user.click(screen.getByRole('button', { name: 'Aceptar y continuar' }))
    expect(await screen.findByText('Mis recordatorios')).toBeInTheDocument()
    expect(localStorage.getItem('terms_accepted_version')).toBe(TERMS_VERSION)
  })

  it('si ya los aceptó, entra directo', () => {
    localStorage.setItem('terms_accepted_version', TERMS_VERSION)
    setup()
    expect(screen.getByText('Mis recordatorios')).toBeInTheDocument()
  })

  it('una versión antigua aceptada se vuelve a pedir', () => {
    localStorage.setItem('terms_accepted_version', '2020-01-01')
    setup()
    expect(screen.getByRole('heading', { name: 'Términos y condiciones' })).toBeInTheDocument()
  })

  it('sin sesión no se muestra la puerta: va al flujo de entrada (ahí se acepta al crear la cuenta)', () => {
    auth.isAuthenticated = false
    setup()
    expect(screen.getByText('Pantalla de entrada')).toBeInTheDocument()
  })

  it('permite cerrar sesión sin aceptar', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(auth.signOut).toHaveBeenCalled()
  })
})
