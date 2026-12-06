import { fromZonedTime, toZonedTime } from 'date-fns-tz'
import { ZONA, semanaDe } from './semana.ts'

export type Periodicidad = 'diario' | 'semanal' | 'mensual'
export const PERIODICIDADES: Periodicidad[] = ['diario', 'semanal', 'mensual']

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
  return null
}

/** Período de la periodicidad que contiene el instante. */
export function periodoDe(p: Periodicidad, instante: Date): Periodo {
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
