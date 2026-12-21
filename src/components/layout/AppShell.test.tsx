import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from 'next-themes'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppShell } from './AppShell'

const signOut = vi.fn()

vi.mock('@/auth/AuthContext', () => ({
  useAuth: () => ({ phone: '51999888777', signOut }),
}))
vi.mock('@/whatsapp/ConnectionContext', () => ({
  useConnection: () => ({ state: 'open' }),
}))

function Where({ label }: { label: string }) {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{`${label} ${pathname}${search}`}</p>
}

function renderShell(entry = '/') {
  render(
    <ThemeProvider attribute="class" defaultTheme="dark">
      <TooltipProvider>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<Where label="inicio" />} />
              <Route path="ajustes" element={<Where label="ajustes" />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </TooltipProvider>
    </ThemeProvider>,
  )
  return userEvent.setup()
}

// jsdom no aplica los breakpoints de Tailwind: la barra lateral (md+) y la inferior (móvil) están ambas en el DOM.
const mobileNav = () =>
  screen
    .getAllByRole('navigation', { name: 'Principal' })
    .find((n) => within(n).queryByRole('button', { name: 'Nuevo recordatorio' }))!

beforeEach(() => vi.clearAllMocks())

describe('AppShell', () => {
  it('muestra el título de la pantalla actual y el contenido de la ruta', () => {
    renderShell('/')
    expect(screen.getByRole('heading', { name: 'Recordatorios' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('inicio /')
  })

  it('cambia el título en Ajustes', () => {
    renderShell('/ajustes')
    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeInTheDocument()
  })

  describe('barra inferior (móvil)', () => {
    it('tiene Recordatorios, "+" y Ajustes', () => {
      renderShell()
      const nav = within(mobileNav())
      expect(nav.getByRole('link', { name: /Recordatorios/ })).toBeInTheDocument()
      expect(nav.getByRole('button', { name: 'Nuevo recordatorio' })).toBeInTheDocument()
      expect(nav.getByRole('link', { name: /Ajustes/ })).toBeInTheDocument()
    })

    it('"Ajustes" navega a /ajustes', async () => {
      const user = renderShell()
      await user.click(within(mobileNav()).getByRole('link', { name: /Ajustes/ }))
      expect(screen.getByTestId('where')).toHaveTextContent('ajustes /ajustes')
    })

    it('el "+" navega a /?nuevo=1, desde cualquier pantalla', async () => {
      const user = renderShell('/ajustes')
      await user.click(within(mobileNav()).getByRole('button', { name: 'Nuevo recordatorio' }))
      expect(screen.getByTestId('where')).toHaveTextContent('inicio /?nuevo=1')
    })
  })

  describe('menú del avatar', () => {
    it('se abre sin errores y muestra el número, Ajustes y Cerrar sesión', async () => {
      const user = renderShell()
      await user.click(screen.getByRole('button', { name: /77/ }))
      const menu = within(await screen.findByRole('menu'))
      expect(menu.getByText('+51 999 888 777')).toBeInTheDocument()
      expect(menu.getByRole('menuitem', { name: /Ajustes/ })).toBeInTheDocument()
      expect(menu.getByRole('menuitem', { name: /Cerrar sesión/ })).toBeInTheDocument()
    })

    it('"Cerrar sesión" llama a signOut', async () => {
      const user = renderShell()
      await user.click(screen.getByRole('button', { name: /77/ }))
      await user.click(await screen.findByRole('menuitem', { name: /Cerrar sesión/ }))
      expect(signOut).toHaveBeenCalledTimes(1)
    })

    it('"Ajustes" del menú navega a /ajustes', async () => {
      const user = renderShell()
      await user.click(screen.getByRole('button', { name: /77/ }))
      await user.click(await screen.findByRole('menuitem', { name: /Ajustes/ }))
      expect(screen.getByTestId('where')).toHaveTextContent('ajustes /ajustes')
    })
  })
})
