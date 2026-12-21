import { MoonIcon, SunIcon } from 'lucide-react'
import { useTheme } from 'next-themes'
import { cn } from '@/lib/utils'

/** Píldora vertical luna/sol, como en la plantilla. */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme === 'dark'

  const item = (active: boolean) =>
    cn(
      'grid size-9 place-items-center rounded-full transition-colors',
      active
        ? 'bg-primary text-primary-foreground shadow-sm'
        : 'text-muted-foreground hover:text-foreground',
    )

  return (
    <div
      role="group"
      aria-label="Tema"
      className={cn(
        'flex flex-col gap-1 rounded-full bg-card p-1 ring-1 ring-border',
        className,
      )}
    >
      <button
        type="button"
        aria-label="Modo oscuro"
        aria-pressed={dark}
        className={item(dark)}
        onClick={() => setTheme('dark')}
      >
        <MoonIcon className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Modo claro"
        aria-pressed={!dark}
        className={item(!dark)}
        onClick={() => setTheme('light')}
      >
        <SunIcon className="size-4" />
      </button>
    </div>
  )
}
