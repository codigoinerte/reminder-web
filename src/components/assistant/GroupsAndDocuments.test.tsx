import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiGroup, DocumentsState, GroupsState } from '@/lib/ai'
import * as api from '@/lib/api'
import { Documents } from './Documents'
import { GroupReplies } from './GroupReplies'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getGroupsState: vi.fn(),
  setGroupsEnabled: vi.fn(),
  saveAiGroup: vi.fn(),
  deleteAiGroup: vi.fn(),
  getDocuments: vi.fn(),
  uploadDocument: vi.fn(),
  setDocumentOwnChat: vi.fn(),
  deleteDocument: vi.fn(),
  getWhatsAppGroups: vi.fn(async () => [{ id: '120363000000000001@g.us', name: 'Familia', size: 8 }]),
}))
const m = vi.mocked(api)

const doc = { id: 'd1', name: 'Precios.pdf', pages: 2, ownChat: false, createdAt: '2026-12-26T00:00:00Z' }
const docs: DocumentsState = { maxDocuments: 20, maxLinked: 1, documents: [doc, { ...doc, id: 'd2', name: 'Horarios.pdf' }] }
const familia: AiGroup = { groupId: '120363000000000001@g.us', name: 'Familia', who: 'me', text: '', enabled: true, documentIds: [] }
const base: GroupsState = { enabled: false, consentRequired: true, consentVersion: 'v-g', maxGroups: 20, groups: [] }

function show(ui: React.ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
      <Toaster />
    </QueryClientProvider>,
  )
  return userEvent.setup({ applyAccept: false })
}

beforeEach(() => {
  vi.clearAllMocks()
  m.getDocuments.mockResolvedValue(docs)
})

describe('IA en grupos', () => {
  const theSwitch = () => screen.findByRole('switch', { name: 'Encender la IA en grupos' })

  it('encender exige aceptar que lo verá todo el grupo', async () => {
    m.getGroupsState.mockResolvedValue(base)
    m.setGroupsEnabled.mockResolvedValue({ ...base, enabled: true, consentRequired: false })
    const user = show(<GroupReplies aiEnabled />)
    await user.click(await theSwitch())
    expect(m.setGroupsEnabled).not.toHaveBeenCalled()
    expect(await screen.findByText(/a la vista de todo el grupo/)).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Aceptar y encender' }))
    expect(m.setGroupsEnabled).toHaveBeenCalledWith(true, 'v-g')
  })

  it('agregar un grupo: solo el usuario puede preguntar, salvo que lo cambie', async () => {
    m.getGroupsState.mockResolvedValue({ ...base, consentRequired: false })
    m.saveAiGroup.mockResolvedValue({ ...base, consentRequired: false, groups: [familia] })
    const user = show(<GroupReplies aiEnabled />)
    await user.click(await screen.findByRole('button', { name: 'Agregar grupo' }))
    expect(screen.queryByRole('tab')).not.toBeInTheDocument() // sin contactos ni número manual
    await user.click(await screen.findByRole('button', { name: /Familia/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Agregar grupo' })
    expect(within(dialog).getByRole('radio', { name: /Solo yo/ })).toBeChecked()
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Precios.pdf' }))
    expect(within(dialog).getByRole('checkbox', { name: 'Horarios.pdf' })).toBeDisabled() // máximo alcanzado
    await user.click(within(dialog).getByRole('button', { name: 'Guardar grupo' }))
    expect(m.saveAiGroup).toHaveBeenCalledWith({ ...familia, documentIds: ['d1'] })
    expect(await screen.findByRole('alert')).toHaveTextContent('Está apagada')
  })

  it('editar y quitar', async () => {
    m.getGroupsState.mockResolvedValue({ ...base, enabled: true, groups: [familia] })
    m.deleteAiGroup.mockResolvedValue({ ...base, enabled: true })
    const user = show(<GroupReplies aiEnabled />)
    await user.click(await screen.findByRole('button', { name: 'Editar Familia' }))
    await user.click(await screen.findByRole('button', { name: 'Quitar grupo' }))
    expect(m.deleteAiGroup).toHaveBeenCalledWith(familia.groupId)
    expect(await screen.findByText('Aún no hay grupos.')).toBeInTheDocument()
  })

  it('sin la IA encendida no se puede encender', async () => {
    m.getGroupsState.mockResolvedValue(base)
    show(<GroupReplies aiEnabled={false} />)
    expect(await theSwitch()).toHaveAttribute('aria-disabled', 'true')
  })
})

describe('Documentos PDF', () => {
  const pdf = (name = 'Lista.pdf', type = 'application/pdf') => new File(['%PDF-'], name, { type })

  it('sube un PDF y lo muestra', async () => {
    m.getDocuments.mockResolvedValue({ ...docs, documents: [] })
    m.uploadDocument.mockResolvedValue({ ...docs, documents: [{ ...doc, name: 'Lista.pdf' }] })
    const user = show(<Documents />)
    const file = pdf()
    await user.upload(await screen.findByLabelText('Archivo PDF'), file)
    expect(m.uploadDocument).toHaveBeenCalledWith(file)
    expect(await screen.findByText('Lista.pdf')).toBeInTheDocument()
  })

  it('rechaza otros archivos y los muy grandes sin enviarlos, y muestra el motivo del servidor', async () => {
    const user = show(<Documents />)
    const input = await screen.findByLabelText('Archivo PDF')
    await user.upload(input, pdf('foto.png', 'image/png'))
    expect(await screen.findByText('Elige un archivo PDF.')).toBeInTheDocument()
    const big = pdf()
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 })
    await user.upload(input, big)
    expect(await screen.findByText('El PDF supera los 10 MB.')).toBeInTheDocument()
    expect(m.uploadDocument).not.toHaveBeenCalled()
    m.uploadDocument.mockRejectedValue(new api.ApiError(422, 'El PDF tiene contraseña.'))
    await user.upload(input, pdf())
    expect(await screen.findByText('El PDF tiene contraseña.')).toBeInTheDocument()
  })

  it('se habilita en el chat propio y se elimina con confirmación', async () => {
    m.setDocumentOwnChat.mockResolvedValue({ ...docs, documents: [{ ...doc, ownChat: true }] })
    m.deleteDocument.mockResolvedValue({ ...docs, documents: [] })
    const user = show(<Documents />)
    await user.click(await screen.findByRole('switch', { name: 'Usar Precios.pdf en mi chat' }))
    expect(m.setDocumentOwnChat).toHaveBeenCalledWith('d1', true)
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Usar Precios.pdf en mi chat' })).toBeChecked())
    expect(screen.getByText(/empieza la pregunta con \/chat/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Eliminar Precios.pdf' }))
    expect(m.deleteDocument).not.toHaveBeenCalled()
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }))
    expect(m.deleteDocument).toHaveBeenCalledWith('d1')
    await waitFor(() => expect(screen.queryByText('Precios.pdf')).not.toBeInTheDocument())
  })
})

it('el archivo se envía como PDF y no como JSON', async () => {
  const real = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(docs)))
  vi.stubGlobal('fetch', fetchMock)
  await real.uploadDocument(new File(['%PDF-'], 'Año & más.pdf', { type: 'application/pdf' }))
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toContain(`name=${encodeURIComponent('Año & más.pdf')}`)
  expect(init.headers).toMatchObject({ 'Content-Type': 'application/pdf' })
  await real.saveAiGroup(familia)
  expect(fetchMock.mock.calls[1][1].headers).toMatchObject({ 'Content-Type': 'application/json' })
  vi.unstubAllGlobals()
})
