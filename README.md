# Tareas del hogar

App web instalable (PWA) para repartir las tareas de la casa entre dos perfiles, con sincronización en tiempo real vía Supabase.

## Reglas

- Las tareas tienen **periodicidad** (`diario`, `semanal`, `mensual`) y **puntos**.
- Cada perfil **toma** las tareas que quiera. Una tarea tomada queda bloqueada para el otro perfil hasta que se suelte.
- **Completa** se puede pulsar una vez por período: día calendario, semana (domingo 22:00 a domingo 22:00) o mes calendario, siempre en hora de Chile (`America/Santiago`).
- Una tarea tomada que llega al fin de su período sin completarse **no suma**, pero tampoco resta: queda como *no cumplida* con 0 puntos en la semana en que vence el período. El puntaje por tarea nunca baja de 0; solo un ajuste manual "Quitarme" puede restar.
- **Transferencias**: en Mis tareas se ven las tareas del otro perfil. Si hiciste una que no es tuya, presiona *Lo hice yo*; el otro perfil recibe una solicitud y, si la aprueba, los puntos de esa ocurrencia pasan a quien la hizo y al dueño no le queda como no cumplida.
- **Tareas compartidas** (migración 006): al crear o editar una tarea se puede marcar *Compartida*. No tiene dueño, ambos la ven en Mis tareas y cualquiera la marca cada vez que la hace (por ejemplo, lavar o guardar la loza varias veces al día). Cada vez suma sus puntos a quien la hizo, y nunca queda como no cumplida.
- **Tienda** (migraciones 018 y 019), con estética de videojuego en pixel art (local con toldo y letrero, el luchador del otro perfil como vendedor, estantes con marcos por rareza: Común en blanco, Infrecuente en verde, Raro en azul, Épico en morado y Legendario en naranjo; cada artículo puede tener una rareza fija (migración 023; el Glotón es Infrecuente, Harley Quinn Rara, y el Aventurero y Lara Croft Legendarios) y si no va según el precio: hasta 15 común, 30 infrecuente, 80 raro, 150 épico, más legendario): se paga con el saldo canjeable, que es todo lo ganado (menos las restas manuales) menos lo canjeado o comprado; gastar no altera los puntajes semanales. La base valida el saldo en cada canje o compra (`canjear`, `comprar_articulo`, `saldo_canjeable`).
  - *Premios*: cada premio lo ofrece un perfil (solo lo canjea el otro) o *la casa* (cualquiera lo canjea y lo entrega el otro). El precio lo pone quien lo ofrece. El canje queda *pendiente* hasta que quien lo entrega lo marca *Entregado*; puede rechazarlo con un motivo, y quien canjeó puede cancelarlo mientras esté pendiente. Rechazar o cancelar devuelve los puntos. La función `avisos` notifica el canje a quien lo entrega y la entrega o el rechazo a quien lo canjeó.
  - *Skins*: diseños de invitación, personajes que se asoman sobre la invitación y luchadores del duelo. Se compran una vez y quedan para siempre; el luchador se equipa en la tienda, y el diseño y el personaje se eligen al invitar. Lo que ya existía viene incluido (precio 0).
  - *Agregar un skin sin código*: Tienda → Skins → *Agregar skin*. Cada skin es una fila de `articulos` más una imagen en el depósito público `tienda` de Supabase Storage (máx. 2 MB):
    - *Luchador*: PNG en pixel art con fondo transparente, unos 60×80 px.
    - *Personaje*: PNG o WebP transparente, unos 740 px de ancho, con el borde de abajo recto.
    - *Diseño de invitación*: una plantilla con parámetros (`articulos.estilo`): color de fondo o degradado, imagen de fondo opcional con velo, color de texto y de acento, tipografía (manuscrita, clásica, art déco, neón, aventura o moderna), encabezado, texto del botón aceptar, emoji del sobre y personaje por defecto. El editor muestra una vista previa. La invitación guarda una copia del diseño al enviarse, así no cambia si después se edita.
    - El lápiz de cada artículo permite cambiar nombre, precio, imagen o parámetros, o retirarlo de la venta (quien ya lo tiene lo conserva).
- **Historial**: gráfico de puntos por semana (últimas 8) y por mes (últimos 6).
- **Recordatorios push** (función `avisos`, cada 15 min): tarea diaria sin completar a las 20:00, semanal el domingo a las 18:00, mensual el último día a las 10:00. **Resumen** el domingo a las 22:00 con el ganador y lo no cumplido; también aparece en la app hasta 3 días después del cierre.
- **Mensajes** (migración 007): pestaña de chat entre los dos perfiles, al estilo WhatsApp. Burbujas por día, ✓ enviado y ✓✓ leído, contador de no leídos en la pestaña y en el ícono de la app. Al enviar, la app llama a la función `avisos` con la sesión del hogar y el otro teléfono recibe una notificación con el nombre de quien escribe y el texto; varios mensajes seguidos se agrupan en una sola notificación. Si el chat ya está abierto en pantalla no se notifica. Tocar la notificación abre la pestaña Mensajes. Requiere tener activadas las notificaciones en ese teléfono.
- **Responder citando** (migración 017): en Mensajes, deslizar una burbuja hacia la derecha la deja como cita sobre el cuadro de texto (la ✕ la quita); mantenerla presionada (o clic derecho en el PC) abre un menú con *Responder* y *Copiar*. La respuesta muestra arriba la cita con el nombre y el texto (o 📷 Foto / 📅 invitación, con miniatura si la foto sigue vigente); tocar la cita lleva al mensaje original y lo destaca. La referencia se guarda en `mensajes.responde_a`. Si el original ya no está entre los últimos 500 cargados, la cita dice *Mensaje no disponible*.
- **Películas** (migración 009): pestaña con una lista compartida donde cada perfil propone películas. *Girar la ruleta* elige una al azar entre las que aún no han visto (porciones azules y naranjas según quién la propuso). El resultado se guarda y aparece en ambos teléfonos; si el otro tiene la pestaña abierta, ve girar la ruleta. *Otra vez* vuelve a girar; al girar suena un clic por cada porción y una campanita al final (se silencia con el parlante de la tarjeta); *Ya la vimos* la saca de la ruleta y la deja en *Ya vistas*, desde donde se puede devolver.
- **Pololeo** (migración 011): pestaña que solo aparece en el perfil de Gonzalo (por nombre, `DUENO_POLOLEO` en `src/lib/pololeo.ts`). Por ahora la base no la protege: es visible solo en la app.
  - *Banco de panoramas* por categoría (comida, salida, panorama, viaje, regalo, detalle); la migración precarga 22 ideas.
  - *Sugerencias*: la función `avisos` sugiere un panorama el día y la hora configurados (por defecto miércoles 12:00, cada semana) y avisa por push. Elige al azar dando más peso a lo que no se hace hace tiempo, cambia de categoría respecto del último y castiga lo marcado como "no repetir". También hay un botón *Sugiéreme un panorama*.
  - *Ciclo*: sugerido → planificado (día, hora, duración, lugar) → confirmado → realizado o cancelado. Al marcarlo realizado se registra fecha, nota de 1 a 5, comentario y si repetirlo; el resumen muestra días desde el último, panoramas del mes y nota promedio.
  - *Lo que le gusta* (migración 012): notas rápidas de tipo *Quiere*, *Le gusta*, *No le gusta* o *Datos*. Lo que "quiere" se puede planificar o marcar como cumplido, y entra en las sugerencias: pasada una semana desde que se anotó, la sugerencia alterna entre eso (lo más antiguo primero) y un panorama del banco. Al registrar como realizado un plan que nació de ahí, queda cumplido.
  - *Invitarla desde el chat* (migración 013): en Mensajes, solo el perfil de Gonzalo ve un botón de calendario junto a la cámara. Crea el evento en su Google Calendar mediante el script y le envía a ella la invitación de Google para aceptar (el correo se guarda la primera vez). Opcionalmente avisa por el chat, y queda como plan confirmado en la agenda de Pololeo. Requiere el script actualizado (`google-apps-script/pololeo.gs`, con soporte de invitados).
  - *Invitar sin script* (migración 014): el otro perfil también tiene el botón 📅 en Mensajes. Abre Google Calendar con el evento listo y el correo de Gonzalo como invitado (parámetro `add`); al tocar Guardar queda en su calendario y a él le llega la invitación. El correo se guarda en `perfiles.correo`.
  - *Invitaciones con formato* (migración 016): el botón 📅 del chat envía la invitación como tarjeta en la conversación. Al abrirla se ve a pantalla completa con el formato elegido (Romántica, Elegante, Gala, Fiesta, Ruta o Cordillera; Romántica y Elegante llevan el galán asomado arriba, Ruta y Cordillera el excursionista y Fiesta el personaje Disco, con el encabezado y el título dentro de su marco dorado (el Glotón, pensado para invitaciones a comer, el Aventurero y Lara Croft, para salidas al aire libre, y Harley Quinn, para fiestas, también traen marco y se eligen al invitar); el arte está en `src/assets/`) y el título, fecha, lugar y mensaje que escribió quien invita. Quien la recibe responde desde ahí: acepta, dice que no puede o propone otra fecha; quien invitó acepta o rechaza el cambio, o cancela. Cada respuesta queda en la tarjeta (`mensajes.invitacion`) y se envía como mensaje, con su notificación. La invitación de Google Calendar es opcional; si la creó el perfil con el script, aceptar un cambio de fecha mueve el evento y cancelar lo borra.
  - *Fechas clave* anuales o únicas, con avisos (por defecto 14 días, 3 días y el mismo día, a las 10:00).
  - *Google Calendar*: al confirmar, el evento se crea, mueve o borra solo mediante un Google Apps Script propio (`google-apps-script/pololeo.gs`). Se configura en Pololeo → *Sugerencias y Google Calendar*: *Copiar script* (lleva una clave aleatoria), pegarlo en script.google.com, implementarlo como *Aplicación web* (ejecutar como Yo, acceso Cualquier usuario) y pegar la URL `/exec`. Sin script, los confirmados muestran un enlace *Agregar a Google Calendar*.
- **Control** (migración 015): la app tiene dos pestañas arriba, **Hogar** (todo lo anterior, con sus subpestañas abajo) y **Control**, con las subpestañas *TV*, *PC* y *Voz*. Las órdenes se guardan en la tabla `comandos` y las ejecuta el agente del PC (carpeta [`agente-pc`](agente-pc/README.md)), que controla el propio PC y la TV LG por la red local. Arriba se ve si el PC está en línea y el estado de la TV.
  - *TV*: encender/apagar, cruceta, volumen, apps instaladas y buscar un video de YouTube para abrirlo en la TV.
  - *PC*: abrir una página, multimedia, volumen, YouTube, bloquear, suspender y apagar (pide confirmar).
  - *Voz*: se dicta o escribe una orden ("pon en la tele un karaoke de Mon Laferte"). La app la deja como orden `interpretar` y el agente se la pasa a **Claude Code en el PC** (`claude -p`, con la sesión de la suscripción iniciada ahí, sin clave de API ni cobro aparte). Si es un video, lo busca con la función `control`. Apagar, suspender o bloquear el PC por voz pide confirmar. Requiere el PC encendido.
  - Secreto de la función `control` (Supabase → *Edge Functions → Secrets*): `YOUTUBE_API_KEY` (Google Cloud → *YouTube Data API v3*; 100 búsquedas al día gratis). Se publica sola al cambiar `supabase/functions/control`, con verificación JWT.
- La semana **cierra los domingos a las 22:00** hora de Chile. El historial de semanas cerradas queda en la pestaña Puntajes.
- El Excel se carga desde la app (pestaña Lista → Cargar Excel). Primera fila: `Tarea | Periodicidad | Puntos`. Las tareas con el mismo nombre se actualizan, las nuevas se agregan y no se borra nada.

## Puesta en marcha

1. **Supabase**: crear un proyecto gratuito. Las tablas se crean solas: ver *Cambios de base de datos* más abajo.
2. En *Authentication → Users → Add user* crear la cuenta compartida del hogar (correo y contraseña).
3. En *Authentication → Sign In / Providers* desactivar **Allow new users to sign up** para que nadie más pueda crear cuentas.
4. En *Settings → API Keys* copiar la URL del proyecto y la **publishable key**.
5. Poner la URL y la publishable key en `.env.production`. **GitHub**: en *Settings → Pages* elegir *Source: GitHub Actions*.
6. Abrir la URL publicada en Chrome de cada Android y usar *Agregar a pantalla principal / Instalar app*.

## Cambios de base de datos (automáticos)

Los cambios de base de datos viven en `supabase/migrations/`, un archivo `.sql` por cambio, con nombre `AAAAMMDDHHMMSS_descripcion.sql`. Al publicar en `main`, el flujo *Publicar en GitHub Pages* primero aplica en Supabase las migraciones que falten (`supabase db push`), cada una una sola vez, y recién después publica la app. Si una migración falla, la app no se publica.

Secretos del repositorio (*Settings → Secrets and variables → Actions*): `SUPABASE_ACCESS_TOKEN` (Supabase → *Account → Access Tokens*) y `SUPABASE_DB_PASSWORD` (contraseña de la base de datos). El identificador del proyecto está en el flujo.

Las migraciones `20260101000001` a `20260101000005` se aplicaron a mano en el SQL Editor; el flujo las marca como aplicadas la primera vez sin volver a ejecutarlas.

## Funciones (Supabase Edge Functions)

`control` (`supabase/functions/control/index.ts`) se publica tal cual; ver *Control* arriba.

### Avisos

`supabase/functions/avisos/fuente.ts` se empaqueta con `npm run funcion` en `index.ts` (un solo archivo). Se despliega sola al publicar en `main` cuando cambia algo en `supabase/functions/` (nombre `avisos`, verificación JWT desactivada; se protege con el encabezado `x-cron-secret`). Secretos de la función: `VAPID_KEYS` (JSON con las claves JWK) y `CRON_SECRET`. La clave pública VAPID está en `src/lib/push.ts`. La programación se hace con `pg_cron` + `pg_net` cada 15 minutos.

## Desarrollo

Vista de demostración con datos ficticios: `npm run dev` y abrir `http://localhost:5173/?demo`.


```sh
cp .env.example .env.local   # completar valores
npm install
npm test
npm run dev
```
