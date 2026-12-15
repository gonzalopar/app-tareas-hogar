// Tienda de cosméticos (migración 018). Aquí va el catálogo con nombre y descripción de cada artículo;
// el precio y si está a la venta vienen de la tabla `articulos`. El arte se asocia en src/Tienda.tsx.
// Un artículo nuevo necesita: su entrada aquí, su arte y una fila en `articulos` (por migración).

export type Ranura = 'formato' | 'personaje' | 'luchador'

export interface InfoArticulo { id: string; ranura: Ranura; nombre: string; detalle: string }

/** Fila de `articulos`. precio 0 = incluido gratis. */
export interface Articulo { id: string; ranura: Ranura; precio: number; activo: boolean; orden: number }
/** Fila de `inventario`: lo que compró cada perfil y cuánto pagó. */
export interface Compra { perfil_id: number; articulo: string; puntos: number; comprado_en: string }
/** Fila de `equipados`. */
export interface Equipado { perfil_id: number; ranura: Ranura; articulo: string }

export const RANURAS: { id: Ranura; nombre: string; detalle: string }[] = [
  { id: 'formato', nombre: 'Diseños de invitación', detalle: 'Se eligen al invitar desde el chat.' },
  { id: 'personaje', nombre: 'Personajes de invitación', detalle: 'Se asoman sobre la invitación. Se eligen al invitar.' },
  { id: 'luchador', nombre: 'Luchadores del duelo', detalle: 'Tu personaje en la arena de Puntajes.' },
]

export const CATALOGO: InfoArticulo[] = [
  { id: 'romantica', ranura: 'formato', nombre: 'Romántica', detalle: 'Cita, cena, panorama de a dos' },
  { id: 'elegante', ranura: 'formato', nombre: 'Elegante', detalle: 'Aniversario, ocasión especial' },
  { id: 'gala', ranura: 'formato', nombre: 'Gala', detalle: 'Fiesta elegante, cumpleaños' },
  { id: 'fiesta', ranura: 'formato', nombre: 'Fiesta', detalle: 'Carrete, concierto' },
  { id: 'ruta', ranura: 'formato', nombre: 'Ruta', detalle: 'Trekking, cerro, bicicleta' },
  { id: 'cordillera', ranura: 'formato', nombre: 'Cordillera', detalle: 'Camping, viaje, escapada' },
  { id: 'galan', ranura: 'personaje', nombre: 'Galán', detalle: 'Con rosa y corbata' },
  { id: 'excursionista', ranura: 'personaje', nombre: 'Excursionista', detalle: 'Mochila y bastones' },
  { id: 'guerrero', ranura: 'luchador', nombre: 'Guerrero', detalle: 'Espada y escudo' },
  { id: 'druida', ranura: 'luchador', nombre: 'Druida', detalle: 'Báculo y capucha' },
]
export const infoArticulo = (id: string) => CATALOGO.find(a => a.id === id)

/** Luchador de cada perfil si no ha equipado otro (como era antes de la tienda). */
export const LUCHADOR_INICIAL: Record<number, string> = { 1: 'guerrero', 2: 'druida' }

/** Personaje que se asoma según el diseño cuando la invitación no eligió uno (invitaciones anteriores a la tienda). */
export const PERSONAJE_POR_FORMATO: Record<string, string> = { romantica: 'galan', elegante: 'galan', ruta: 'excursionista', cordillera: 'excursionista' }

/**
 * Personaje de una invitación: undefined = el que corresponde al diseño, null = ninguno, texto = el elegido.
 */
export function personajeDeInvitacion(formato: string, personaje: string | null | undefined): string | null {
  if (personaje === undefined) return PERSONAJE_POR_FORMATO[formato] ?? null
  return personaje
}

/** Precio vigente, o undefined si el artículo no está en la base (aún sin migración) o no está a la venta. */
export function precioDe(articulos: Articulo[], id: string): number | undefined {
  const a = articulos.find(x => x.id === id)
  return a && a.activo ? a.precio : undefined
}

/** true si el perfil puede usar el artículo: viene incluido (precio 0) o lo compró. */
export function tiene(perfilId: number, id: string, articulos: Articulo[], compras: Compra[]): boolean {
  if (compras.some(c => c.perfil_id === perfilId && c.articulo === id)) return true
  return articulos.find(a => a.id === id)?.precio === 0
}

/** Artículos de la ranura que se muestran en la tienda: con catálogo y fila en la base, en su orden. */
export function vitrina(ranura: Ranura, articulos: Articulo[], perfilId: number, compras: Compra[]): (InfoArticulo & { precio: number; activo: boolean })[] {
  return articulos
    .filter(a => a.ranura === ranura && (a.activo || tiene(perfilId, a.id, articulos, compras)))
    .sort((a, b) => a.orden - b.orden)
    .flatMap(a => {
      const info = infoArticulo(a.id)
      return info ? [{ ...info, precio: a.precio, activo: a.activo }] : []
    })
}

/** Luchador del perfil: el equipado si todavía lo tiene; si no, el inicial. */
export function luchadorDe(perfilId: number, equipados: Equipado[], articulos: Articulo[], compras: Compra[]): string {
  const e = equipados.find(x => x.perfil_id === perfilId && x.ranura === 'luchador')
  if (e && infoArticulo(e.articulo) && tiene(perfilId, e.articulo, articulos, compras)) return e.articulo
  return LUCHADOR_INICIAL[perfilId] ?? 'guerrero'
}

/** Puntos gastados en la tienda por el perfil. */
export const gastoTienda = (compras: Compra[], perfilId: number) =>
  compras.filter(c => c.perfil_id === perfilId).reduce((s, c) => s + c.puntos, 0)
