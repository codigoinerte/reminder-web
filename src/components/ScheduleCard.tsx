import {
  CalendarClockIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  RepeatIcon,
} from 'lucide-react'
import { GroupAvatar } from '@/components/ContactPicker'
import { Button } from '@/components/ui/button'
import { formatPhone, formatUtcTime, initials, WEEKDAY_SHORT } from '@/lib/format'
import { recipientLabel, recipientsOf, summarizeDeliveries } from '@/lib/recipients'
import {
  describeNext,
  localWeekDays,
  STATUS_META,
  type DecoratedSchedule,
} from '@/lib/schedule'
import { REPEAT_LABELS } from '@/lib/types'
import { cn } from '@/lib/utils'

const TONE: Record<(typeof STATUS_META)[keyof typeof STATUS_META]['tone'], string> = {
  accent: 'bg-accent/60 text-accent-foreground ring-accent',
  success: 'bg-success/15 text-success ring-success/30',
  danger: 'bg-destructive/10 text-destructive ring-destructive/30',
  muted: 'bg-muted text-muted-foreground ring-border',
}

type Props = {
  item: DecoratedSchedule
  toggling: boolean
  onEdit: () => void
  onToggle: () => void
}

export function ScheduleCard({ item, toggling, onEdit, onToggle }: Props) {
  const { schedule: s, next } = item
  const status = STATUS_META[s.status]
  const times = [...s.times]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((t) => formatUtcTime(t.hour, t.minute))

  const recipients = recipientsOf(s)
  const first = recipients[0]
  // Una persona sin nombre se titula «Sin nombre» y su número queda debajo (como antes).
  const firstLabel = first?.name.trim() || (first?.type === 'group' ? 'Grupo sin nombre' : 'Sin nombre')
  const others = recipients.slice(1)
  const delivery = summarizeDeliveries(recipients)
  const failures = recipients.filter(
    (r) => r.lastDelivery?.status === 'failed' || r.lastDelivery?.status === 'skipped',
  )

  const days = localWeekDays(s)
  const repeat =
    s.repeatType === 'custom' && days.length > 0
      ? days.map((d) => WEEKDAY_SHORT[d]).join(' · ')
      : REPEAT_LABELS[s.repeatType]

  return (
    <article
      className={cn(
        'flex flex-col gap-4 rounded-3xl bg-card p-4 ring-1 ring-border transition-opacity',
        !s.enabled && 'opacity-70',
      )}
    >
      <header className="flex items-center gap-3 border-b border-border pb-3">
        {first?.type === 'group' ? (
          <GroupAvatar className="bg-tile ring-0" />
        ) : (
          <span
            className="grid size-9 shrink-0 place-items-center rounded-full bg-tile text-xs font-semibold"
            aria-hidden
          >
            {initials(first?.name.trim() || s.contactNumber)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{firstLabel}</p>
          <p className="truncate text-xs text-muted-foreground">
            {others.length > 0
              ? `+${others.length} más: ${others.map(recipientLabel).join(', ')}`
              : first?.type === 'group'
                ? 'Grupo de WhatsApp'
                : formatPhone(first?.id ?? s.contactNumber)}
          </p>
        </div>
        <span
          className={cn(
            'inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1',
            TONE[status.tone],
          )}
        >
          {status.label}
        </span>
      </header>

      <div className="grid grid-cols-2 gap-2">
        <Tile icon={<RepeatIcon />} label="Repetición" value={repeat} />
        <Tile
          icon={<CalendarClockIcon />}
          label="Próximo envío"
          value={s.enabled ? describeNext(next) : 'Pausado'}
        />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="truncate text-base font-semibold">{s.title}</h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">{s.message}</p>
      </div>

      {delivery.any && (recipients.length > 1 || failures.length > 0) && (
        <div className="space-y-1 text-xs" aria-label="Último envío">
          <p className={cn(failures.length > 0 ? 'text-destructive' : 'text-muted-foreground')}>
            Último envío: {delivery.sent} de {recipients.length} enviados
            {delivery.failed > 0 && ` · ${delivery.failed} con error`}
            {delivery.pending > 0 && ` · ${delivery.pending} en espera`}
          </p>
          {failures.slice(0, 3).map((r) => (
            <p key={`${r.type}:${r.id}`} className="truncate text-destructive">
              {recipientLabel(r)}: {r.lastDelivery?.error ?? 'No se pudo enviar'}
            </p>
          ))}
        </div>
      )}

      <ul className="flex flex-wrap gap-1.5" aria-label="Horas de envío">
        {times.map((t, i) => (
          <li
            key={`${t}-${i}`}
            className="rounded-full bg-tile px-2.5 py-1 text-xs font-medium tabular-nums"
          >
            {t}
          </li>
        ))}
      </ul>

      <footer className="grid grid-cols-2 gap-2">
        <Button variant="secondary" className="h-10 rounded-full" onClick={onEdit}>
          <PencilIcon /> Editar
        </Button>
        <Button className="h-10 rounded-full" onClick={onToggle} disabled={toggling}>
          {s.enabled ? <PauseIcon /> : <PlayIcon />}
          {s.enabled ? 'Pausar' : 'Activar'}
        </Button>
      </footer>
    </article>
  )
}

function Tile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="min-w-0 rounded-2xl bg-tile px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 text-sm leading-snug font-medium text-balance">{value}</p>
    </div>
  )
}

