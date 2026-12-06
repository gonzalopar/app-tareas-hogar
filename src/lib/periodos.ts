import { fromZonedTime, toZonedTime } from 'date-fns-tz'
import { ZONA, semanaAnterior, semanaDe } from './semana.ts'

export type Periodicidad = 'diario' | 'semanal' | 'quincenal' | 'mensual' | 'a_pedido'
export const PERIODICIDADES: Periodicidad[] = ['diario', 'semanal', 'quincenal', 'mensual', 'a_pedido']

/** Inicio de la primera quincena: domingo 4-ene-2026 22:00 (hora de Chile). Las quincenas son pares de semanas de puntaje. */
const ANCLA_QUINCENA = semanaDe(new Date('2026-01-07T12:00:00Z')).inicio
const SEMANA_MS = 7 * 86400000
/** Las tareas "a pedido" no tienen período: cada vez que se completan cuentan aparte y nunca vencen. */
const SIN_FIN = new Date('9999-12-31T00:00:00Z')

export interface Periodo {
  /** Clave estable, p.ej. "d:2026-12-06", "s:2026-12-07T01:00:00.000Z", "m:2026-12". */
  clave: string
  inicio: Date
  fin: Date
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Instante UTC de una fecha/hora "de pared" en Chile. Desborda días/meses como Date.UTC. */
function pared(y: number, m: number, d: number, h = 0): Date {
  const iso = new Date(Date.UTC(y, m, d, h)).toISOString().slice(0, 19)
  return fromZonedTime(iso, ZONA)
}

/** Normaliza texto del Excel o de la app a una periodicidad válida, o null. */
export function normalizarPeriodicidad(v: unknown): Periodicidad | null {
  const t = String(v ?? '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (t === 'diario' || t === 'diaria') return 'diario'
  if (t === 'semanal') return 'semanal'
  if (t === 'mensual') return 'mensual'
  if (t === 'quincenal') return 'quincenal'
  if (['cuando sea necesario', 'a pedido', 'segun necesidad', 'cuando se necesite', 'a_pedido'].includes(t.replace(/\s+/g, ' '))) return 'a_pedido'
  return null
}

/** Período de la periodicidad que contiene el instante. */
export function periodoDe(p: Periodicidad, instante: Date): Periodo {
  if (p === 'a_pedido') return { clave: 'p', inicio: new Date(0), fin: SIN_FIN }
  if (p === 'quincenal') {
    let s = semanaDe(instante)
    const n = Math.round((s.inicio.getTime() - ANCLA_QUINCENA.getTime()) / SEMANA_MS)
    if (((n % 2) + 2) % 2 === 1) s = semanaAnterior(s)
    return { clave: 'q:' + s.inicio.toISOString(), inicio: s.inicio, fin: semanaDe(s.fin).fin }
  }
  if (p === 'semanal') {
    const s = semanaDe(instante)
    return { clave: 's:' + s.inicio.toISOString(), inicio: s.inicio, fin: s.fin }
  }
  const z = toZonedTime(instante, ZONA)
  const y = z.getFullYear(), m = z.getMonth(), d = z.getDate()
  if (p === 'diario') {
    return { clave: `d:${y}-${pad(m + 1)}-${pad(d)}`, inicio: pared(y, m, d), fin: pared(y, m, d + 1) }
  }
  return { clave: `m:${y}-${pad(m + 1)}`, inicio: pared(y, m, 1), fin: pared(y, m + 1, 1) }
}

/** Períodos que terminan en (desde, hasta], en orden. */
export function periodosQueVencen(p: Periodicidad, desde: Date, hasta: Date): Periodo[] {
  const out: Periodo[] = []
  if (p === 'a_pedido') return out
  let per = periodoDe(p, desde)
  while (per.fin.getTime() <= hasta.getTime()) {
    if (per.fin.getTime() > desde.getTime()) out.push(per)
    per = periodoDe(p, per.fin)
  }
  return out
}

/** Mes calendario (hora de Chile) desplazado `desplazamiento` meses desde el que contiene `instante`. */
export function mesDe(instante: Date, desplazamiento = 0): Periodo {
  const z = toZonedTime(instante, ZONA)
  const y = z.getFullYear(), m = z.getMonth() + desplazamiento
  const ini = pared(y, m, 1)
  const zi = toZonedTime(ini, ZONA)
  return { clave: `m:${zi.getFullYear()}-${pad(zi.getMonth() + 1)}`, inicio: ini, fin: pared(y, m + 1, 1) }
}

/** Clave única para cada vez que se completa una tarea "a pedido". */
export const claveAPedido = () => `p:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
