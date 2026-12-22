import { EyeIcon, EyeOffIcon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type Props = Omit<React.ComponentProps<typeof Input>, 'type'> & {
  /** Empieza mostrando la contraseña (útil al crearla, donde equivocarse a ciegas es peor). */
  defaultVisible?: boolean
}

/**
 * Campo de contraseña con ojo para mostrarla u ocultarla y aviso de Bloq Mayús.
 * El `ref` llega al `<input>` (React 19), para poder devolverle el foco tras un error.
 */
export function PasswordInput({ className, defaultVisible = false, onKeyDown, onKeyUp, onBlur, ...props }: Props) {
  const [visible, setVisible] = useState(defaultVisible)
  const [caps, setCaps] = useState(false)
  const label = visible ? 'Ocultar contraseña' : 'Mostrar contraseña'
  const track = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false)

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Input
          {...props}
          type={visible ? 'text' : 'password'}
          className={cn('pr-12', className)}
          onKeyDown={(e) => {
            track(e)
            onKeyDown?.(e)
          }}
          onKeyUp={(e) => {
            track(e)
            onKeyUp?.(e)
          }}
          onBlur={(e) => {
            setCaps(false)
            onBlur?.(e)
          }}
        />
        <button
          type="button"
          aria-label={label}
          aria-pressed={visible}
          title={label}
          // No le quita el foco al campo: en móvil el teclado se queda abierto.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-lg text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? <EyeOffIcon className="size-5" /> : <EyeIcon className="size-5" />}
        </button>
      </div>
      {caps && (
        <p role="status" className="flex items-center gap-1.5 text-xs text-warning">
          <TriangleAlertIcon className="size-3.5" /> Bloq Mayús está activado
        </p>
      )}
    </div>
  )
}
