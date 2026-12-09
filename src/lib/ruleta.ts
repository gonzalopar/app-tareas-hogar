/** Lógica pura de la ruleta de películas (sin React ni Supabase, para poder probarla). */

export interface Pelicula {
  id: number; titulo: string; propuesta_por: number; creada_en: string
  /** Cuándo la eligió la ruleta por última vez. */
  elegida_en: string | null
  /** Cuándo la marcaron como vista (null = sigue en la ruleta). */
  vista_en: string | null
}

/** Películas que entran a la ruleta, intercaladas por quien las propuso para que los colores alternen.
 *  El orden depende solo de los datos: ambos teléfonos dibujan la misma ruleta. */
export function enRuleta(peliculas: Pelicula[]): Pelicula[] {
  const pend = peliculas.filter(p => !p.vista_en).sort((a, b) => a.id - b.id)
  const grupos = new Map<number, Pelicula[]>()
  for (const p of pend) grupos.set(p.propuesta_por, [...(grupos.get(p.propuesta_por) ?? []), p])
  const colas = [...grupos.entries()].sort((a, b) => a[0] - b[0]).map(([, ps]) => ps)
  const res: Pelicula[] = []
  for (let i = 0; res.length < pend.length; i++) for (const c of colas) if (c[i]) res.push(c[i])
  return res
}

/** La que eligió la ruleta y aún no ven (si hay más de una, la más reciente). */
export function elegidaActual(peliculas: Pelicula[]): Pelicula | null {
  let mejor: Pelicula | null = null
  for (const p of peliculas) {
    if (p.vista_en || !p.elegida_en) continue
    if (!mejor || Date.parse(p.elegida_en) > Date.parse(mejor.elegida_en!)) mejor = p
  }
  return mejor
}

/** Índice al azar en [0, n) sin sesgo, con el generador criptográfico del navegador. */
export function azar(n: number): number {
  const max = Math.floor(0x1_0000_0000 / n) * n
  const v = new Uint32Array(1)
  do crypto.getRandomValues(v); while (v[0] >= max)
  return v[0] % n
}

/** Grados (en sentido horario) que debe tener la ruleta para que el centro de la porción
 *  `indice` quede bajo el puntero de arriba. `desvio` en [-0.5, 0.5] mueve el punto dentro
 *  de la porción para que no caiga siempre justo al medio. */
export function anguloPara(indice: number, n: number, desvio = 0): number {
  if (n <= 0 || indice < 0) return 0
  const porcion = 360 / n
  return ((360 - (indice + 0.5 + desvio * 0.7) * porcion) % 360 + 360) % 360
}

/** Qué porción queda bajo el puntero con la ruleta girada `grados`. */
export function porcionEn(grados: number, n: number): number {
  const g = ((360 - grados) % 360 + 360) % 360
  return Math.floor(g / (360 / n)) % n
}
