import { fromZonedTime, toZonedTime } from 'date-fns-tz'

/** Zona horaria oficial de Chile continental (IANA). Incluye los cambios de horario. */
export const ZONA = 'America/Santiago'
/** Día de cierre: 0 = domingo. */
export const DIA_CIERRE = 0
/** Hora local de cierre. */
export const HORA_CIERRE = 22

export interface Semana {
  /** Instante de inicio (incluido): domingo 22:00 hora de Chile. */
  inicio: Date
  /** Instante de término (excluido): domingo siguiente 22:00 hora de Chile. */
  fin: Date
}

/** Construye la fecha "de pared" (hora de Chile) para año/mes/día a la hora de cierre y la convierte a instante UTC. */
function cierreLocal(y: number, m: number, d: number): Date {
  const pared = new Date(Date.UTC(y, m, d, HORA_CIERRE, 0, 0))
  // fromZonedTime interpreta los componentes como hora de pared en ZONA.
  const iso = pared.toISOString().slice(0, 19) // "YYYY-MM-DDTHH:mm:ss"
  return fromZonedTime(iso, ZONA)
}

/** Semana que contiene el instante dado. */
export function semanaDe(instante: Date): Semana {
  const z = toZonedTime(instante, ZONA) // componentes locales de Chile
  const dow = z.getDay()
  let atras = (dow - DIA_CIERRE + 7) % 7
  if (atras === 0 && z.getHours() < HORA_CIERRE) atras = 7
  const y = z.getFullYear()
  const m = z.getMonth()
  const d = z.getDate() - atras
  return { inicio: cierreLocal(y, m, d), fin: cierreLocal(y, m, d + 7) }
}

/** Semana anterior a la dada. */
export function semanaAnterior(s: Semana): Semana {
  return semanaDe(new Date(s.inicio.getTime() - 1))
}
