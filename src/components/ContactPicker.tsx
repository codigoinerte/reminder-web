import { useQuery } from '@tanstack/react-query'
import { SearchIcon, UserRoundIcon } from 'lucide-react'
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
import { getWhatsAppContacts } from '@/lib/api'
import { COUNTRIES, countryByCode, DEFAULT_COUNTRY } from '@/lib/countries'
import { formatPhone, initials, normalizeNumber } from '@/lib/format'
import { listRecentContacts, saveRecentContact } from '@/lib/recentContacts'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (name: string, number: string) => void
}

const MAX_VISIBLE = 80

function detectCountry() {
  const region = navigator.language.split('-')[1]
  return countryByCode(region) ?? DEFAULT_COUNTRY
}

const COUNTRY_ITEMS = COUNTRIES.map((c) => ({
  value: c.code,
  label: `${c.flag} +${c.dialCode}`,
}))

export function ContactPicker({ open, onOpenChange, onSelect }: Props) {
  const choose = (name: string, number: string) => {
    saveRecentContact({ name, number })
    onSelect(name, number)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Elegir destinatario</DialogTitle>
          <DialogDescription>
            Busca entre tus contactos de WhatsApp o escribe un número.
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="wa" className="gap-3">
          <TabsList className="grid h-9 w-full grid-cols-2">
            <TabsTrigger value="wa">WhatsApp</TabsTrigger>
            <TabsTrigger value="manual">Manual</TabsTrigger>
          </TabsList>
          <TabsContent value="wa">
            <WhatsAppList onChoose={choose} />
          </TabsContent>
          <TabsContent value="manual">
            <ManualForm onChoose={choose} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

function WhatsAppList({ onChoose }: { onChoose: (name: string, number: string) => void }) {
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
          {filtered.slice(0, MAX_VISIBLE).map((c) => (
            <li key={c.number}>
              <button
                type="button"
                onClick={() => onChoose(c.name?.trim() || formatPhone(c.number), c.number)}
                className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-card focus-visible:bg-card focus-visible:outline-none"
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
              </button>
            </li>
          ))}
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

function ManualForm({ onChoose }: { onChoose: (name: string, number: string) => void }) {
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
    onChoose(name.trim(), `${country.dialCode}${digits}`)
  }

  return (
    <div className="space-y-4">
      {recent.length > 0 && (
        <section aria-label="Recientes" className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">Recientes</p>
          <ul className="max-h-32 overflow-y-auto rounded-2xl bg-tile p-1.5">
            {recent.map((c) => (
              <li key={c.number}>
                <button
                  type="button"
                  onClick={() => onChoose(c.name, c.number)}
                  className="flex w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left hover:bg-card focus-visible:bg-card focus-visible:outline-none"
                >
                  <ContactAvatar name={c.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatPhone(c.number)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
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
