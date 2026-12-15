// Lista cerrada de acciones que el agente acepta. Es la misma que valida la app
// (src/lib/ordenes.ts): cualquier otra orden se rechaza sin ejecutar nada.

export const BOTONES_TV = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'ENTER', 'BACK', 'HOME', 'PLAY', 'PAUSE', 'EXIT']
export const TECLAS_PC = ['play_pausa', 'siguiente', 'anterior']
const ACCIONES_TV = ['encender', 'apagar', 'volumen_subir', 'volumen_bajar', 'volumen', 'silenciar', 'tecla', 'abrir_app', 'youtube', 'mensaje']
export const ACCIONES = {
  tv: ACCIONES_TV,
  tv2: ACCIONES_TV,
  pc: ['abrir_url', 'youtube', 'volumen_subir', 'volumen_bajar', 'silenciar', 'multimedia', 'bloquear', 'suspender', 'apagar', 'cancelar_apagado', 'interpretar'],
}
/** Acciones del PC que, pedidas por voz, no se ejecutan sin un toque de confirmación en la app. */
export const DELICADAS = ['apagar', 'suspender', 'bloquear']

/** Devuelve null si la orden es válida, o el motivo del rechazo. */
export function motivoRechazo({ dispositivo, accion, params = {} }) {
  if (!ACCIONES[dispositivo]) return `dispositivo desconocido: ${dispositivo}`
  if (!ACCIONES[dispositivo].includes(accion)) return `acción no permitida: ${accion}`
  const p = params ?? {}
  const malo = (m) => `parámetro inválido: ${m}`
  switch (accion) {
    case 'abrir_url': return typeof p.url === 'string' && /^https?:\/\/\S+$/.test(p.url) && p.url.length <= 2000 ? null : malo('url')
    case 'youtube': return typeof p.video_id === 'string' && /^[\w-]{6,20}$/.test(p.video_id) ? null : malo('video_id')
    case 'tecla': return BOTONES_TV.includes(p.boton) ? null : malo('boton')
    case 'multimedia': return TECLAS_PC.includes(p.tecla) ? null : malo('tecla')
    case 'volumen': return Number.isInteger(p.nivel) && p.nivel >= 0 && p.nivel <= 100 ? null : malo('nivel')
    case 'abrir_app': return typeof p.app === 'string' && p.app.length > 0 && p.app.length <= 80 ? null : malo('app')
    case 'mensaje': return typeof p.texto === 'string' && p.texto.length > 0 && p.texto.length <= 200 ? null : malo('texto')
    case 'interpretar': return typeof p.texto === 'string' && p.texto.trim().length > 0 && p.texto.length <= 500 ? null : malo('texto')
    default: return null
  }
}

/**
 * Teclas virtuales de Windows que se envían con WScript.Shell.SendKeys:
 * 175 volumen +, 174 volumen −, 173 silencio, 179 play/pausa, 176 siguiente, 177 anterior.
 * Cada toque de volumen mueve 2 puntos; se envían 5 para notar el cambio.
 */
const TECLA_VIRTUAL = { volumen_subir: [175, 5], volumen_bajar: [174, 5], silenciar: [173, 1], play_pausa: [179, 1], siguiente: [176, 1], anterior: [177, 1] }
const enviarTeclas = (codigo, veces) => ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  `$w = New-Object -ComObject WScript.Shell; 1..${veces} | ForEach-Object { $w.SendKeys([char]${codigo}) }`]]

/** Programa y argumentos para una acción del PC (Windows). Sin shell: los argumentos no se interpretan. */
export function comandoPc(accion, params = {}) {
  switch (accion) {
    case 'abrir_url': return ['rundll32.exe', ['url.dll,FileProtocolHandler', params.url]]
    case 'youtube': return ['rundll32.exe', ['url.dll,FileProtocolHandler', `https://www.youtube.com/watch?v=${params.video_id}`]]
    case 'volumen_subir': case 'volumen_bajar': case 'silenciar': return enviarTeclas(...TECLA_VIRTUAL[accion])
    case 'multimedia': return enviarTeclas(...TECLA_VIRTUAL[params.tecla])
    case 'bloquear': return ['rundll32.exe', ['user32.dll,LockWorkStation']]
    // Si la hibernación está activada, SetSuspendState hiberna en vez de suspender.
    case 'suspender': return ['rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']]
    case 'apagar': return ['shutdown.exe', ['/s', '/t', '60', '/c', 'Apagado pedido desde la app de la casa. Se cancela desde la app.']]
    case 'cancelar_apagado': return ['shutdown.exe', ['/a']]
    default: throw new Error(`acción del PC sin comando: ${accion}`)
  }
}

/** Normaliza una MAC a "b0:37:95:4c:1f:30" (acepta guiones, dos puntos y mayúsculas). */
export const normalizarMac = mac => String(mac ?? '').toLowerCase().replace(/-/g, ':').trim()

/**
 * IP de un equipo según la salida de `arp -a` (Windows: "  192.168.0.11   b0-37-95-4c-1f-30   dinámico").
 * Sirve para encontrar una TV que cambió de IP porque el router le asignó otra.
 */
export function ipDeMac(salidaArp, mac) {
  const buscada = normalizarMac(mac)
  if (!buscada) return null
  for (const linea of String(salidaArp).split(/\r?\n/)) {
    const m = linea.match(/(\d{1,3}(?:\.\d{1,3}){3})\s+([0-9a-f]{2}(?:[-:][0-9a-f]{2}){5})/i)
    if (m && normalizarMac(m[2]) === buscada) return m[1]
  }
  return null
}

/**
 * Apps comunes de webOS con su id, para TVs que no dejan leer la lista de apps (responden
 * "401 insufficient permissions" a listLaunchPoints). Abrirlas por id funciona igual.
 */
export const APPS_CONOCIDAS = [
  { id: 'youtube.leanback.v4', titulo: 'YouTube' },
  { id: 'netflix', titulo: 'Netflix' },
  { id: 'com.disney.disneyplus-prod', titulo: 'Disney+' },
  { id: 'amazon', titulo: 'Prime Video' },
  { id: 'com.hbo.hbomax', titulo: 'Max' },
  { id: 'spotify-beehive', titulo: 'Spotify' },
  { id: 'com.webos.app.browser', titulo: 'Navegador' },
]

/** Busca una app instalada en la TV por id exacto o por nombre ("netflix" → Netflix). */
export function buscarApp(apps, app) {
  const q = String(app).toLowerCase()
  return apps.find(a => a.id === app) ?? apps.find(a => a.titulo.toLowerCase() === q) ?? apps.find(a => a.titulo.toLowerCase().includes(q)) ?? null
}

// ---------- Voz: Claude Code (claude -p) con la suscripción iniciada en este PC ----------

const ACCIONES_VOZ = { tv: ACCIONES.tv, tv2: ACCIONES.tv2, pc: ACCIONES.pc.filter(a => a !== 'interpretar') }

/**
 * Instrucciones para Claude Code. Solo traduce texto a órdenes; no usa herramientas.
 * `teles`: televisores configurados, p. ej. [{ id: 'tv', nombre: 'living', apps: ['YouTube'] }, { id: 'tv2', nombre: 'dormitorio', apps: [] }].
 */
export function instrucciones(teles) {
  const lista = teles.length ? teles : [{ id: 'tv', apps: [] }]
  const lineasTv = lista.map(t => `- "${t.id}": televisor LG webOS${t.nombre ? ` del ${t.nombre}` : t.id === 'tv2' ? ' (la segunda TV)' : ' (la TV principal)'}. Acciones: ${ACCIONES_VOZ.tv.join(', ')}. Apps instaladas: ${t.apps?.length ? t.apps.join(', ') : '(desconocidas)'}.`)
  return `Eres el control remoto de una casa en Chile. Conviertes lo que dice la persona en órdenes para estos dispositivos:
${lineasTv.join('\n')}
- "pc": computador Windows. Acciones: ${ACCIONES_VOZ.pc.join(', ')}.

Parámetros (usa null en los que no apliquen):
- youtube: "consulta" con lo que hay que buscar en YouTube (por ejemplo "Mon Laferte karaoke"). El sistema busca y elige el primer video.
- abrir_app (tv): "app" con el nombre de la app tal como aparece en la lista de apps instaladas.
- abrir_url (pc): "url" completa con https://.
- tecla (tv): "boton" uno de ${BOTONES_TV.join(', ')}.
- multimedia (pc): "tecla" uno de ${TECLAS_PC.join(', ')}.
- volumen (tv): "nivel" de 0 a 100. Para "sube/baja el volumen" usa volumen_subir/volumen_bajar; puedes repetir la orden hasta 5 veces si piden "harto".
- silenciar: "activo" true para silenciar, false para quitar el silencio.
- mensaje (tv): "texto" corto que aparece en pantalla.

Reglas:
- "tele", "televisor", "la TV" o no decir dispositivo para videos y apps → ${lista[0].id}. Si nombran la otra TV (por su lugar o "la otra tele", "la TV 2"), usa ${lista.length > 1 ? lista[1].id : 'tv2'}. "compu", "computador", "PC", "notebook" → pc.
- Si piden algo que no está en la lista, no inventes acciones: deja "ordenes" vacío y explica en "respuesta" qué sí puedes hacer.
- No uses herramientas ni leas archivos: responde solo con el JSON pedido.
- "respuesta": una frase corta en español de Chile que diga lo que vas a hacer.`
}

const nul = t => ({ type: [t, 'null'] })
export const ESQUEMA_VOZ = {
  type: 'object',
  additionalProperties: false,
  required: ['respuesta', 'ordenes'],
  properties: {
    respuesta: { type: 'string' },
    ordenes: {
      type: 'array',
      maxItems: 6,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['dispositivo', 'accion', 'params'],
        properties: {
          dispositivo: { type: 'string', enum: ['tv', 'tv2', 'pc'] },
          accion: { type: 'string', enum: [...new Set([...ACCIONES_VOZ.tv, ...ACCIONES_VOZ.pc])] },
          params: {
            type: 'object',
            additionalProperties: false,
            required: ['consulta', 'app', 'url', 'boton', 'tecla', 'nivel', 'activo', 'texto'],
            properties: { consulta: nul('string'), app: nul('string'), url: nul('string'), boton: nul('string'), tecla: nul('string'), nivel: nul('integer'), activo: nul('boolean'), texto: nul('string') },
          },
        },
      },
    },
  },
}

/** Argumentos de `claude -p`. Sin --bare, porque --bare no usa la sesión de la suscripción. */
export function argumentosClaude(teles, modelo) {
  return [
    '-p',
    '--output-format', 'json',
    '--json-schema', JSON.stringify(ESQUEMA_VOZ),
    '--append-system-prompt', instrucciones(teles),
    '--permission-mode', 'dontAsk',
    '--permission-prompts', 'none',
    ...(modelo ? ['--model', modelo] : []),
  ]
}

/**
 * Convierte la salida de `claude -p --output-format json` en órdenes listas para la tabla.
 * Quita los nulos, descarta lo que no pasa la validación y separa lo que requiere confirmar.
 * Las órdenes `youtube` quedan con `consulta`: el agente las resuelve a un video después.
 */
export function leerSalidaClaude(stdout) {
  const j = JSON.parse(stdout)
  const s = j.structured_output
  if (!s || !Array.isArray(s.ordenes)) throw new Error(j.is_error ? String(j.result ?? 'Claude Code falló') : 'Claude no devolvió órdenes.')
  const ordenes = [], porConfirmar = []
  for (const o of s.ordenes.slice(0, 6)) {
    const params = Object.fromEntries(Object.entries(o.params ?? {}).filter(([, v]) => v !== null))
    const orden = { dispositivo: o.dispositivo, accion: o.accion, params }
    if (orden.accion === 'interpretar' || !ACCIONES_VOZ[orden.dispositivo]?.includes(orden.accion)) continue
    if (orden.accion === 'youtube') { if (typeof params.consulta === 'string' && params.consulta.trim()) ordenes.push(orden); continue }
    if (motivoRechazo(orden)) continue
    if (orden.dispositivo === 'pc' && DELICADAS.includes(orden.accion)) porConfirmar.push(orden)
    else ordenes.push(orden)
  }
  return { respuesta: String(s.respuesta ?? ''), ordenes, por_confirmar: porConfirmar }
}
