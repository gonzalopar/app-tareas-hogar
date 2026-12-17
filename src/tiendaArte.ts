// Arte de la tienda y lo que el perfil activo tiene (contexto para los selectores de invitar).
// Los artículos incluidos con la app tienen su arte aquí; los agregados desde la app, en el depósito "tienda".
import { createContext, useContext, type CSSProperties } from 'react'
import galan from './assets/galan.webp'
import excursionista from './assets/excursionista.webp'
import disco from './assets/disco.webp'
import gloton from './assets/gloton.webp'
import aventurero from './assets/aventurero.webp'
import harley from './assets/harley.webp'
import lara from './assets/lara.webp'
import { supabase } from './lib/supabase.ts'
import { normalizarEstilo, tiene, vitrina, type Articulo, type Compra, type EstiloFormato, type Ranura } from './lib/tienda.ts'
import type { PlantillaInvitacion } from './lib/invitacion.ts'

const INCLUIDO: Record<string, string> = {
  galan, excursionista, disco, gloton, aventurero, harley, lara,
  guerrero: 'avatares/guerrero.png', druida: 'avatares/druida.png',
}

/** URL pública de una ruta del depósito "tienda". */
export const urlTienda = (ruta: string) => supabase.storage.from('tienda').getPublicUrl(ruta).data.publicUrl

/** Imagen del artículo: la subida a la tienda o la incluida con la app. */
export function imagenDe(id: string, articulos: Articulo[]): string | undefined {
  const a = articulos.find(x => x.id === id)
  if (a?.imagen) return urlTienda(a.imagen)
  return INCLUIDO[id]
}

/** Sprite del luchador (vuelve al guerrero si el artículo no tiene imagen). */
export const spriteLuchador = (id: string, articulos: Articulo[]) => imagenDe(id, articulos) ?? INCLUIDO.guerrero

/** Lo que el perfil activo tiene, para los selectores de las hojas de invitar y para dibujar invitaciones. */
interface ContextoTienda { perfilId: number; articulos: Articulo[]; compras: Compra[]; disponible: boolean }
const Contexto = createContext<ContextoTienda>({ perfilId: 0, articulos: [], compras: [], disponible: false })
export const ProveedorTienda = Contexto.Provider
export const useTienda = () => useContext(Contexto)

/** Sin la migración 018 todo lo que ya existía sigue disponible. */
const SIN_TIENDA: Articulo[] = [
  { id: 'galan', ranura: 'personaje', nombre: 'Galán', precio: 0, activo: true, orden: 1 },
  { id: 'excursionista', ranura: 'personaje', nombre: 'Excursionista', precio: 0, activo: true, orden: 2 },
  { id: 'disco', ranura: 'personaje', nombre: 'Disco', precio: 0, activo: true, orden: 3 },
  { id: 'gloton', ranura: 'personaje', nombre: 'Glotón', precio: 0, activo: true, orden: 4 },
  { id: 'aventurero', ranura: 'personaje', nombre: 'Aventurero', precio: 0, activo: true, orden: 5 },
  { id: 'harley', ranura: 'personaje', nombre: 'Harley Quinn', precio: 0, activo: true, orden: 6 },
  { id: 'lara', ranura: 'personaje', nombre: 'Lara Croft', precio: 0, activo: true, orden: 7 },
]

/**
 * Personajes que traen un marco vacío abajo: el encabezado y el título de la invitación se escriben dentro.
 * Bordes del interior del marco en % de la imagen; los colores del texto están en Invitacion.css (.iv-marco-<id>).
 */
export const MARCO: Record<string, { arriba: number; abajo: number; lados: number }> = {
  disco: { arriba: 80.5, abajo: 5.6, lados: 13 },
  gloton: { arriba: 80.5, abajo: 6.2, lados: 9 },
  aventurero: { arriba: 80.5, abajo: 5, lados: 11 },
  harley: { arriba: 79, abajo: 6.5, lados: 11 },
  lara: { arriba: 79.5, abajo: 6.5, lados: 9 },
}

/** true si el perfil activo puede usar el artículo. */
export function usePosee() {
  const t = useTienda()
  return (id: string) => !t.disponible || tiene(t.perfilId, id, t.articulos, t.compras)
}

/** Artículos de una ranura a la venta o que el perfil activo tiene (para elegir al invitar). */
export function useVitrina(ranura: Ranura): Articulo[] {
  const t = useTienda()
  if (!t.disponible) return SIN_TIENDA.filter(a => a.ranura === ranura)
  return vitrina(ranura, t.articulos, t.perfilId, t.compras)
}

/**
 * Variables CSS de un diseño de plantilla (src/Invitacion.css, .iv-plantilla): fondo, colores y la imagen de fondo.
 * Las mismas variables sirven para la invitación abierta, la tarjeta del chat, los botones y las miniaturas.
 */
export function varsPlantilla(estilo: EstiloFormato, imagen: string | null): CSSProperties {
  const e = normalizarEstilo(estilo) // solo colores #rrggbb llegan al CSS
  const fondo = e.fondo2 ? `linear-gradient(180deg, ${e.fondo}, ${e.fondo2})` : e.fondo
  const conImagen = e.imagenFondo && imagen
  const velo = `rgba(0, 0, 0, ${e.velo ?? 0})`
  return {
    '--p-fondo': e.fondo, '--p-texto': e.texto, '--p-acento': e.acento,
    '--p-capa': conImagen ? `linear-gradient(${velo}, ${velo}), url("${imagen}") center / cover no-repeat, ${fondo}` : fondo,
    '--t-fondo': e.fondo2 ?? e.fondo, '--t-sobre': e.fondo, '--t-acento': e.acento, '--t-texto': e.texto,
  } as CSSProperties
}

/** Copia del diseño de plantilla que viaja dentro de la invitación. */
export const plantillaDe = (a: Articulo): PlantillaInvitacion | null =>
  a.estilo ? { nombre: a.nombre, estilo: a.estilo, imagen: a.imagen ? urlTienda(a.imagen) : null } : null
