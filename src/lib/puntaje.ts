import { periodoDe, periodosQueVencen, type Periodicidad } from './periodos.ts'
import { semanaDe, type Semana } from './semana.ts'

export interface Tarea {
  id: number; nombre: string; periodicidad: Periodicidad; puntos: number; activa: boolean; descripcion?: string | null
  /** Sin dueño: cualquiera de los dos la marca cada vez que la hace (migración 006). */
  compartida?: boolean
}

/** Se marca cada vez que se hace (no una vez por período): las "cuando sea necesario" y las compartidas. */
export const porVez = (t: Tarea) => t.periodicidad === 'a_pedido' || Boolean(t.compartida)
export interface Seleccion { id: number; perfil_id: number; tarea_id: number; desde: string; hasta: string | null }
export interface Completada { id: number; tarea_id: number; perfil_id: number; puntos: number; periodo: string; completada_en: string }

export interface Solicitud {
  id: number; tarea_id: number; periodo: string
  solicitante_id: number; destinatario_id: number
  estado: 'pendiente' | 'aprobada' | 'rechazada'
  creada_en: string; resuelta_en: string | null
}

/** Premio canjeable. ofrece_id: quién lo entrega (null = la casa: lo entrega el otro perfil). Migración 019. */
export interface Recompensa { id: number; nombre: string; puntos: number; activa: boolean; ofrece_id?: number | null; descripcion?: string | null; emoji?: string | null }
export type EstadoCanje = 'pendiente' | 'entregado' | 'cancelado' | 'rechazado'
/** Sin estado (antes de la migración 019) cuenta como entregado. */
export interface Canje { id: number; recompensa_id: number; perfil_id: number; puntos: number; creado_en: string; estado?: EstadoCanje; motivo?: string | null; resuelto_en?: string | null }

/** Un canje descuenta puntos mientras está pendiente o entregado; cancelado o rechazado los devuelve. */
export const canjeDescuenta = (c: Canje) => c.estado === undefined || c.estado === 'pendiente' || c.estado === 'entregado'

/** Ajuste manual: "resta" se aplica al instante; "suma" requiere aprobación del otro perfil. */
export interface Ajuste {
  id: number; perfil_id: number; tipo: 'resta' | 'suma'; puntos: number; motivo: string | null
  estado: 'aplicada' | 'pendiente' | 'aprobada' | 'rechazada' | 'cancelada'
  resuelto_por: number | null; creado_en: string; resuelto_en: string | null
}

export interface Movimiento {
  perfil_id: number
  tarea_id: number // 0 en los ajustes manuales
  puntos: number // positivo = completada o suma aprobada; 0 = no cumplida; negativo = solo una resta manual
  instante: Date // momento que define la semana a la que se carga
  tipo: 'completada' | 'no_cumplida' | 'ajuste'
  periodo: string
  motivo?: string | null
}

/** Movimientos de los ajustes manuales: la resta cuenta al crearse; la suma, al aprobarse. */
export function movimientosAjustes(ajustes: Ajuste[], ahora: Date): Movimiento[] {
  const out: Movimiento[] = []
  for (const a of ajustes) {
    const cuenta = a.tipo === 'resta' ? a.estado === 'aplicada' : a.estado === 'aprobada'
    const cuando = a.tipo === 'resta' ? a.creado_en : a.resuelto_en
    if (!cuenta || !cuando) continue
    const instante = new Date(cuando)
    if (instante.getTime() > ahora.getTime()) continue
    out.push({ perfil_id: a.perfil_id, tarea_id: 0, puntos: a.tipo === 'resta' ? -a.puntos : a.puntos, instante, tipo: 'ajuste', periodo: `a:${a.id}`, motivo: a.motivo })
  }
  return out
}

/**
 * Todos los movimientos de puntaje hasta `ahora`.
 * Una tarea seleccionada (no diaria) que llega al fin de su período sin completarse queda registrada como
 * "no cumplida" con 0 puntos: no cumplir no resta, solo no suma.
 * Un período se evalúa si la selección estaba vigente al terminar ese período.
 */
export function movimientos(tareas: Tarea[], selecciones: Seleccion[], completadas: Completada[], ahora: Date, ajustes: Ajuste[] = []): Movimiento[] {
  const porId = new Map(tareas.map(t => [t.id, t]))
  // Una ocurrencia (tarea + período) cuenta como cumplida la complete quien la complete,
  // p.ej. tras una transferencia aprobada.
  const hechas = new Set(completadas.map(c => `${c.tarea_id}|${c.periodo}`))
  const out: Movimiento[] = completadas.map(c => ({
    perfil_id: c.perfil_id, tarea_id: c.tarea_id, puntos: c.puntos,
    instante: new Date(c.completada_en), tipo: 'completada', periodo: c.periodo,
  }))
  for (const s of selecciones) {
    const t = porId.get(s.tarea_id)
    // Las diarias no se listan como no cumplidas: un día sin hacer simplemente no suma.
    // Las compartidas no tienen dueño, así que tampoco.
    if (!t || t.periodicidad === 'diario' || t.compartida) continue
    const desde = new Date(s.desde)
    const hasta = s.hasta ? new Date(Math.min(new Date(s.hasta).getTime(), ahora.getTime())) : ahora
    for (const per of periodosQueVencen(t.periodicidad, desde, hasta)) {
      if (hechas.has(`${t.id}|${per.clave}`)) continue
      out.push({
        perfil_id: s.perfil_id, tarea_id: t.id, puntos: 0, // no cumplir no resta
        instante: new Date(per.fin.getTime() - 1), tipo: 'no_cumplida', periodo: per.clave,
      })
    }
  }
  return out.concat(movimientosAjustes(ajustes, ahora))
}

export function totalesSemana(movs: Movimiento[], semana: Semana): Map<number, number> {
  const tot = new Map<number, number>()
  for (const m of movs) {
    const t = m.instante.getTime()
    if (t >= semana.inicio.getTime() && t < semana.fin.getTime()) {
      tot.set(m.perfil_id, (tot.get(m.perfil_id) ?? 0) + m.puntos)
    }
  }
  return tot
}

/** Semanas cerradas (más reciente primero) desde la primera actividad. */
export function semanasCerradas(movs: Movimiento[], ahora: Date): Semana[] {
  if (movs.length === 0) return []
  const primera = new Date(Math.min(...movs.map(m => m.instante.getTime())))
  const out: Semana[] = []
  let s = semanaDe(primera)
  while (s.fin.getTime() <= ahora.getTime()) {
    out.unshift(s)
    s = semanaDe(s.fin)
  }
  return out
}

/** Completación de la tarea en el período actual (de cualquier perfil), si existe. */
export function completadaEnPeriodoActual(t: Tarea, completadas: Completada[], ahora: Date): Completada | undefined {
  if (porVez(t)) return undefined // se puede completar las veces que haga falta
  const clave = periodoDe(t.periodicidad, ahora).clave
  return completadas.find(c => c.tarea_id === t.id && c.periodo === clave)
}

/** Puntos totales históricos: todo lo ganado (menos las restas manuales) hasta ahora, aunque ya se haya gastado. */
export function ganadoTotal(movs: Movimiento[], perfilId: number): number {
  return movs.filter(m => m.perfil_id === perfilId).reduce((s, m) => s + m.puntos, 0)
}

/**
 * Saldo canjeable: todos los puntos ganados (menos las restas manuales) hasta ahora, menos lo ya canjeado
 * y lo comprado en la tienda. Es lo mismo que calcula saldo_canjeable() en la base (migración 018).
 */
export function saldo(movs: Movimiento[], canjes: Canje[], perfilId: number, compras: { perfil_id: number; puntos: number }[] = []): number {
  const ganado = ganadoTotal(movs, perfilId)
  const gastado = [...canjes.filter(canjeDescuenta), ...compras].filter(c => c.perfil_id === perfilId).reduce((s, c) => s + c.puntos, 0)
  return ganado - gastado
}

/** Totales por perfil de los movimientos entre dos instantes [inicio, fin). */
export function totalesEntre(movs: Movimiento[], inicio: Date, fin: Date): Map<number, number> {
  return totalesSemana(movs, { inicio, fin })
}
