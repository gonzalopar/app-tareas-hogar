// Arte de la tienda y lo que el perfil activo tiene (contexto para los selectores de invitar).
import { createContext, useContext } from 'react'
import galan from './assets/galan.webp'
import excursionista from './assets/excursionista.webp'
import { tiene, vitrina, type Articulo, type Compra, type InfoArticulo, type Ranura } from './lib/tienda.ts'

/** Arte de los personajes que se asoman sobre la invitación. */
export const ARTE_PERSONAJE: Record<string, { src: string; ancho: number; alto: number }> = {
  galan: { src: galan, ancho: 740, alto: 535 },
  excursionista: { src: excursionista, ancho: 740, alto: 562 },
}

/** Sprite en pixel art de cada luchador del duelo (en public/). */
export const ARTE_LUCHADOR: Record<string, string> = { guerrero: 'avatares/guerrero.png', druida: 'avatares/druida.png' }
export const spriteLuchador = (id: string) => ARTE_LUCHADOR[id] ?? ARTE_LUCHADOR.guerrero

/** Lo que el perfil activo tiene, para los selectores de las hojas de invitar. */
interface ContextoTienda { perfilId: number; articulos: Articulo[]; compras: Compra[]; disponible: boolean }
const Contexto = createContext<ContextoTienda>({ perfilId: 0, articulos: [], compras: [], disponible: false })
export const ProveedorTienda = Contexto.Provider

/**
 * true si el perfil activo puede usar el artículo. Sin la migración 018 todo lo que ya existía sigue disponible.
 */
export function usePosee() {
  const t = useContext(Contexto)
  return (id: string) => !t.disponible || tiene(t.perfilId, id, t.articulos, t.compras)
}

/** Lista de artículos de una ranura que el perfil activo tiene (para elegir al invitar). */
export function usePoseidos(ranura: Ranura): InfoArticulo[] {
  const t = useContext(Contexto)
  const posee = usePosee()
  if (!t.disponible) return RANURA_SIN_TIENDA[ranura]
  return vitrina(ranura, t.articulos, t.perfilId, t.compras).filter(a => posee(a.id))
}
const RANURA_SIN_TIENDA: Record<Ranura, InfoArticulo[]> = {
  formato: [], luchador: [],
  personaje: [
    { id: 'galan', ranura: 'personaje', nombre: 'Galán', detalle: '' },
    { id: 'excursionista', ranura: 'personaje', nombre: 'Excursionista', detalle: '' },
  ],
}
