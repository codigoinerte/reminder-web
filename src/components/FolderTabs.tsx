import { Tabs as TabsPrimitive } from '@base-ui/react/tabs'
import { cn } from '@/lib/utils'

/**
 * Tabs con forma de carpeta que se funden con el panel de debajo (plantilla):
 * el tab activo usa el color del panel y dibuja esquinas cóncavas a los lados.
 * El primer tab no lleva esquina izquierda porque el panel es recto ahí.
 */
export const FolderTabs = TabsPrimitive.Root

export function FolderTabsList({ className, ...props }: TabsPrimitive.List.Props) {
  return (
    <TabsPrimitive.List
      className={cn(
        // Móvil: chips con scroll horizontal. md+: pestañas de carpeta.
        'relative z-10 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        'md:h-12 md:items-start md:gap-3 md:overflow-visible',
        className,
      )}
      {...props}
    />
  )
}

export function FolderTab({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      className={cn(
        'relative inline-flex h-9 flex-none items-center gap-2 rounded-full px-3.5 text-sm font-medium whitespace-nowrap md:h-full md:gap-2.5 md:rounded-t-3xl md:rounded-b-none md:px-5',
        'bg-card/60 text-muted-foreground transition-colors outline-none hover:bg-card/90',
        'focus-visible:ring-2 focus-visible:ring-ring',
        // Activo: mismo color que el panel, por encima de la fila y con 1px extra hacia abajo.
        'data-active:z-20 data-active:bg-primary data-active:text-primary-foreground data-active:hover:bg-primary',
        'md:data-active:h-[calc(100%+1px)] md:data-active:bg-panel md:data-active:text-foreground md:data-active:hover:bg-panel',
        // Esquinas cóncavas (izquierda no en el primero; derecha siempre).
        'md:data-active:before:absolute md:data-active:before:bottom-0 md:data-active:before:-left-3 md:data-active:before:size-3 md:data-active:before:content-[\'\'] md:data-active:before:pointer-events-none md:data-active:first:before:hidden',
        'md:data-active:before:bg-[radial-gradient(circle_at_top_left,transparent_0.75rem,var(--panel)_calc(0.75rem+0.5px))]',
        'md:data-active:after:absolute md:data-active:after:bottom-0 md:data-active:after:-right-3 md:data-active:after:size-3 md:data-active:after:content-[\'\'] md:data-active:after:pointer-events-none',
        'md:data-active:after:bg-[radial-gradient(circle_at_top_right,transparent_0.75rem,var(--panel)_calc(0.75rem+0.5px))]',
        className,
      )}
      {...props}
    />
  )
}
