// Tienda de skins (migración 018). Cada skin es una fila de `articulos`: se crean desde la app sin tocar código.
// Los incluidos con la app (imagen null) tienen su arte en el código (src/tiendaArte.ts).
import type { Canje, Recompensa } from './puntaje.ts'

export type Ranura = 'formato' | 'personaje' | 'luchador'

/** Tipografías disponibles para los diseños de invitación hechos con la plantilla. */
export type Tipografia = 'manuscrita' | 'clasica' | 'deco' | 'neon' | 'aventura' | 'moderna'
export const TIPOGRAFIAS: { id: Tipografia; nombre: string }[] = [
  { id: 'manuscrita', nombre: 'Manuscrita' },
  { id: 'clasica', nombre: 'Clásica' },
  { id: 'deco', nombre: 'Art déco' },
  { id: 'neon', nombre: 'Neón' },
  { id: 'aventura', nombre: 'Aventura' },
  { id: 'moderna', nombre: 'Moderna' },
]

/**
 * Parámetros de un diseño de invitación hecho con la plantilla (columna `estilo`).
 * Los colores son hexadecimales (#rrggbb). Con `fondo2` el fondo es un degradado vertical.
 * Con `imagenFondo` la imagen del artículo cubre el fondo y `velo` (0 a 0.8) la oscurece para que se lea el texto.
 */
export interface EstiloFormato {
  fondo: string; fondo2?: string | null
  texto: string; acento: string
  tipografia: Tipografia
  /** Línea pequeña sobre el título. */
  encabezado: string
  /** Texto del botón de aceptar. */
  aceptar: string
  /** Sello del sobre en el chat. */
  emoji: string
  /** Personaje que se asoma por defecto (id de artículo), o null. */
  personaje?: string | null
  imagenFondo?: boolean
  velo?: number
}

export const ESTILO_INICIAL: EstiloFormato = {
  fondo: '#1b2a4a', fondo2: '#4a2a5e', texto: '#f4efe6', acento: '#ffc53d', tipografia: 'deco',
  encabezado: 'Te invito a', aceptar: '¡Acepto!', emoji: '✨', personaje: null, imagenFondo: false, velo: 0.35,
}

/** Fila de `articulos`. precio 0 = incluido gratis. */
export interface Articulo {
  id: string; ranura: Ranura; nombre: string; detalle?: string | null
  precio: number; activo: boolean; orden: number
  /** Ruta en el depósito "tienda"; null = arte incluido en la app. */
  imagen?: string | null
  estilo?: EstiloFormato | null
  creado_por?: number | null
  /** Rareza fija (migración 023); null o sin definir = según el precio. */
  rareza?: Rareza | null
}
/** Fila de `inventario`: lo que compró cada perfil y cuánto pagó. */
export interface Compra { perfil_id: number; articulo: string; puntos: number; comprado_en: string }
/** Fila de `equipados`. */
export interface Equipado { perfil_id: number; ranura: Ranura; articulo: string }

export const RANURAS: { id: Ranura; nombre: string; corto: string; detalle: string }[] = [
  { id: 'formato', nombre: 'Diseños de invitación', corto: 'Diseño', detalle: 'Se eligen al invitar desde el chat.' },
  { id: 'personaje', nombre: 'Personajes de invitación', corto: 'Personaje', detalle: 'Se asoman sobre la invitación. Se eligen al invitar.' },
  { id: 'luchador', nombre: 'Luchadores del duelo', corto: 'Luchador', detalle: 'Tu personaje en la arena de Puntajes.' },
]

/** Formatos con diseño propio en el código (los demás usan la plantilla). */
export const FORMATOS_INCLUIDOS = ['romantica', 'elegante', 'gala', 'fiesta', 'ruta', 'cordillera']

/** Luchador de cada perfil si no ha equipado otro (como era antes de la tienda). */
export const LUCHADOR_INICIAL: Record<number, string> = { 1: 'guerrero', 2: 'druida' }

/** Personaje que se asoma según el diseño incluido cuando la invitación no eligió uno. */
export const PERSONAJE_POR_FORMATO: Record<string, string> = { romantica: 'galan', elegante: 'galan', ruta: 'excursionista', cordillera: 'excursionista', fiesta: 'disco' }

/**
 * Personaje de una invitación: undefined = el que corresponde al diseño, null = ninguno, texto = el elegido.
 * `porDefecto` es el personaje del diseño de plantilla, si lo tiene.
 */
export function personajeDeInvitacion(formato: string, personaje: string | null | undefined, porDefecto?: string | null): string | null {
  if (personaje === undefined) return porDefecto ?? PERSONAJE_POR_FORMATO[formato] ?? null
  return personaje
}

/** true si el perfil puede usar el artículo: viene incluido (precio 0) o lo compró. */
export function tiene(perfilId: number, id: string, articulos: Articulo[], compras: Compra[]): boolean {
  if (compras.some(c => c.perfil_id === perfilId && c.articulo === id)) return true
  return articulos.find(a => a.id === id)?.precio === 0
}

/** Artículos de la ranura que se muestran en la tienda: a la venta, o retirados pero ya comprados. En su orden. */
export function vitrina(ranura: Ranura, articulos: Articulo[], perfilId: number, compras: Compra[]): Articulo[] {
  return articulos
    .filter(a => a.ranura === ranura && (a.activo || tiene(perfilId, a.id, articulos, compras)))
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'))
}

/** Luchador del perfil: el equipado si todavía lo tiene; si no, el inicial. */
export function luchadorDe(perfilId: number, equipados: Equipado[], articulos: Articulo[], compras: Compra[]): string {
  const e = equipados.find(x => x.perfil_id === perfilId && x.ranura === 'luchador')
  if (e && tiene(perfilId, e.articulo, articulos, compras)) return e.articulo
  return LUCHADOR_INICIAL[perfilId] ?? 'guerrero'
}

/** Puntos gastados en la tienda por el perfil. */
export const gastoTienda = (compras: Compra[], perfilId: number) =>
  compras.filter(c => c.perfil_id === perfilId).reduce((s, c) => s + c.puntos, 0)

const HEX = /^#[0-9a-f]{6}$/i
/** Deja un estilo listo para guardar: colores válidos, velo entre 0 y 0.8 y textos recortados. */
export function normalizarEstilo(e: Partial<EstiloFormato>): EstiloFormato {
  const color = (v: unknown, d: string) => typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d
  const texto = (v: unknown, d: string, max: number) => typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d
  const i = ESTILO_INICIAL
  return {
    fondo: color(e.fondo, i.fondo),
    fondo2: e.fondo2 ? color(e.fondo2, i.fondo) : null,
    texto: color(e.texto, i.texto),
    acento: color(e.acento, i.acento),
    tipografia: TIPOGRAFIAS.some(t => t.id === e.tipografia) ? e.tipografia! : i.tipografia,
    encabezado: texto(e.encabezado, i.encabezado, 40),
    aceptar: texto(e.aceptar, i.aceptar, 24),
    emoji: texto(e.emoji, i.emoji, 4),
    personaje: e.personaje || null,
    imagenFondo: Boolean(e.imagenFondo),
    velo: Math.min(0.8, Math.max(0, Number(e.velo ?? i.velo) || 0)),
  }
}

/** Identificador para un artículo nuevo a partir del nombre: "Noche estrellada" → "noche-estrellada-x7k2". */
export function idNuevo(nombre: string, sufijo = Math.random().toString(36).slice(2, 6)): string {
  const base = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)
  return `${base || 'skin'}-${sufijo}`
}

/** Quién entrega un canje: quien ofrece el premio o, si es de la casa, el otro perfil. */
export function entregaDe(c: Canje, recompensas: Recompensa[], perfilIds: number[]): number | undefined {
  const r = recompensas.find(x => x.id === c.recompensa_id)
  return r?.ofrece_id ?? perfilIds.find(id => id !== c.perfil_id)
}

/** Canjes pendientes que el perfil debe entregar y los que espera recibir. */
export function canjesPendientes(canjes: Canje[], recompensas: Recompensa[], perfilIds: number[], perfilId: number) {
  const pend = canjes.filter(c => c.estado === 'pendiente')
  return {
    porEntregar: pend.filter(c => entregaDe(c, recompensas, perfilIds) === perfilId),
    porRecibir: pend.filter(c => c.perfil_id === perfilId),
  }
}

/**
 * Rareza que muestra la tienda (marco y etiqueta): Común (blanco), Infrecuente (verde), Raro (azul),
 * Épico (morado) y Legendario (naranjo). Un artículo puede tener una fija; si no, va según el precio.
 */
export type Rareza = 'comun' | 'infrecuente' | 'raro' | 'epico' | 'legendario'
export const RAREZAS: Rareza[] = ['comun', 'infrecuente', 'raro', 'epico', 'legendario']
/** Etiqueta corta del marco (cabe en las casillas de tres por fila). */
export const NOMBRE_RAREZA: Record<Rareza, string> = { comun: 'Común', infrecuente: 'Infrec.', raro: 'Raro', epico: 'Épico', legendario: 'Legend.' }
export const NOMBRE_RAREZA_LARGO: Record<Rareza, string> = { comun: 'Común', infrecuente: 'Infrecuente', raro: 'Raro', epico: 'Épico', legendario: 'Legendario' }
export function rarezaDe(precio: number, fija?: string | null): Rareza {
  if (fija && (RAREZAS as string[]).includes(fija)) return fija as Rareza
  if (precio <= 15) return 'comun'
  if (precio <= 30) return 'infrecuente'
  if (precio <= 80) return 'raro'
  if (precio <= 150) return 'epico'
  return 'legendario'
}
