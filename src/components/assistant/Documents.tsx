/** PDF que la IA puede consultar. Se suben solo desde aquí. */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileTextIcon, Loader2Icon, PlusIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { PDF_MAX_BYTES, type AiDocument, type DocumentsState } from '@/lib/ai'
import * as api from '@/lib/api'
import { DOCUMENTS_KEY, errorText } from './form'
import { Section } from './shared'

const useDocuments = () => useQuery({ queryKey: DOCUMENTS_KEY, queryFn: api.getDocuments })
const pagesText = (n: number) => `${n} ${n === 1 ? 'página' : 'páginas'}`

export function Documents() {
  const qc = useQueryClient()
  const { data, isError, refetch } = useDocuments()
  const [busy, setBusy] = useState<'upload' | 'change' | null>(null)
  const [removing, setRemoving] = useState<AiDocument | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const run = async (kind: 'upload' | 'change', fn: () => Promise<DocumentsState>, done?: string) => {
    setBusy(kind)
    try {
      qc.setQueryData(DOCUMENTS_KEY, await fn())
      if (done) toast.success(done)
      return true
    } catch (e) {
      toast.error(errorText(e))
      return false
    } finally {
      setBusy(null)
    }
  }
  const upload = (file: File) => {
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return void toast.error('Elige un archivo PDF.')
    if (file.size > PDF_MAX_BYTES) return void toast.error('El PDF supera los 10 MB.')
    void run('upload', () => api.uploadDocument(file), 'PDF agregado')
  }

  return (
    <Section title="Documentos PDF">
      <div className="flex gap-3 px-5 py-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-tile">
          <FileTextIcon className="size-4" />
        </span>
        <p className="flex-1 text-sm text-muted-foreground">
          La IA solo usa cada PDF donde tú lo elijas: en tu propio chat, con un contacto o en un grupo. Se guarda su texto
          cifrado, no el archivo, y a tu proveedor de IA se le envían las partes relacionadas con cada pregunta.
        </p>
      </div>
      {isError && (
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
          <p className="flex-1">No se pudieron cargar.</p>
          <Button variant="secondary" className="rounded-full" onClick={() => void refetch()}>
            Reintentar
          </Button>
        </div>
      )}
      {data?.documents.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
          <div className="min-w-0 flex-1 basis-48">
            <p className="truncate text-sm font-medium" title={d.name}>
              {d.name}
            </p>
            <p className="text-sm text-muted-foreground">{pagesText(d.pages)}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground" aria-hidden>
              En mi chat
            </span>
            <Switch
              aria-label={`Usar ${d.name} en mi chat`}
              checked={d.ownChat}
              disabled={!!busy}
              onCheckedChange={(on) => void run('change', () => api.setDocumentOwnChat(d.id, on))}
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="rounded-full"
            aria-label={`Eliminar ${d.name}`}
            disabled={!!busy}
            onClick={() => setRemoving(d)}
          >
            Eliminar
          </Button>
        </div>
      ))}
      {data?.documents.some((d) => d.ownChat) && (
        <p className="px-5 py-3 text-sm text-muted-foreground">
          En tu propio chat, empieza la pregunta con /chat (o abre una conversación con /startai). Sin eso, la IA no
          contesta.
        </p>
      )}
      {data && (
        <div className="flex flex-wrap items-center gap-3 px-5 py-4">
          <p className="flex-1 text-sm text-muted-foreground">
            {data.documents.length} de {data.maxDocuments} PDF. Hasta 10 MB y 200 páginas; los escaneados no se pueden leer.
          </p>
          <input
            ref={input}
            type="file"
            accept="application/pdf,.pdf"
            aria-label="Archivo PDF"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = '' // permite volver a elegir el mismo
              if (file) upload(file)
            }}
          />
          <Button
            variant="secondary"
            className="rounded-full"
            disabled={!!busy || data.documents.length >= data.maxDocuments}
            onClick={() => input.current?.click()}
          >
            {busy === 'upload' ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
            {busy === 'upload' ? 'Leyendo el PDF…' : 'Subir PDF'}
          </Button>
        </div>
      )}
      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este PDF?</AlertDialogTitle>
            <AlertDialogDescription>
              «{removing?.name}» dejará de usarse en tu chat y en los contactos y grupos que lo tengan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                const doc = removing!
                setRemoving(null)
                // Los contactos y grupos lo perdieron en el servidor: se vuelven a leer.
                if (await run('change', () => api.deleteDocument(doc.id), 'PDF eliminado')) {
                  void qc.invalidateQueries({ queryKey: ['ai', 'auto'] })
                  void qc.invalidateQueries({ queryKey: ['ai', 'groups'] })
                }
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  )
}

/** Casillas para elegir qué PDF puede usar un contacto o un grupo. */
export function DocumentPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { data } = useDocuments()
  if (!data) return null
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-1.5 text-sm font-medium">PDF que puede usar (hasta {data.maxLinked})</legend>
      {data.documents.length === 0 && (
        <p className="text-sm text-muted-foreground">Aún no has subido ninguno. Se agregan en «Documentos PDF».</p>
      )}
      {data.documents.map((d) => {
        const checked = value.includes(d.id)
        return (
          <label key={d.id} className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-primary"
              checked={checked}
              disabled={!checked && value.length >= data.maxLinked}
              onChange={() => onChange(checked ? value.filter((x) => x !== d.id) : [...value, d.id])}
            />
            <span className="min-w-0 truncate">{d.name}</span>
          </label>
        )
      })}
    </fieldset>
  )
}
