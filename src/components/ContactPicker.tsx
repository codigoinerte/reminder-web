import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCwIcon, SearchIcon, UserRoundIcon, UsersIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getWhatsAppContacts, getWhatsAppGroups, GroupsError } from '@/lib/api'
import { COUNTRIES, countryByCode, DEFAULT_COUNTRY } from '@/lib/countries'
import { formatPhone, initials, normalizeNumber } from '@/lib/format'
import { listRecentContacts, saveRecentContact } from '@/lib/recentContacts'
import { recipientKey } from '@/lib/recipients'
import type { RecipientKind } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Lo que elige el usuario: una persona (id = número) o un grupo (id = JID @g.us). */
export type PickedRecipient = { type: RecipientKind; id: string; name: string }

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (r: PickedRecipient) => void
  /** Claves (`tipo:id`) de los destinatarios ya añadidos: salen marcados y no se pueden repetir. */
  selected?: ReadonlySet<string>
  /** Oculta los grupos: solo se puede elegir a una persona. */
  contactsOnly?: boolean
  /** Muestra solo los grupos. */
  groupsOnly?: boolean
}

type Choose = (r: PickedRecipient) => void

const MAX_VISIBLE = 80

function detectCountry() {
  const region = navigator.language.split('-')[1]
  return countryByCode(region) ?? DEFAULT_COUNTRY
}

const COUNTRY_ITEMS = COUNTRIES.map((c) => ({
  value: c.code,
  label: `${c.flag} +${c.dialCode}`,
}))

const NONE: ReadonlySet<string> = new Set()

export function ContactPicker({ open, onOpenChange, onSelect, selected = NONE, contactsOnly = false, groupsOnly = false }: Props) {
  const choose: Choose = (r) => {
    if (r.type === 'contact') saveRecentContact({ name: r.name, number: r.id })
    onSelect(r)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{groupsOnly ? 'Elegir grupo' : contactsOnly ? 'Elegir contacto' : 'Elegir destinatario'}</DialogTitle>
          <DialogDescription>
            {groupsOnly
              ? 'Busca entre tus grupos de WhatsApp.'
              : contactsOnly
                ? 'Busca entre tus contactos de WhatsApp o escribe un número.'
                : 'Busca entre tus contactos y grupos de WhatsApp o escribe un número.'}
          </DialogDescription>
        </DialogHeader>
        {groupsOnly ? (
          <GroupsList onChoose={choose} selected={selected} />
        ) : (
          <Tabs defaultValue="wa" className="min-w-0 gap-3">
            <TabsList className={cn('grid h-9 w-full', contactsOnly ? 'grid-cols-2' : 'grid-cols-3')}>
              <TabsTrigger value="wa">Contactos</TabsTrigger>
              {!contactsOnly && <TabsTrigger value="groups">Grupos</TabsTrigger>}
              <TabsTrigger value="manual">Manual</TabsTrigger>
            </TabsList>
            <TabsContent value="wa">
              <WhatsAppList onChoose={choose} selected={selected} />
            </TabsContent>
            {!contactsOnly && (
              <TabsContent value="groups">
                <GroupsList onChoose={choose} selected={selected} />
              </TabsContent>
            )}
            <TabsContent value="manual">
              <ManualForm onChoose={choose} selected={selected} />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  )
}

function WhatsAppList({ onChoose, selected }: { onChoose: Choose; selected: ReadonlySet<string> }) {
  const [query, setQuery] = useState('')
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['wa-contacts'],
    queryFn: getWhatsAppContacts,
    staleTime: 5 * 60_000,
  })

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = (data ?? []).filter((c) => c.name?.trim() || c.number)
    const hits = q
      ? list.filter((c) => c.name?.toLowerCase().includes(q) || c.number.includes(q))
      : list
    return hits
  }, [data, query])

  return (
    <div className="space-y-3">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre o número"
          className="h-10 rounded-full pl-9"
          aria-label="Buscar contacto"
        />
      </div>

      <div className="h-72 overflow-y-auto rounded-2xl bg-tile p-1.5">
        {isLoading && (
          <div className="space-y-2 p-1">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        )}
        {isError && (
          <div className="grid h-full place-items-center p-4 text-center text-sm text-muted-foreground">
            <div className="space-y-2">
              <p>No se pudieron cargar los contactos.</p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Reintentar
              </Button>
            </div>
          </div>
        )}
        {!isLoading && !isError && filtered.length === 0 && (
          <p className="grid h-full place-items-center p-4 text-center text-sm text-muted-foreground">
            {data?.length
              ? 'Ningún contacto coincide con tu búsqueda.'
              : 'No hay contactos sincronizados. Usa la pestaña Manual.'}
          </p>
        )}
        <ul>
          {filtered.slice(0, MAX_VISIBLE).map((c) => {
            const added = selected.has(recipientKey({ type: 'contact', id: c.number }))
            return (
              <li key={c.number}>
                <button
                  type="button"
                  disabled={added}
                  onClick={() =>
                    onChoose({
                      type: 'contact',
                      id: c.number,
                      name: c.name?.trim() || formatPhone(c.number),
                    })
                  }
                  className={ROW}
                >
                  <ContactAvatar name={c.name || c.number} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {c.name?.trim() || formatPhone(c.number)}
                    </span>
                    {c.name?.trim() && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatPhone(c.number)}
                      </span>
                    )}
                  </span>
                  {added && <AddedBadge />}
                </button>
              </li>
            )
          })}
        </ul>
        {filtered.length > MAX_VISIBLE && (
          <p className="p-2 text-center text-xs text-muted-foreground">
            Mostrando {MAX_VISIBLE} de {filtered.length}. Afina la búsqueda para ver más.
          </p>
        )}
      </div>
    </div>
  )
}

function ManualForm({ onChoose, selected }: { onChoose: Choose; selected: ReadonlySet<string> }) {
  const [name, setName] = useState('')
  const [local, setLocal] = useState('')
  const [countryCode, setCountryCode] = useState(() => detectCountry().code)
  const [error, setError] = useState<string | null>(null)
  const [recent] = useState(listRecentContacts)

  const country = countryByCode(countryCode) ?? DEFAULT_COUNTRY

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const digits = normalizeNumber(local)
    if (!name.trim() || digits.length < 6) {
      setError('Revisa el nombre y el número.')
      return
    }
    const number = `${country.dialCode}${digits}`
    if (selected.has(recipientKey({ type: 'contact', id: number }))) {
      setError('Ese número ya está en la lista.')
      return
    }
    onChoose({ type: 'contact', id: number, name: name.trim() })
  }

  return (
    <div className="space-y-4">
      {recent.length > 0 && (
        <section aria-label="Recientes" className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">Recientes</p>
          <ul className="max-h-32 overflow-y-auto rounded-2xl bg-tile p-1.5">
            {recent.map((c) => {
              const added = selected.has(recipientKey({ type: 'contact', id: c.number }))
              return (
                <li key={c.number}>
                  <button
                    type="button"
                    disabled={added}
                    onClick={() => onChoose({ type: 'contact', id: c.number, name: c.name })}
                    className={ROW}
                  >
                    <ContactAvatar name={c.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{c.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatPhone(c.number)}
                      </span>
                    </span>
                    {added && <AddedBadge />}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="manual-name">Nombre</Label>
          <Input
            id="manual-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mamá"
            className="h-10"
            autoComplete="off"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="manual-number">Número</Label>
          <div className="flex gap-2">
            <Select
              value={countryCode}
              onValueChange={(v) => v && setCountryCode(v)}
              items={COUNTRY_ITEMS}
            >
              <SelectTrigger className="h-10 w-28 shrink-0" aria-label="País">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COUNTRIES.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.flag} +{c.dialCode} {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              id="manual-number"
              value={local}
              onChange={(e) => setLocal(e.target.value)}
              placeholder="999 999 999"
              inputMode="tel"
              className="h-10"
              autoComplete="off"
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-10 w-full rounded-full">
          Usar este contacto
        </Button>
      </form>
    </div>
  )
}

const ROW =
  'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-card focus-visible:bg-card focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent'

function AddedBadge() {
  return (
    <span className="shrink-0 rounded-full bg-tile px-2 py-0.5 text-xs font-medium text-muted-foreground">
      Añadido
    </span>
  )
}

const GROUPS_KEY = ['wa-groups'] as const

function GroupsList({ onChoose, selected }: { onChoose: Choose; selected: ReadonlySet<string> }) {
  const qc = useQueryClient()
  const [query, setQuery] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: GROUPS_KEY,
    queryFn: () => getWhatsAppGroups(false),
    // El servidor cachea 10 min (consultar los grupos le toma ~10 s a WhatsApp). Una lista
    // vacía suele ser WhatsApp aún sincronizando: no se da por buena, se vuelve a pedir.
    staleTime: (query) => (query.state.data?.length ? 10 * 60_000 : 0),
    retry: false,
  })

  const refresh = async () => {
    setRefreshing(true)
    setRefreshFailed(false)
    try {
      qc.setQueryData(GROUPS_KEY, await getWhatsAppGroups(true))
    } catch {
      setRefreshFailed(true)
    } finally {
      setRefreshing(false)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = data ?? []
    return q ? list.filter((g) => g.name.toLowerCase().includes(q)) : list
  }, [data, query])

  const busy = isLoading || refreshing
  const reason = error instanceof GroupsError ? error.reason : null

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar grupo"
            className="h-10 rounded-full pl-9"
            aria-label="Buscar grupo"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10 shrink-0 rounded-full"
          aria-label="Actualizar grupos"
          disabled={busy}
          onClick={refresh}
        >
          <RefreshCwIcon className={cn(refreshing && 'animate-spin')} />
        </Button>
      </div>

      <div className="h-72 overflow-y-auto rounded-2xl bg-tile p-1.5">
        {busy && (
          <div className="space-y-2 p-1" role="status">
            <p className="px-1 text-xs text-muted-foreground">
              Cargando tus grupos… puede tardar unos segundos.
            </p>
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        )}
        {!busy && isError && (
          <div className="grid h-full place-items-center p-4 text-center text-sm text-muted-foreground">
            <div className="space-y-2">
              <p>
                {reason === 'disconnected'
                  ? 'WhatsApp no está conectado. Vuelve a vincularlo para ver tus grupos.'
                  : reason === 'syncing'
                    ? 'WhatsApp aún está sincronizando tus grupos. Inténtalo en un momento.'
                    : 'No se pudieron cargar los grupos.'}
              </p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Reintentar
              </Button>
            </div>
          </div>
        )}
        {!busy && refreshFailed && !isError && (
          <p role="alert" className="p-2 text-center text-xs text-destructive">
            No se pudo actualizar la lista. Se muestra la anterior.
          </p>
        )}
        {!busy && !isError && filtered.length === 0 && (
          <p className="grid h-full place-items-center p-4 text-center text-sm text-muted-foreground">
            {data?.length
              ? 'Ningún grupo coincide con tu búsqueda.'
              : 'No encontramos grupos donde puedas escribir. Si esperabas verlos, pulsa «Actualizar»: WhatsApp puede estar sincronizando.'}
          </p>
        )}
        {!busy && !isError && (
          <ul>
            {filtered.map((g) => {
              const added = selected.has(recipientKey({ type: 'group', id: g.id }))
              return (
                <li key={g.id}>
                  <button
                    type="button"
                    disabled={added}
                    onClick={() => onChoose({ type: 'group', id: g.id, name: g.name })}
                    className={ROW}
                  >
                    <GroupAvatar />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{g.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {g.size} {g.size === 1 ? 'miembro' : 'miembros'}
                      </span>
                    </span>
                    {added && <AddedBadge />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Solo aparecen los grupos donde puedes escribir (se ocultan los de «solo administradores»).
      </p>
    </div>
  )
}

export function GroupAvatar({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full bg-card text-muted-foreground ring-1 ring-border',
        className,
      )}
      aria-hidden
    >
      <UsersIcon className="size-4" />
    </span>
  )
}

function ContactAvatar({ name }: { name: string }) {
  const text = initials(name)
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-xs font-semibold ring-1 ring-border"
      aria-hidden
    >
      {text === '#' ? <UserRoundIcon className="size-4" /> : text}
    </span>
  )
}
