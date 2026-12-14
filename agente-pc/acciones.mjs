// Lista cerrada de acciones que el agente acepta. Es la misma que valida la app
// (src/lib/ordenes.ts): cualquier otra orden se rechaza sin ejecutar nada.

export const BOTONES_TV = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'ENTER', 'BACK', 'HOME', 'PLAY', 'PAUSE', 'EXIT']
export const TECLAS_PC = ['play_pausa', 'siguiente', 'anterior']
export const ACCIONES = {
  tv: ['encender', 'apagar', 'volumen_subir', 'volumen_bajar', 'volumen', 'silenciar', 'tecla', 'abrir_app', 'youtube', 'mensaje'],
  pc: ['abrir_url', 'youtube', 'volumen_subir', 'volumen_bajar', 'silenciar', 'multimedia', 'bloquear', 'suspender', 'apagar', 'cancelar_apagado'],
}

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

/** Busca una app instalada en la TV por id exacto o por nombre ("netflix" → Netflix). */
export function buscarApp(apps, app) {
  const q = String(app).toLowerCase()
  return apps.find(a => a.id === app) ?? apps.find(a => a.titulo.toLowerCase() === q) ?? apps.find(a => a.titulo.toLowerCase().includes(q)) ?? null
}
