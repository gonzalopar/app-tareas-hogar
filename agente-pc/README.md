# Agente del PC (pestaña Control)

Programa pequeño que corre en el PC Windows de la casa. Recibe las órdenes que se dan en la pestaña **Control** de la app (tabla `comandos` en Supabase) y las ejecuta en el PC o en la TV LG. Solo hace conexiones salientes: no hay que abrir puertos en el router y la app funciona también fuera de la casa.

Mientras el PC esté apagado o suspendido, nada se ejecuta; las órdenes que esperan más de 2 minutos se descartan.

## Qué hace

- **TV LG (webOS)**, por la red local con la API de LG (`wss://<tv>:3001`, librería [lgtv2](https://www.npmjs.com/package/lgtv2)): encender (Wake-on-LAN), apagar, volumen, silencio, flechas/OK/Atrás/Inicio, abrir apps instaladas, abrir un video de YouTube y mostrar un mensaje en pantalla.
- **PC**: abrir una página, abrir un video de YouTube, volumen, play/pausa/siguiente/anterior, bloquear, suspender, apagar (con 60 s para cancelar) y cancelar el apagado.
- **Voz**: las órdenes en texto de la pestaña *Voz* las interpreta **Claude Code** en este PC (`claude -p`), con la sesión de tu suscripción de Claude. No usa clave de API ni se cobra aparte: consume el límite de uso de tu plan, igual que usar Claude Code a mano. Claude Code corre en la carpeta vacía `claude-vacio`, sin permisos para herramientas: solo devuelve qué órdenes enviar.
- Solo acepta las acciones de `acciones.mjs`. No ejecuta comandos libres.

## Instalación (una vez)

1. Instalar **Node.js 22 o superior** desde nodejs.org.
2. Copiar esta carpeta al PC, por ejemplo en `C:\agente-casa`.
3. En esa carpeta, copiar `.env.example` como `.env` y completar:
   - `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`: los mismos de la app.
   - `CORREO` y `CLAVE`: la cuenta del hogar.
   - `TV_IP`: la IP de la TV. Conviene reservarla en el router.
   - Segunda TV (opcional): `TV2_IP`, `TV2_MAC` y `TV2_NOMBRE`. Su autorización queda en `clave-tv2`. `TV_NOMBRE`/`TV2_NOMBRE` (p. ej. living, dormitorio) se muestran en la app y la voz los entiende.
4. Abrir una terminal en la carpeta y ejecutar `npm install`.
5. Claude Code (para la voz): instalarlo con el instalador oficial (code.claude.com → *Set up*; en Windows deja `claude.exe` en el PATH), ejecutar `claude` una vez en la terminal e iniciar sesión con tu cuenta de Claude. Comprobar con `claude -p "hola"`.
6. En la TV:
   - Activar el encendido por red: *Configuración → General → Dispositivos → Configuración de TV → Encender a través de Wi-Fi* (o *Mobile TV On*; el nombre cambia según el modelo).
   - Actualizar el software de la TV (en octubre de 2026 LG corrigió una falla de seguridad del servicio del puerto 3001).
7. Primera conexión: ejecutar `npm start` con la TV encendida. En la TV aparece una solicitud de conexión: **aceptarla**. La clave queda guardada en `clave-tv` y no se vuelve a pedir. Cerrar con Ctrl+C.
8. Arranque automático: doble clic en `instalar-inicio.cmd`. Crea un acceso directo en la carpeta Inicio de Windows que lanza el agente sin ventana al iniciar sesión y lo reinicia si se cae. Para iniciarlo ya, doble clic en `iniciar-oculto.vbs`.

El registro queda en `agente.log` (el de la vez anterior, en `agente-anterior.log`).

## Notas

- El agente debe correr con la sesión de Windows iniciada: bloquear, volumen y abrir páginas actúan sobre esa sesión.
- *Suspender*: si la hibernación de Windows está activada, el PC hiberna en vez de suspender.
- Si YouTube en la TV abre el video sin reproducirlo, poner `YOUTUBE_ENTER_MS=8000` en `.env`. Si aparece "¿Quién está viendo?", hay que elegir el perfil con las flechas.
- Si la voz responde "No encontré Claude Code", poner en `.env` la ruta completa de `claude.exe` en `CLAUDE_BIN` (con `where claude` se ve). Una instalación por npm deja `claude.cmd`, que no sirve aquí: usa el instalador oficial.
- Para detenerlo: Administrador de tareas → `Node.js JavaScript Runtime` → Finalizar tarea. Para quitar el arranque automático, borrar *Agente casa* de la carpeta Inicio (`Win+R` → `shell:startup`).
