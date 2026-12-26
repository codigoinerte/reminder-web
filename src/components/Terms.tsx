/**
 * Términos y condiciones: texto, ventana para leerlos, casilla de aceptación y la pantalla
 * que se muestra a quien inicia sesión sin haberlos aceptado.
 *
 * OJO: el texto describe lo que el sistema realmente hace (qué guarda, qué borra al eliminar
 * la cuenta). Si cambia el comportamiento del backend, hay que actualizarlo y subir
 * TERMS_VERSION en lib/terms.ts.
 */
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { TERMS_UPDATED } from '@/lib/terms'

type Block = { title: string; paragraphs?: string[]; items?: string[]; after?: string[] }

const SECTIONS: Block[] = [
  {
    title: '1. Qué es este servicio',
    paragraphs: [
      'Recordatorios · WhatsApp Scheduler te permite programar mensajes de WhatsApp que se envían desde tu propia cuenta, vinculada como dispositivo. De forma opcional, también puedes conectar un asistente de inteligencia artificial (IA) con tu propia clave de un proveedor externo. No está afiliado, patrocinado ni respaldado por WhatsApp ni por Meta.',
    ],
  },
  {
    title: '2. Datos que guarda el servicio',
    items: [
      'Tu número de WhatsApp, que es tu identificador de cuenta.',
      'Tu contraseña, solo cifrada: nadie puede leerla.',
      'Los datos de la sesión de WhatsApp que vinculas, necesarios para enviar mensajes en tu nombre.',
      'Tus recordatorios: título, mensaje y variantes, fechas, horas, repetición y destinatarios (nombre y número, o el grupo).',
      'El resultado de cada envío (enviado, fallido y el motivo). Este historial se borra solo a los 30 días.',
      'Si usas el asistente IA: tu configuración, tu API key (cifrada; solo se muestran sus últimos 4 caracteres), cuántas consultas haces y, mientras el chat con la IA está abierto, esa conversación (cifrada). La conversación se borra con /endai o tras 30 minutos sin actividad.',
      'Si usas las respuestas automáticas: el nombre y número de los contactos que elijas, el aviso o la información que escribas para cada uno, su horario y, en el modo IA, la conversación con ellos (cifrada) hasta 24 horas. Se borra antes si respondes tú, si las apagas o si quitas al contacto.',
      'Si subes documentos PDF para la IA: su nombre y su texto (cifrado), hasta que los elimines. El archivo original no se conserva.',
      'Si usas la IA en grupos: el nombre e identificador de los grupos que elijas y la información que escribas para cada uno. No se guardan los mensajes del grupo.',
      'En tu navegador se guardan tu sesión, tus contactos recientes y tu aceptación de estos términos.',
    ],
  },
  {
    title: '3. Datos que no guarda',
    paragraphs: [
      'El servicio no almacena tus chats (salvo las conversaciones temporales con la IA descritas arriba), ni los mensajes que recibes, ni una copia de tu lista de contactos o de grupos. Esas listas se consultan en tu WhatsApp solo cuando abres el selector de destinatarios y se conservan en memoria unos minutos. Los mensajes que programas sí se guardan hasta que los elimines o borres tu cuenta.',
      'Si enciendes el asistente IA, el servidor recibe un aviso de cada mensaje nuevo de tu WhatsApp para detectar tus comandos. Solo atiende los de tu propio chat y, si los activas, los de los contactos que elijas y las preguntas con /chat de los grupos que elijas; los demás los descarta al instante, sin guardarlos ni enviarlos a la IA.',
    ],
  },
  {
    title: '4. Para qué se usan tus datos',
    paragraphs: [
      'Únicamente para darte el servicio: enviar tus recordatorios, mostrarte su estado y proteger tu cuenta (por ejemplo, limitando los intentos de acceso). No se venden, no se usan para publicidad y no se comparten con terceros, salvo lo imprescindible para operar: WhatsApp, que procesa los mensajes que se envían, los proveedores donde está alojado el servicio y, solo si lo enciendes, el proveedor de IA que elijas.',
    ],
  },
  {
    title: '5. Asistente IA (opcional)',
    paragraphs: ['Está apagado hasta que lo enciendas y aceptes sus condiciones. Al usarlo:'],
    items: [
      'Lo que escribes a la IA y los mensajes que cites se envían al proveedor que elijas (OpenRouter, OpenAI, Google o Anthropic), que los trata según sus propias condiciones. No envíes datos sensibles ni de otras personas sin su permiso.',
      'Si activas las respuestas automáticas, se envían mensajes en tu nombre, sin que los revises, a los contactos que elijas. En el modo IA, lo que te escriban también se envía a ese proveedor: infórmales y pide su permiso cuando corresponda. Eres responsable de lo que se envíe.',
      'Si activas la IA en un grupo, solo responde a mensajes que empiecen con /chat. Esa pregunta y el mensaje que cite se envían a ese proveedor, y la respuesta la ve todo el grupo: avisa a sus miembros y pide permiso cuando corresponda.',
      'De los PDF que subas se envían a ese proveedor las partes relacionadas con cada pregunta, y solo donde tú los asignes. Sube únicamente documentos que tengas derecho a usar, y no asignes a un contacto o grupo nada que no compartirías con ellos.',
      'El costo de las consultas lo cobra ese proveedor en tu cuenta.',
      'Las respuestas pueden ser incorrectas o estar desactualizadas. No las uses como asesoría médica, legal o financiera.',
      'Usar automatizaciones puede aumentar el riesgo de que WhatsApp restrinja tu número. Lo usas bajo tu responsabilidad.',
    ],
  },
  {
    title: '6. Eliminar tu cuenta y tus datos',
    paragraphs: [
      'Puedes hacerlo cuando quieras en Ajustes → Eliminar cuenta. Se borran de forma definitiva tu sesión de WhatsApp vinculada, tus recordatorios, sus destinatarios, el historial de envíos, todo lo del asistente IA (incluidas tus API keys) y los datos de tu cuenta (número y contraseña). No se puede deshacer.',
      'Los mensajes que ya se enviaron permanecen en los chats de quienes los recibieron: están en WhatsApp y fuera del control del servicio. «Cerrar sesión» y «Desconectar WhatsApp» no borran tus datos; solo cierran la sesión o desvinculan WhatsApp.',
    ],
  },
  {
    title: '7. Política de uso',
    paragraphs: [
      'Eres el único responsable del uso que hagas del servicio y del contenido de tus mensajes. Te pedimos usarlo de forma moderada y solo para escribir a personas y grupos que conoces y que esperan tus mensajes. No está permitido:',
    ],
    items: [
      'Enviar mensajes masivos, spam ni publicidad no solicitada.',
      'Escribir a personas que no quieren recibir tus mensajes.',
      'Acosar, amenazar, engañar o suplantar a alguien.',
      'Enviar contenido ilegal u ofensivo.',
    ],
    after: [
      'WhatsApp puede limitar o bloquear los números que considere que hacen un uso abusivo. El servicio reparte los envíos en el tiempo y limita los destinatarios por recordatorio para reducir ese riesgo, pero no puede garantizar que tu número no sea restringido: ese riesgo es tuyo.',
      'Las cuentas que incumplan estas reglas pueden ser suspendidas o eliminadas.',
    ],
  },
  {
    title: '8. Disponibilidad',
    paragraphs: [
      'El servicio se ofrece «tal cual», sin garantía de entrega ni de disponibilidad continua. Un mensaje puede retrasarse o no enviarse; por ejemplo, si tu WhatsApp se desconecta, los mensajes esperan y, si pasan más de 2 horas, se omiten. No lo uses como único aviso para algo urgente, médico o crítico.',
    ],
  },
  {
    title: '9. Cambios en estos términos',
    paragraphs: [
      'Pueden actualizarse. Si cambian de forma importante, se te pedirá aceptarlos de nuevo. Si tienes dudas sobre tus datos, consulta con la persona que administra este servicio.',
    ],
  },
]

export function TermsContent() {
  return (
    <div className="space-y-5 text-sm leading-relaxed">
      <p className="text-xs text-muted-foreground">Última actualización: {TERMS_UPDATED}</p>
      {SECTIONS.map((s) => (
        <section key={s.title} className="space-y-2">
          <h3 className="text-sm font-semibold">{s.title}</h3>
          {s.paragraphs?.map((p) => (
            <p key={p} className="text-muted-foreground">
              {p}
            </p>
          ))}
          {s.items && (
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {s.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
          {s.after?.map((p) => (
            <p key={p} className="text-muted-foreground">
              {p}
            </p>
          ))}
        </section>
      ))}
    </div>
  )
}

/** Ventana para leer los términos (desde el registro o desde Ajustes). */
export function TermsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Términos y condiciones</DialogTitle>
          <DialogDescription>Cómo se usan tus datos y las reglas de uso del servicio.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60dvh] overflow-y-auto rounded-2xl bg-tile p-4">
          <TermsContent />
        </div>
        <DialogFooter>
          <Button className="rounded-full" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Casilla «Acepto…» con enlace que abre los términos. */
export function TermsCheckbox({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (v: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="flex items-start gap-2.5 rounded-2xl bg-card px-3.5 py-3 ring-1 ring-border">
        <input
          id="accept-terms"
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-label="Acepto los términos y condiciones"
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        <p className="text-sm">
          <label htmlFor="accept-terms">Acepto los </label>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="font-medium underline underline-offset-2"
          >
            términos y condiciones
          </button>
          <label htmlFor="accept-terms">
            , incluido que soy responsable del uso que haga del servicio y que lo usaré solo con
            contactos que conozco.
          </label>
        </p>
      </div>
      <TermsDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

/** Pantalla para quien ya tiene cuenta pero aún no aceptó la versión vigente. */
export function TermsGate({ onAccept, onSignOut }: { onAccept: () => void; onSignOut: () => void }) {
  const [checked, setChecked] = useState(false)
  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <main className="flex max-h-[92dvh] w-full max-w-lg flex-col gap-4 rounded-3xl bg-card p-5 ring-1 ring-border">
        <header className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">Términos y condiciones</h1>
          <p className="text-sm text-muted-foreground">
            Antes de continuar, lee y acepta cómo se usan tus datos y las reglas de uso.
          </p>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl bg-tile p-4">
          <TermsContent />
        </div>
        <TermsCheckbox checked={checked} onChange={setChecked} />
        <div className="grid gap-2">
          <Button className="h-11 rounded-full" disabled={!checked} onClick={onAccept}>
            Aceptar y continuar
          </Button>
          <Button variant="ghost" className="h-10 rounded-full" onClick={onSignOut}>
            Cerrar sesión
          </Button>
        </div>
      </main>
    </div>
  )
}
