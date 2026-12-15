/**
 * Control de dispositivos (migración 015). La app no habla con la TV ni con el PC:
 * deja una orden en `comandos` y el agente del PC (carpeta agente-pc) la ejecuta.
 */
/** tv y tv2: televisores LG webOS de la casa (el agente los configura con TV_IP y TV2_IP). */
export type Dispositivo = 'tv' | 'tv2' | 'pc'
export type Params = Record<string, string | number | boolean>
export interface Orden { dispositivo: Dispositivo; accion: string; params?: Params; descripcion?: string }
export interface Comando extends Orden {
  id: number
  params: Params
  perfil_id: number | null
  creado_en: string
  estado: 'pendiente' | 'hecho' | 'error' | 'vencido'
  resultado: string | null
  ejecutado_en: string | null
}
export interface AppTv { id: string; titulo: string }
export interface InfoTv { nombre?: string; conectada?: boolean; encendida?: boolean; apps?: AppTv[]; volumen?: number; silenciada?: boolean; error?: string }
export interface InfoAgente {
  version?: string
  pc?: { nombre?: string }
  tv?: InfoTv
  tv2?: InfoTv
}
export interface Agente { id: string; visto_en: string; info: InfoAgente }

/** Botones del control de la TV (nombres del socket de entrada de webOS). */
export const BOTONES_TV = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'ENTER', 'BACK', 'HOME', 'PLAY', 'PAUSE', 'EXIT'] as const
export const TECLAS_PC = ['play_pausa', 'siguiente', 'anterior'] as const

/** Acciones que el agente acepta. Lo mismo valida el agente; cualquier otra cosa se rechaza. */
const ACCIONES_TV = ['encender', 'apagar', 'volumen_subir', 'volumen_bajar', 'volumen', 'silenciar', 'tecla', 'abrir_app', 'youtube', 'mensaje'] as const
export const ACCIONES: Record<Dispositivo, readonly string[]> = {
  tv: ACCIONES_TV,
  tv2: ACCIONES_TV,
  // interpretar: texto libre que Claude Code, en el PC, convierte en otras órdenes.
  pc: ['abrir_url', 'youtube', 'volumen_subir', 'volumen_bajar', 'silenciar', 'multimedia', 'bloquear', 'suspender', 'apagar', 'cancelar_apagado', 'interpretar'],
}

/** Nombre corto del dispositivo para el historial y los títulos. */
export const NOMBRE_DISPOSITIVO: Record<Dispositivo, string> = { tv: 'TV', tv2: 'TV 2', pc: 'PC' }

/** El agente manda un latido cada 30 s; con 90 s sin latido se da por desconectado. */
export const enLinea = (a: Agente | null, ahora = Date.now()) => !!a && ahora - new Date(a.visto_en).getTime() < 90_000

/** Texto corto para el historial: "TV · Volumen +", "PC · Abrir youtube.com". */
export function describir(o: Orden): string {
  if (o.descripcion) return o.descripcion
  const p = o.params ?? {}
  const nombres: Record<string, string> = {
    encender: 'Encender', apagar: 'Apagar', volumen_subir: 'Volumen +', volumen_bajar: 'Volumen −',
    volumen: `Volumen ${p.nivel ?? ''}`, silenciar: p.activo === false ? 'Quitar silencio' : 'Silenciar',
    tecla: `Tecla ${p.boton ?? ''}`, abrir_app: `Abrir ${p.app ?? ''}`, youtube: `YouTube: ${p.titulo ?? p.video_id ?? ''}`,
    mensaje: `Mensaje: ${p.texto ?? ''}`, abrir_url: `Abrir ${String(p.url ?? '').replace(/^https?:\/\//, '').slice(0, 40)}`,
    multimedia: { play_pausa: 'Play / pausa', siguiente: 'Siguiente', anterior: 'Anterior' }[String(p.tecla)] ?? 'Multimedia',
    bloquear: 'Bloquear', suspender: 'Suspender', cancelar_apagado: 'Cancelar apagado',
  }
  if (o.accion === 'interpretar') return `Voz: “${String(p.texto ?? '').slice(0, 80)}”`
  return `${NOMBRE_DISPOSITIVO[o.dispositivo] ?? o.dispositivo} · ${nombres[o.accion] ?? o.accion}`
}

/** Valida una orden antes de enviarla (la misma regla que aplica el agente). */
export function ordenValida(o: Orden): boolean {
  if (!ACCIONES[o.dispositivo]?.includes(o.accion)) return false
  const p = o.params ?? {}
  switch (o.accion) {
    case 'abrir_url': return typeof p.url === 'string' && /^https?:\/\/\S+$/.test(p.url) && p.url.length <= 2000
    case 'youtube': return typeof p.video_id === 'string' && /^[\w-]{6,20}$/.test(p.video_id)
    case 'tecla': return (BOTONES_TV as readonly string[]).includes(String(p.boton))
    case 'multimedia': return (TECLAS_PC as readonly string[]).includes(String(p.tecla))
    case 'volumen': return typeof p.nivel === 'number' && p.nivel >= 0 && p.nivel <= 100
    case 'abrir_app': return typeof p.app === 'string' && p.app.length > 0 && p.app.length <= 80
    case 'mensaje': return typeof p.texto === 'string' && p.texto.length > 0 && p.texto.length <= 200
    case 'interpretar': return typeof p.texto === 'string' && p.texto.trim().length > 0 && p.texto.length <= 500
    default: return true
  }
}
