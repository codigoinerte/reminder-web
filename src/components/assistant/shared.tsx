import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h2 className="px-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{title}</h2>
      <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card ring-1 ring-border">{children}</div>
    </section>
  )
}

export function Row({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex-1 text-sm font-medium" aria-hidden>
        {label}
      </span>
      <Switch aria-label={label} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

export function ConsentDialog({
  title,
  description,
  items,
  accept,
  open,
  onOpenChange,
  busy,
  onAccept,
}: {
  title: string
  description: string
  items: readonly string[]
  accept: string
  open: boolean
  onOpenChange: (o: boolean) => void
  busy: boolean
  onAccept: () => void
}) {
  const [checked, setChecked] = useState(false)
  const id = useId()
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setChecked(false)
        onOpenChange(o)
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {items.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <div className="flex items-start gap-2.5 text-sm">
          <input
            id={id}
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <label htmlFor={id}>{accept}</label>
        </div>
        <DialogFooter>
          <Button className="rounded-full" disabled={!checked || busy} onClick={onAccept}>
            Aceptar y encender
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
