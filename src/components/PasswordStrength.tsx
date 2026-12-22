import { CheckIcon, CircleIcon } from 'lucide-react'
import { passwordChecks, passwordStrength } from '@/lib/password'
import { cn } from '@/lib/utils'

const BAR = ['bg-border', 'bg-destructive', 'bg-warning', 'bg-success'] as const

/** Barra de fortaleza y reglas que se van marcando mientras se escribe. */
export function PasswordStrength({ password }: { password: string }) {
  const { level, label } = passwordStrength(password)
  return (
    <div className="space-y-2" data-testid="password-strength">
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1" aria-hidden>
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={cn('h-1.5 flex-1 rounded-full transition-colors', n <= level ? BAR[level] : 'bg-border')}
            />
          ))}
        </div>
        <span role="status" aria-live="polite" className="w-16 text-right text-xs text-muted-foreground">
          {label}
        </span>
      </div>
      <ul className="space-y-1 text-xs">
        {passwordChecks(password).map((c) => (
          <li
            key={c.id}
            className={cn('flex items-center gap-1.5', c.ok ? 'text-success' : 'text-muted-foreground')}
          >
            {c.ok ? <CheckIcon className="size-3.5" /> : <CircleIcon className="size-3.5" />}
            {c.label}
            <span className="sr-only">{c.ok ? ' (cumplido)' : ' (pendiente)'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
