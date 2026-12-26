# Recordatorios — web

Cliente web de **WhatsApp Scheduler**: programa mensajes de WhatsApp que el
servidor envía a la hora indicada, aunque cierres la página o apagues el
teléfono. Es la versión para navegador de la [app móvil](https://github.com/codigoinerte/Reminder-App)
y usa el mismo contrato de API que ella.

La web **solo habla con el backend** ([Reminder-App-Backend](https://github.com/codigoinerte/Reminder-App-Backend)):
nunca llama a Evolution API directamente. El backend guarda los recordatorios y
ejecuta el scheduler que los envía.

## Funciones

- **Acceso con número de WhatsApp**: registro o inicio de sesión con número y
  contraseña, y vinculación de WhatsApp con un código de emparejamiento
  (*pairing code*). Si la conexión se cae, la app vuelve directo al paso de
  reconexión.
- **Recordatorios**: crear, editar, pausar y activar. Repetición única, diaria,
  semanal, mensual o personalizada (días de la semana), con una o varias horas
  por recordatorio, textos distintos por hora y variantes del mensaje.
- **Filtros** Hoy, Próximos, Todos y Pausados, con contadores y el estado de
  cada envío (programado, enviado, falló, pausado).
- **Destinatarios**: hasta `MAX_RECIPIENTS` por recordatorio (lo define el
  servidor, por defecto 5; la web lo lee de `/schedules/limits`). Pueden ser
  contactos de WhatsApp (`/whatsapp/contacts`), números escritos a mano (con
  selector de país) o **grupos** donde puedes escribir (`/whatsapp/groups`; los
  «solo administradores» no aparecen). El servidor reparte el mismo mensaje en
  unos 5 minutos. `{nombre}` se reemplaza por el primer nombre solo en las
  personas marcadas como «usar su nombre». Cada tarjeta muestra cuántos se
  enviaron en el último ciclo y qué destinatarios fallaron.
- **Ajustes**: estado de WhatsApp, modo claro u oscuro, cerrar sesión,
  desvincular WhatsApp y eliminar la cuenta.
- **Responsive**: en escritorio, barra lateral y pestañas; en móvil, barra
  inferior con el botón «+» al centro (como en la app) y filtros en chips con
  scroll horizontal.

## Stack

- [Vite](https://vite.dev) + [React 19](https://react.dev) + TypeScript
- [Tailwind CSS v4](https://tailwindcss.com) y [shadcn/ui](https://ui.shadcn.com)
  (estilo base-nova, sobre [Base UI](https://base-ui.com))
- [React Router](https://reactrouter.com) y [TanStack Query](https://tanstack.com/query)
- [Vitest](https://vitest.dev) y [Testing Library](https://testing-library.com)
- [oxlint](https://oxc.rs) para el lint

## Requisitos

- Node.js 20.19 o superior (requisito de Vite)
- Un backend de Reminder App accesible (en local, `http://localhost:3000`)

## Puesta en marcha

```bash
cp .env.example .env     # ajusta VITE_API_BASE_URL
npm install
npm run dev              # http://localhost:5173
```

### Variables de entorno

| Variable | Descripción |
|---|---|
| `VITE_API_BASE_URL` | URL base del backend, **sin barra final**. Por defecto `http://localhost:3000`. |

Vite incrusta esta variable al compilar: si cambias la URL del backend, hay que
volver a ejecutar el build.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga en caliente. |
| `npm run build` | Comprueba los tipos (`tsc -b`) y genera `dist/`. |
| `npm run preview` | Sirve `dist/` en local para probar el build. |
| `npm run lint` | Ejecuta oxlint. |
| `npm test` | Ejecuta las pruebas una vez. |
| `npm run test:watch` | Pruebas en modo observador. |

## Pruebas

Las pruebas usan Vitest con jsdom y Testing Library, y se encuentran junto al
código que prueban (`*.test.ts` y `*.test.tsx`):

- `src/lib/schedule.test.ts`: cálculo del próximo envío, filtros, validación del
  formulario y conversión de hora local a UTC.
- `src/components/ScheduleCard.test.tsx`: tarjeta de recordatorio.
- `src/pages/SchedulesPage.test.tsx`: listado, filtros, estados vacío y de error,
  pausar y abrir el formulario.
- `src/components/layout/AppShell.test.tsx`: navegación móvil y menú del usuario.
- `src/pages/EntryPage.test.tsx`: límites de los campos y bloqueo temporal tras un 429.
- `src/lib/api.test.ts` y `src/lib/retry.test.ts`: lectura de `Retry-After` en los errores de la API.

Las pruebas fijan la zona horaria a `America/Lima` (en `vitest.config.ts`), porque
la lógica de fechas depende de ella. jsdom no aplica los *breakpoints* de
Tailwind, así que el diseño responsive se revisa a mano.

## Estructura

```
src/
├── auth/          sesión (JWT en localStorage)
├── whatsapp/      estado de la conexión de WhatsApp (polling)
├── pages/         EntryPage (acceso y vinculación), SchedulesPage, SettingsPage
├── components/
│   ├── layout/    AppShell: barra lateral, encabezado y barra inferior móvil
│   ├── ui/        componentes de shadcn/ui
│   └── …          ScheduleCard, ScheduleSheet (formulario), ContactPicker, etc.
├── lib/           cliente de la API, tipos, lógica de recordatorios, formatos
└── test/          configuración y datos de ejemplo para las pruebas
```

## Asistente IA

`/asistente` configura la IA que responde en el propio chat de WhatsApp del usuario: proveedor, API
key, modelo, instrucciones y límites. La clave solo viaja al guardarla: no se vuelve a mostrar ni
queda en `localStorage` o en la caché. Si el servidor no tiene la función activada (`404` en
`/ai/settings`), la página lo indica.
Ahí mismo se configuran las respuestas automáticas a contactos (`src/components/assistant`). Estado, decisiones y pendientes: `docs/ASISTENTE_IA.md` del
[backend](https://github.com/codigoinerte/Reminder-App-Backend).

Si cambia qué datos se tratan, actualiza `Terms.tsx`, `TERMS_VERSION`, el texto `AI_CONSENT` y
`AI_CONSENT_VERSION` (backend).

## Seguridad

La protección real (validación, consultas parametrizadas, límite de intentos) vive en
el backend; la web añade estas capas:

- **Límites de entrada** (`src/lib/limits.ts`): largo máximo de título, mensaje y
  contraseña (72, el tope de bcrypt), y cantidad de horas y variantes. Se aplican
  con `maxLength` y en `buildInput`. Son una ayuda al usuario: **el backend debe
  imponer los mismos valores**.
- **Demasiados intentos (429)**: la pantalla de acceso bloquea el botón y muestra
  cuánto esperar. Lee la cabecera `Retry-After`; si el navegador no puede leerla
  (CORS), asume 1 minuto. Para que sea legible entre orígenes, el backend debe
  exponerla con `Access-Control-Expose-Headers: Retry-After`.
- **Cabeceras de seguridad**: `vercel.json` define una Content-Security-Policy
  estricta (`script-src 'self'`, sin `unsafe-eval`; `connect-src` admite `https:`),
  `X-Content-Type-Options`, `X-Frame-Options` y `Referrer-Policy`. Si sirves la web
  con otro hosting, configura las mismas cabeceras allí. React escapa el texto que
  muestra, y no se usa `dangerouslySetInnerHTML`.
- **Sesión**: el JWT está en `localStorage`, accesible para cualquier script de la
  página; por eso la CSP bloquea scripts de terceros.

## Despliegue

`npm run build` genera archivos estáticos en `dist/`, que se pueden servir
desde cualquier hosting estático. Dos cosas a tener en cuenta:

- **Rutas de la SPA**: las rutas desconocidas (por ejemplo `/ajustes`) deben
  redirigir a `index.html`. En Apache basta con `FallbackResource /index.html`.
- **CORS**: el backend debe permitir el origen desde el que se sirve la web.

## Notas

- **Sesión**: el JWT (7 días) se guarda en `localStorage`; un 401 cierra la sesión.
- **Zona horaria**: el backend interpreta las horas, el día de la semana y el día
  del mes en UTC. El formulario trabaja en hora local y lo compensa en
  `src/lib/schedule.ts` (por ejemplo, en Lima, 8:00 PM equivale a 01:00 UTC del
  día siguiente). Si las horas de un mismo recordatorio caen en días UTC
  distintos, solo se admiten en repetición diaria.
- **Diferencias con la app móvil**: no hay notificaciones locales ni lectura de
  la agenda del teléfono.
