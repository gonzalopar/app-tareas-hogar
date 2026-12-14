// Lógica de la pestaña Pololeo, sin dependencias de React ni de Supabase: la usan la app y la
// función programada "avisos" (sugerencias periódicas y avisos de fechas clave).
import { fromZonedTime, toZonedTime } from 'date-fns-tz'
import { ZONA } from './semana.ts'

export type Categoria = 'comida' | 'salida' | 'panorama' | 'viaje' | 'regalo' | 'detalle'
export const CATEGORIAS: Categoria[] = ['comida', 'salida', 'panorama', 'viaje', 'regalo', 'detalle']
export const NOMBRE_CATEGORIA: Record<Categoria, string> = {
  comida: 'Comida', salida: 'Salida', panorama: 'Panorama', viaje: 'Viaje', regalo: 'Regalo', detalle: 'Detalle',
}
export const EMOJI_CATEGORIA: Record<Categoria, string> = {
  comida: '🍽️', salida: '🎭', panorama: '🌄', viaje: '🧳', regalo: '🎁', detalle: '💌',
}

export type EstadoPlan = 'sugerido' | 'descartado' | 'planificado' | 'confirmado' | 'realizado' | 'cancelado'
/** Estados en los que el panorama "está en curso" (no se vuelve a sugerir). */
export const EN_CURSO: EstadoPlan[] = ['sugerido', 'planificado', 'confirmado']

export interface Panorama {
  id: number; titulo: string; categoria: Categoria; costo_estimado: number | null
  notas: string | null; archivado: boolean; creado_en: string
}
export interface Plan {
  id: number; panorama_id: number | null; gusto_id: number | null; titulo: string; categoria: Categoria; estado: EstadoPlan
  automatica: boolean; inicio: string | null; duracion_min: number | null; lugar: string | null; notas: string | null
  evento_id: string | null; gasto: number | null; nota: number | null; comentario: string | null; repetir: boolean | null
  creado_en: string; realizado_en: string | null
  /** Creado desde el chat: ella recibió la invitación en su calendario. */
  invitada?: boolean
}
export type TipoGusto = 'quiere' | 'le_gusta' | 'no_le_gusta' | 'dato'
export const TIPOS_GUSTO: TipoGusto[] = ['quiere', 'le_gusta', 'no_le_gusta', 'dato']
export const NOMBRE_TIPO_GUSTO: Record<TipoGusto, string> = { quiere: 'Quiere', le_gusta: 'Le gusta', no_le_gusta: 'No le gusta', dato: 'Datos' }
export const EMOJI_TIPO_GUSTO: Record<TipoGusto, string> = { quiere: '✨', le_gusta: '💛', no_le_gusta: '🚫', dato: '📝' }
export interface Gusto { id: number; texto: string; tipo: TipoGusto; categoria: Categoria; listo_en: string | null; creado_en: string }
export interface FechaClave { id: number; nombre: string; fecha: string; anual: boolean; avisos: number[]; creada_en: string }
export interface AjustesPololeo {
  id: number; perfil_id: number | null; sugerencias: boolean; cada_semanas: number; dia_semana: number; hora: number
  hora_fechas: number; calendario_url: string | null; calendario_clave: string | null
  invitado_correo?: string | null
}
export const AJUSTES_INICIALES: AjustesPololeo = {
  id: 1, perfil_id: null, sugerencias: true, cada_semanas: 1, dia_semana: 3, hora: 12, hora_fechas: 10, calendario_url: null, calendario_clave: null,
}

/** Nombre del perfil que ve la pestaña. */
export const DUENO_POLOLEO = 'Gonzalo'
export const esDueno = (nombre: string) => nombre.trim().toLocaleLowerCase('es') === DUENO_POLOLEO.toLocaleLowerCase('es')

const DIA_MS = 86400000

/* ---------- Fechas "de pared" en Chile ---------- */

const pad = (n: number) => String(n).padStart(2, '0')
/** Día calendario en Chile, como "AAAA-MM-DD". */
export function diaLocal(instante: Date): string {
  const z = toZonedTime(instante, ZONA)
  return `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}`
}
/** Hora (0-23) y día de la semana (0 = domingo) en Chile. */
export function horaLocal(instante: Date) {
  const z = toZonedTime(instante, ZONA)
  return { hora: z.getHours(), diaSemana: z.getDay() }
}
/** Instante de un día "AAAA-MM-DD" y hora "HH:MM" en Chile. */
export const instanteDe = (dia: string, hora: string) => fromZonedTime(`${dia}T${hora}:00`, ZONA)
/** Día y hora en Chile de un instante, para los campos de fecha y hora. */
export function partesDe(iso: string) {
  const z = toZonedTime(new Date(iso), ZONA)
  return { dia: diaLocal(new Date(iso)), hora: `${pad(z.getHours())}:${pad(z.getMinutes())}` }
}
/** Días entre dos fechas "AAAA-MM-DD" (b − a). */
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DIA_MS)
const esBisiesto = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

export interface Ocurrencia { dia: string; dias: number; anos: number | null }
/**
 * Próxima vez (desde hoy, incluido) que toca una fecha clave. Las anuales se repiten cada año
 * (un 29 de febrero cae el 28 en años no bisiestos) y `anos` dice cuántos cumple.
 * Las fechas únicas ya pasadas devuelven null.
 */
export function proximaOcurrencia(f: Pick<FechaClave, 'fecha' | 'anual'>, hoy: string): Ocurrencia | null {
  if (!f.anual) {
    const dias = diasEntre(hoy, f.fecha)
    return dias < 0 ? null : { dia: f.fecha, dias, anos: null }
  }
  const [y0, m, d] = f.fecha.split('-').map(Number)
  const y = Number(hoy.slice(0, 4))
  const en = (año: number) => `${año}-${pad(m)}-${pad(m === 2 && d === 29 && !esBisiesto(año) ? 28 : d)}`
  let dia = en(y)
  if (diasEntre(hoy, dia) < 0) dia = en(y + 1)
  const anos = Number(dia.slice(0, 4)) - y0
  return { dia, dias: diasEntre(hoy, dia), anos: anos > 0 ? anos : null }
}

export interface AvisoFecha { clave: string; fecha: FechaClave; ocurrencia: Ocurrencia }
/** Avisos de fechas clave que corresponden ahora (desde la hora configurada del día que toca). */
export function avisosDeFechas(fechas: FechaClave[], ahora: Date, horaAviso: number): AvisoFecha[] {
  if (horaLocal(ahora).hora < horaAviso) return []
  const hoy = diaLocal(ahora)
  const r: AvisoFecha[] = []
  for (const f of fechas) {
    const o = proximaOcurrencia(f, hoy)
    if (o && f.avisos.includes(o.dias)) r.push({ clave: `pf|${f.id}|${o.dia}|${o.dias}`, fecha: f, ocurrencia: o })
  }
  return r
}

export function textoAvisoFecha({ fecha, ocurrencia: o }: AvisoFecha) {
  const cuando = o.dias === 0 ? 'Hoy' : o.dias === 1 ? 'Mañana' : `En ${o.dias} días`
  const anos = o.anos ? ` (${o.anos} ${o.anos === 1 ? 'año' : 'años'})` : ''
  const consejo = o.dias >= 7 ? 'Buen momento para reservar o comprar algo.' : o.dias > 0 ? '¿Ya tienes todo listo?' : '¡Que sea un gran día!'
  return { titulo: `💛 ${cuando}: ${fecha.nombre}${anos}`, cuerpo: consejo }
}

/* ---------- Sugerencias ---------- */

const instantePlan = (p: Plan) => Date.parse(p.realizado_en ?? p.inicio ?? p.creado_en)

/**
 * Elige un panorama para sugerir. Descarta los archivados, los que ya están en curso y los rechazados
 * hace menos de 3 semanas. Prefiere los que no se hacen hace más tiempo, cambia de categoría respecto
 * del último panorama y castiga los que se marcaron como "no repetir". Al azar, con esos pesos.
 */
export function elegirPanorama(panoramas: Panorama[], planes: Plan[], ahora: Date, azar: () => number = Math.random): Panorama | null {
  const activos = panoramas.filter(p => !p.archivado)
  const enCurso = new Set(planes.filter(p => EN_CURSO.includes(p.estado)).map(p => p.panorama_id))
  const rechazados = new Set(planes.filter(p => p.estado === 'descartado' && ahora.getTime() - Date.parse(p.creado_en) < 21 * DIA_MS).map(p => p.panorama_id))
  let candidatos = activos.filter(p => !enCurso.has(p.id) && !rechazados.has(p.id))
  if (candidatos.length === 0) candidatos = activos.filter(p => !enCurso.has(p.id))
  if (candidatos.length === 0) return null

  const hechos = planes.filter(p => p.estado === 'realizado' || p.estado === 'confirmado' || p.estado === 'planificado')
  const ultimo = [...hechos].sort((a, b) => instantePlan(b) - instantePlan(a))[0]
  const pesos = candidatos.map(c => {
    const suyos = planes.filter(p => p.panorama_id === c.id && p.estado === 'realizado').sort((a, b) => instantePlan(b) - instantePlan(a))
    const dias = suyos.length ? Math.max(0, (ahora.getTime() - instantePlan(suyos[0])) / DIA_MS) : 365
    let w = Math.min(dias, 365) + 30
    if (ultimo && ultimo.categoria === c.categoria) w *= 0.3
    if (suyos[0]?.repetir === false) w *= 0.15
    const notas = suyos.map(s => s.nota).filter((n): n is number => n !== null)
    if (notas.length && notas.reduce((a, b) => a + b, 0) / notas.length >= 4) w *= 1.3
    return w
  })
  const total = pesos.reduce((a, b) => a + b, 0)
  let x = azar() * total
  for (let i = 0; i < candidatos.length; i++) {
    x -= pesos[i]
    if (x < 0) return candidatos[i]
  }
  return candidatos[candidatos.length - 1]
}

/** Días mínimos desde que se anotó algo que ella quiere antes de sugerirlo (para que no sea obvio). */
export const DIAS_ANTES_DE_SUGERIR_GUSTO = 7

/**
 * Algo que ella quiere y que conviene sugerir: pendiente, anotado hace al menos una semana, sin un plan
 * en curso y no rechazado hace menos de 3 semanas. El más antiguo primero.
 */
export function elegirGusto(gustos: Gusto[], planes: Plan[], ahora: Date): Gusto | null {
  const enCurso = new Set(planes.filter(p => EN_CURSO.includes(p.estado)).map(p => p.gusto_id))
  const rechazados = new Set(planes.filter(p => p.estado === 'descartado' && ahora.getTime() - Date.parse(p.creado_en) < 21 * DIA_MS).map(p => p.gusto_id))
  return gustos
    .filter(g => g.tipo === 'quiere' && !g.listo_en && !enCurso.has(g.id) && !rechazados.has(g.id)
      && ahora.getTime() - Date.parse(g.creado_en) >= DIAS_ANTES_DE_SUGERIR_GUSTO * DIA_MS)
    .sort((a, b) => a.creado_en.localeCompare(b.creado_en))[0] ?? null
}

export type Sugerencia = { tipo: 'panorama'; panorama: Panorama } | { tipo: 'gusto'; gusto: Gusto }
/**
 * Qué sugerir: alterna entre algo que ella quiere (si hay) y un panorama del banco.
 * Si la sugerencia anterior fue de "lo que le gusta", esta vez va un panorama.
 */
export function elegirSugerencia(panoramas: Panorama[], gustos: Gusto[], planes: Plan[], ahora: Date, azar: () => number = Math.random): Sugerencia | null {
  const sugeridos = planes.filter(p => p.estado === 'sugerido' || p.estado === 'descartado' || p.automatica)
    .sort((a, b) => b.creado_en.localeCompare(a.creado_en))
  const gusto = elegirGusto(gustos, planes, ahora)
  const panorama = elegirPanorama(panoramas, planes, ahora, azar)
  if (gusto && (sugeridos[0]?.gusto_id == null || !panorama)) return { tipo: 'gusto', gusto }
  if (panorama) return { tipo: 'panorama', panorama }
  return null
}
/** Fila del plan sugerido. */
export function planDeSugerencia(s: Sugerencia) {
  return s.tipo === 'gusto'
    ? { gusto_id: s.gusto.id, panorama_id: null, titulo: s.gusto.texto, categoria: s.gusto.categoria }
    : { gusto_id: null, panorama_id: s.panorama.id, titulo: s.panorama.titulo, categoria: s.panorama.categoria }
}
export function textoSugerencia(s: Sugerencia, ahora: Date) {
  if (s.tipo === 'gusto') {
    const dias = Math.floor((ahora.getTime() - Date.parse(s.gusto.creado_en)) / DIA_MS)
    const hace = dias >= 14 ? `hace ${Math.floor(dias / 7)} semanas` : `hace ${dias} días`
    return { titulo: '💛 ¿Te acuerdas de esto?', cuerpo: `${hace} anotaste que quería: ${s.gusto.texto}. Ábrelo en Pololeo para planificarlo.` }
  }
  const p = s.panorama
  return { titulo: `💛 ¿Qué tal esta idea? ${EMOJI_CATEGORIA[p.categoria]}`, cuerpo: `${p.titulo} (${NOMBRE_CATEGORIA[p.categoria]}). Ábrela en Pololeo para planificarla.` }
}

/** ¿Toca la sugerencia automática? El día y la hora configurados, si la última automática fue hace al menos `cada_semanas`. */
export function tocaSugerencia(a: AjustesPololeo, planes: Plan[], ahora: Date): boolean {
  if (!a.sugerencias) return false
  const { hora, diaSemana } = horaLocal(ahora)
  if (diaSemana !== a.dia_semana || hora < a.hora) return false
  const ultima = Math.max(0, ...planes.filter(p => p.automatica).map(p => Date.parse(p.creado_en)))
  // Un día de holgura para que la hora exacta de ejecución no corra la semana.
  return ahora.getTime() - ultima >= (a.cada_semanas * 7 - 1) * DIA_MS
}

/* ---------- Registro ---------- */

export interface Resumen {
  diasDesdeUltimo: number | null
  esteMes: number
  notaPromedio: number | null
  total: number
}
export function resumen(planes: Plan[], ahora: Date): Resumen {
  const hechos = planes.filter(p => p.estado === 'realizado')
  const mes = diaLocal(ahora).slice(0, 7)
  const delMes = hechos.filter(p => diaLocal(new Date(instantePlan(p))).slice(0, 7) === mes)
  const ultimo = Math.max(...hechos.map(instantePlan))
  const notas = hechos.map(p => p.nota).filter((n): n is number => n !== null)
  return {
    diasDesdeUltimo: hechos.length ? diasEntre(diaLocal(new Date(ultimo)), diaLocal(ahora)) : null,
    esteMes: delMes.length,
    notaPromedio: notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : null,
    total: hechos.length,
  }
}

/* ---------- Google Calendar ---------- */

export const DURACION_POR_DEFECTO = 120
export const finDe = (p: Pick<Plan, 'inicio' | 'duracion_min'>) =>
  new Date(Date.parse(p.inicio!) + (p.duracion_min ?? DURACION_POR_DEFECTO) * 60000)

const fmtGoogle = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
/**
 * Enlace que abre Google Calendar con el evento listo para guardar (sin script). Con `invitados`
 * (parámetro `add`), al guardarlo Google les envía la invitación.
 */
export function enlaceGoogleCalendar(p: Pick<Plan, 'titulo' | 'inicio' | 'duracion_min' | 'lugar' | 'notas'>, invitados: string[] = []): string {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: p.titulo, ctz: ZONA })
  if (invitados.length) q.set('add', invitados.join(','))
  if (p.inicio) q.set('dates', `${fmtGoogle(new Date(p.inicio))}/${fmtGoogle(finDe(p))}`)
  if (p.lugar) q.set('location', p.lugar)
  if (p.notas) q.set('details', p.notas)
  return 'https://calendar.google.com/calendar/render?' + q.toString()
}
