import { CalendarPlusIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ScheduleCard } from '@/components/ScheduleCard'
import { ScheduleSheet } from '@/components/ScheduleSheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { FolderTab, FolderTabs, FolderTabsList } from '@/components/FolderTabs'
import { useSchedules, useToggleSchedule } from '@/lib/queries'
import { decorate, filterByTab, type ScheduleTab } from '@/lib/schedule'
import type { Schedule } from '@/lib/types'
import { cn } from '@/lib/utils'

const TABS: { value: ScheduleTab; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: 'upcoming', label: 'Próximos' },
  { value: 'all', label: 'Todos' },
  { value: 'paused', label: 'Pausados' },
]

const EMPTY: Record<ScheduleTab, { title: string; text: string }> = {
  today: { title: 'Nada para hoy', text: 'No tienes mensajes programados para hoy.' },
  upcoming: { title: 'Sin próximos envíos', text: 'Crea un recordatorio y aparecerá aquí.' },
  all: { title: 'Aún no hay recordatorios', text: 'Programa tu primer mensaje de WhatsApp.' },
  paused: { title: 'Nada en pausa', text: 'Los recordatorios que pauses aparecerán aquí.' },
}

export function SchedulesPage() {
  const [tab, setTab] = useState<ScheduleTab>('today')
  const [editing, setEditing] = useState<Schedule | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const { data, isLoading, isError, refetch, isFetching } = useSchedules()
  const toggle = useToggleSchedule()
  const [params, setParams] = useSearchParams()

  // El botón "+" de la barra inferior (móvil) llega aquí con ?nuevo=1.
  useEffect(() => {
    if (params.get('nuevo')) {
      setEditing(null)
      setSheetOpen(true)
      setParams({}, { replace: true })
    }
  }, [params, setParams])

  const decorated = useMemo(() => decorate(data ?? []), [data])
  const counts = useMemo(
    () => Object.fromEntries(TABS.map((t) => [t.value, filterByTab(decorated, t.value).length])) as Record<ScheduleTab, number>,
    [decorated],
  )
  const items = useMemo(() => filterByTab(decorated, tab), [decorated, tab])

  const openNew = () => {
    setEditing(null)
    setSheetOpen(true)
  }
  const openEdit = (s: Schedule) => {
    setEditing(s)
    setSheetOpen(true)
  }

  return (
    <>
      <FolderTabs
        value={tab}
        onValueChange={(v) => setTab(v as ScheduleTab)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="relative z-10 flex items-center justify-between gap-2 md:items-end md:gap-3">
          <FolderTabsList aria-label="Filtrar recordatorios" className="min-w-0 flex-1 md:flex-none">
            {TABS.map((t) => (
              <FolderTab key={t.value} value={t.value}>
                {t.label}
                <span
                  className={cn(
                    'grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs tabular-nums',
                    tab === t.value ? 'bg-accent text-accent-foreground' : 'bg-card',
                  )}
                >
                  {counts[t.value]}
                </span>
              </FolderTab>
            ))}
          </FolderTabsList>

          <div className="flex shrink-0 items-center gap-2 md:pb-1.5">
            <Button
              variant="outline"
              size="icon-lg"
              className="rounded-full bg-card"
              aria-label="Actualizar"
              onClick={() => refetch()}
            >
              <RefreshCwIcon className={cn(isFetching && 'animate-spin')} />
            </Button>
            <Button className="hidden h-10 rounded-full px-4 md:inline-flex" onClick={openNew}>
              <PlusIcon /> Nuevo recordatorio
            </Button>
          </div>
        </div>

        <section
          aria-label="Recordatorios"
          className={cn(
            // Esquina superior izquierda recta: el primer tab siempre queda justo encima.
            'mt-3 min-h-0 flex-1 overflow-y-auto rounded-[1.75rem] bg-panel p-3 md:mt-0 md:rounded-b-[2rem] md:rounded-tl-none md:rounded-tr-[2rem] md:p-6',
          )}
        >
          {isLoading && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(21rem,100%),1fr))] gap-4">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-72 rounded-3xl" />
              ))}
            </div>
          )}

          {isError && !data && (
            <StateBox
              title="No se pudieron cargar los recordatorios"
              text="Revisa tu conexión e inténtalo de nuevo."
              action={
                <Button className="rounded-full" onClick={() => refetch()}>
                  Reintentar
                </Button>
              }
            />
          )}

          {!isLoading && !(isError && !data) && items.length === 0 && (
            <StateBox
              title={EMPTY[tab].title}
              text={EMPTY[tab].text}
              action={
                tab !== 'paused' && (
                  <Button className="rounded-full" onClick={openNew}>
                    <PlusIcon /> Nuevo recordatorio
                  </Button>
                )
              }
            />
          )}

          {items.length > 0 && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(21rem,100%),1fr))] gap-4">
              {items.map((item) => (
                <ScheduleCard
                  key={item.schedule.id}
                  item={item}
                  toggling={
                    toggle.isPending && toggle.variables?.id === item.schedule.id
                  }
                  onEdit={() => openEdit(item.schedule)}
                  onToggle={() =>
                    toggle.mutate({ id: item.schedule.id, enabled: !item.schedule.enabled })
                  }
                />
              ))}
            </div>
          )}
        </section>
      </FolderTabs>

      <ScheduleSheet open={sheetOpen} onOpenChange={setSheetOpen} schedule={editing} />
    </>
  )
}

function StateBox({
  title,
  text,
  action,
}: {
  title: string
  text: string
  action?: React.ReactNode
}) {
  return (
    <div className="grid h-full min-h-72 place-items-center text-center">
      <div className="max-w-xs space-y-3">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-card text-muted-foreground ring-1 ring-border">
          <CalendarPlusIcon className="size-7" />
        </div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{text}</p>
        {action}
      </div>
    </div>
  )
}
