/** IA en grupos: solo contesta a mensajes que empiecen con /chat, en los grupos elegidos aquí. */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MessagesSquareIcon, PlusIcon, TriangleAlertIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { ContactPicker } from '@/components/ContactPicker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { AUTO_LIMITS, GROUP_TEXT_MAX, GROUPS_CONSENT, type AiGroup, type GroupsState } from '@/lib/ai'
import * as api from '@/lib/api'
import { recipientKey } from '@/lib/recipients'
import { DocumentPicker } from './Documents'
import { errorText } from './form'
import { ConsentDialog, Row, Section } from './shared'

export function GroupReplies({ aiEnabled }: { aiEnabled: boolean }) {
  const qc = useQueryClient()
  // Apagar la IA los apaga también en el servidor: la clave incluye el estado para releerlo.
  const key = ['ai', 'groups', aiEnabled]
  const { data, isError, refetch } = useQuery({ queryKey: key, queryFn: api.getGroupsState })
  if (isError) {
    return (
      <Section title="IA en grupos">
        <div className="flex flex-wrap items-center gap-3 p-5 text-sm">
          <p className="flex-1">No se pudo cargar.</p>
          <Button variant="secondary" className="rounded-full" onClick={() => void refetch()}>
            Reintentar
          </Button>
        </div>
      </Section>
    )
  }
  if (!data) return null
  return <Content state={data} aiEnabled={aiEnabled} apply={(s) => qc.setQueryData(key, s)} />
}

function Content({ state, aiEnabled, apply }: { state: GroupsState; aiEnabled: boolean; apply: (s: GroupsState) => void }) {
  const [consentOpen, setConsentOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [editing, setEditing] = useState<{ isNew: boolean; value: AiGroup } | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<GroupsState>, done: string) => {
    setBusy(true)
    try {
      apply(await fn())
      toast.success(done)
      return true
    } catch (e) {
      toast.error(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  const change = async (on: boolean, consentVersion?: string) => {
    if (await run(() => api.setGroupsEnabled(on, consentVersion), on ? 'IA en grupos encendida' : 'IA en grupos apagada')) {
      setConsentOpen(false)
    }
  }

  return (
    <Section title="IA en grupos">
      <div className="flex items-center gap-3 px-5 py-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-tile">
          <MessagesSquareIcon className="size-4" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-medium">Contestar en los grupos que elijas</p>
          <p className="text-sm text-muted-foreground">
            {aiEnabled
              ? 'Solo a mensajes que empiecen con /chat. Los demás se descartan: no se guardan ni llegan a la IA.'
              : 'Primero enciende el asistente IA.'}
          </p>
        </div>
        <Switch
          aria-label="Encender la IA en grupos"
          checked={state.enabled}
          disabled={busy || (!aiEnabled && !state.enabled)}
          onCheckedChange={(on) => (on && state.consentRequired ? setConsentOpen(true) : void change(on))}
        />
      </div>

      {!state.enabled && aiEnabled && state.groups.length > 0 && (
        <p role="alert" className="flex gap-2 px-5 py-3 text-sm text-warning">
          <TriangleAlertIcon className="size-4 shrink-0" />
          Está apagada: no se contesta en ningún grupo. Enciende el interruptor de arriba para empezar.
        </p>
      )}

      {state.groups.map((g) => (
        <button
          key={g.groupId}
          type="button"
          aria-label={`Editar ${g.name}`}
          className="flex w-full items-center gap-3 px-5 py-3 text-left"
          onClick={() => setEditing({ isNew: false, value: g })}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{g.name}</span>
            <span className="block text-sm text-muted-foreground">
              {g.who === 'me' ? 'Solo tú puedes preguntar' : 'Pregunta cualquier miembro'}
              {g.documentIds.length > 0 && ` · ${g.documentIds.length} PDF`}
            </span>
          </span>
          {!g.enabled && <span className="rounded-full bg-tile px-3 py-1 text-xs font-medium">Desactivado</span>}
        </button>
      ))}

      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <p className="flex-1 text-sm text-muted-foreground">
          {state.groups.length === 0 ? 'Aún no hay grupos.' : `${state.groups.length} de ${state.maxGroups} grupos`}
        </p>
        <Button
          variant="secondary"
          className="rounded-full"
          disabled={busy || state.groups.length >= state.maxGroups}
          onClick={() => setPickerOpen(true)}
        >
          <PlusIcon /> Agregar grupo
        </Button>
      </div>

      <ConsentDialog
        title="Antes de encenderla"
        description="Lo que responda la IA lo verá todo el grupo."
        items={GROUPS_CONSENT}
        accept="Lo entiendo y acepto usarla bajo mi responsabilidad."
        open={consentOpen}
        onOpenChange={setConsentOpen}
        busy={busy}
        onAccept={() => void change(true, state.consentVersion)}
      />
      <ContactPicker
        groupsOnly
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        selected={new Set(state.groups.map((g) => recipientKey({ type: 'group', id: g.groupId })))}
        onSelect={(r) =>
          setEditing({
            isNew: true,
            value: { groupId: r.id, name: r.name.trim().slice(0, AUTO_LIMITS.name) || 'Grupo', who: 'me', text: '', enabled: true, documentIds: [] },
          })
        }
      />
      {editing && (
        <GroupEditor
          key={editing.value.groupId}
          {...editing}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (g) => {
            const done = state.enabled ? 'Grupo guardado' : 'Grupo guardado. Falta encender la IA en grupos'
            if (await run(() => api.saveAiGroup(g), done)) setEditing(null)
          }}
          onDelete={async () => {
            if (await run(() => api.deleteAiGroup(editing.value.groupId), 'Grupo quitado')) setEditing(null)
          }}
        />
      )}
    </Section>
  )
}

function GroupEditor({
  value: initial,
  isNew,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  value: AiGroup
  isNew: boolean
  busy: boolean
  onClose: () => void
  onSave: (g: AiGroup) => void
  onDelete: () => void
}) {
  const [v, setV] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const set = (p: Partial<AiGroup>) => setV((x) => ({ ...x, ...p }))
  const id = useId()

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isNew ? 'Agregar grupo' : 'Editar grupo'}</DialogTitle>
          <DialogDescription>Para preguntar, el mensaje debe empezar con /chat.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            const name = v.name.trim()
            setError(name ? null : 'Escribe un nombre.')
            if (name) onSave({ ...v, name, text: v.text.trim() })
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-name`}>Nombre</Label>
            <Input id={`${id}-name`} value={v.name} maxLength={AUTO_LIMITS.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-sm font-medium">Quién puede preguntar</legend>
            {(
              [
                ['me', 'Solo yo', 'A los demás se les ignora, aunque usen /chat.'],
                ['members', 'Cualquier miembro', 'Hasta 5 preguntas por persona y 20 por grupo cada hora. El costo es tuyo.'],
              ] as const
            ).map(([who, title, hint]) => (
              <label key={who} className="flex cursor-pointer gap-2.5 rounded-2xl p-3 ring-1 ring-border has-checked:bg-tile">
                <input
                  type="radio"
                  name={`${id}-who`}
                  className="mt-0.5 size-4 accent-primary"
                  checked={v.who === who}
                  onChange={() => set({ who })}
                />
                <span>
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-sm text-muted-foreground">{hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-text`}>Información para la IA (opcional)</Label>
            <Textarea
              id={`${id}-text`}
              rows={4}
              value={v.text}
              maxLength={GROUP_TEXT_MAX}
              onChange={(e) => set({ text: e.target.value })}
              placeholder="Ejemplo: grupo de padres de 3.º B. La reunión es el primer lunes de cada mes."
            />
            <p className="text-xs text-muted-foreground">
              El grupo podría llegar a leer esto y los PDF: no pongas nada que no compartirías.
            </p>
          </div>
          <DocumentPicker value={v.documentIds} onChange={(documentIds) => set({ documentIds })} />
          <Row label="Activado" checked={v.enabled} onChange={(enabled) => set({ enabled })} />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            {!isNew && (
              <Button type="button" variant="destructive" className="rounded-full" disabled={busy} onClick={onDelete}>
                Quitar grupo
              </Button>
            )}
            <Button type="submit" className="rounded-full" disabled={busy}>
              Guardar grupo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
