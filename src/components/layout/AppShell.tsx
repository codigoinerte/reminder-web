import {
  CalendarClockIcon,
  LogOutIcon,
  PlusIcon,
  SettingsIcon,
  SparklesIcon,
} from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { BrandIcon } from '@/components/BrandIcon'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatPhone } from '@/lib/format'
import { STATE_META } from '@/lib/connection'
import { cn } from '@/lib/utils'
import { useConnection } from '@/whatsapp/ConnectionContext'

const NAV = [
  { to: '/', label: 'Recordatorios', icon: CalendarClockIcon, end: true },
  { to: '/asistente', label: 'Asistente IA', icon: SparklesIcon, end: false },
  { to: '/ajustes', label: 'Ajustes', icon: SettingsIcon, end: false },
]

const TITLES: Record<string, string> = {
  '/': 'Recordatorios',
  '/asistente': 'Asistente IA',
  '/ajustes': 'Ajustes',
}

export function AppShell() {
  const { pathname } = useLocation()
  return (
    <div className="flex h-dvh flex-col gap-3 p-3 md:flex-row md:p-4">
      <Rail />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <Header title={TITLES[pathname] ?? 'Recordatorios'} />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <Outlet />
        </main>
        <MobileNav />
      </div>
    </div>
  )
}

function Rail() {
  return (
    // En móvil la navegación pasa a la barra inferior (MobileNav), igual que en la app.
    <aside className="hidden shrink-0 items-center gap-2 rounded-[2rem] bg-panel p-2 ring-1 ring-border md:flex md:w-[76px] md:flex-col md:py-4">
      <div
        className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground md:mb-4"
        aria-hidden
      >
        <BrandIcon className="size-6" />
      </div>
      <nav className="flex gap-2 md:flex-col" aria-label="Principal">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <Tooltip key={to}>
            <TooltipTrigger
              render={
                <NavLink
                  to={to}
                  end={end}
                  aria-label={label}
                  className={({ isActive }) =>
                    cn(
                      'grid size-11 place-items-center rounded-full transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'bg-card text-muted-foreground ring-1 ring-border hover:text-foreground',
                    )
                  }
                />
              }
            >
              <Icon className="size-5" />
            </TooltipTrigger>
            <TooltipContent side="right">{label}</TooltipContent>
          </Tooltip>
        ))}
      </nav>
      <div className="ml-auto md:ml-0 md:mt-auto">
        <ThemeToggle className="flex-row md:flex-col" />
      </div>
    </aside>
  )
}

/** Barra inferior solo en móvil: Recordatorios · "+" central · Ajustes (como la app). */
function MobileNav() {
  const navigate = useNavigate()
  const item = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex h-full flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium transition-colors',
      isActive ? 'text-foreground' : 'text-muted-foreground',
    )
  return (
    <nav
      aria-label="Principal"
      className="grid h-16 shrink-0 grid-cols-3 items-center rounded-[2rem] bg-panel px-4 ring-1 ring-border md:hidden"
    >
      <NavLink to="/" end className={item}>
        {({ isActive }) => (
          <>
            <CalendarClockIcon className={cn('size-6', isActive && 'text-primary')} />
            Recordatorios
          </>
        )}
      </NavLink>
      <button
        type="button"
        aria-label="Nuevo recordatorio"
        onClick={() => navigate('/?nuevo=1')}
        className="mx-auto -mt-7 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background"
      >
        <PlusIcon className="size-7" />
      </button>
      <NavLink to="/ajustes" className={item}>
        {({ isActive }) => (
          <>
            <SettingsIcon className={cn('size-6', isActive && 'text-primary')} />
            Ajustes
          </>
        )}
      </NavLink>
    </nav>
  )
}

function Header({ title }: { title: string }) {
  const { phone, signOut } = useAuth()
  const { state } = useConnection()
  const navigate = useNavigate()
  const meta = STATE_META[state]
  const digits = (phone ?? '').slice(-2)

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 rounded-[2rem] bg-panel px-4 ring-1 ring-border md:h-16 md:gap-3 md:px-6">
      <h1 className="min-w-0 truncate text-lg font-semibold tracking-tight md:text-2xl">{title}</h1>

      <div className="ml-auto flex items-center gap-2 md:gap-3">
        <div className="hidden items-center gap-2 rounded-full bg-card px-3.5 py-1.5 text-sm ring-1 ring-border sm:flex">
          <span className={cn('size-2 rounded-full', meta.dot)} aria-hidden />
          <span className="text-muted-foreground">{meta.label}</span>
        </div>
        {/* En móvil solo el punto de estado (la etiqueta no cabe). */}
        <span
          className={cn('size-2.5 rounded-full sm:hidden', meta.dot)}
          role="status"
          aria-label={meta.label}
        />
        <ThemeToggle className="flex-row md:hidden [&_button]:size-8" />

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                className="h-10 gap-2 rounded-full bg-card pr-3 pl-1"
              />
            }
          >
            <span className="grid size-8 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
              {digits || '··'}
            </span>
            <span className="hidden text-sm sm:inline">{formatPhone(phone ?? '')}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{formatPhone(phone ?? '')}</DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('/asistente')}>
              <SparklesIcon /> Asistente IA
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate('/ajustes')}>
              <SettingsIcon /> Ajustes
            </DropdownMenuItem>
            <DropdownMenuItem onClick={signOut}>
              <LogOutIcon /> Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
