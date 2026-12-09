import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase.ts'
import { DEMO } from './demo.ts'
import type { Pelicula } from './ruleta.ts'

export type { Pelicula }

function demoPeliculas(): Pelicula[] {
  const ahora = Date.now()
  const p = (id: number, titulo: string, de: number, dias: number, vista?: number): Pelicula => ({
    id, titulo, propuesta_por: de, creada_en: new Date(ahora - dias * 86400000).toISOString(),
    elegida_en: vista ? new Date(ahora - vista * 86400000).toISOString() : null,
    vista_en: vista ? new Date(ahora - vista * 86400000 + 3 * 3600000).toISOString() : null,
  })
  return [
    p(1, 'Interestelar', 1, 20),
    p(2, 'Orgullo y prejuicio', 2, 19),
    p(3, 'Parásitos', 1, 15),
    p(4, 'Mamma Mia!', 2, 12),
    p(5, 'El viaje de Chihiro', 2, 9),
    p(6, 'Volver al futuro', 1, 7),
    p(7, 'La La Land', 2, 3),
    p(8, 'Coco', 1, 30, 6),
    p(9, 'Notting Hill', 2, 25, 13),
  ]
}

/** Películas compartidas entre los dos perfiles, sincronizadas en tiempo real. */
export function usePeliculas() {
  const [peliculas, setPeliculas] = useState<Pelicula[]>([])
  /** false si la base aún no tiene la tabla (migración 009 pendiente). */
  const [disponible, setDisponible] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const demo = useRef<Pelicula[]>(DEMO ? demoPeliculas() : [])

  const recargar = useCallback(async () => {
    if (DEMO) { setPeliculas([...demo.current]); return }
    const r = await supabase.from('peliculas').select('*').order('id')
    if (r.error) {
      if (r.error.code === 'PGRST205') setDisponible(false); else setError(r.error.message)
      return
    }
    setDisponible(true); setError(null)
    setPeliculas(r.data as Pelicula[])
  }, [])

  useEffect(() => {
    void recargar()
    if (DEMO) return
    const canal = supabase.channel('peliculas')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'peliculas' }, () => void recargar())
      .subscribe()
    const alVolver = () => { if (document.visibilityState === 'visible') void recargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { void supabase.removeChannel(canal); document.removeEventListener('visibilitychange', alVolver) }
  }, [recargar])

  /** Aplica un cambio local de inmediato y lo guarda; si falla, recarga desde la base. */
  const cambiar = useCallback(async (local: (ps: Pelicula[]) => Pelicula[], remoto: () => PromiseLike<{ error: { message: string } | null }>) => {
    if (DEMO) { demo.current = local(demo.current); setPeliculas([...demo.current]); return null }
    setPeliculas(local)
    const { error } = await remoto()
    if (error) { setError(error.message); void recargar(); return error.message }
    setError(null)
    return null
  }, [recargar])

  const agregar = useCallback(async (titulo: string, perfil: number): Promise<string | null> => {
    titulo = titulo.trim().replace(/\s+/g, ' ')
    if (!titulo) return null
    if (DEMO) {
      demo.current = [...demo.current, { id: Date.now(), titulo, propuesta_por: perfil, creada_en: new Date().toISOString(), elegida_en: null, vista_en: null }]
      setPeliculas([...demo.current]); return null
    }
    const r = await supabase.from('peliculas').insert({ titulo, propuesta_por: perfil }).select().single()
    if (r.error) return r.error.message
    setPeliculas(ps => ps.some(p => p.id === r.data.id) ? ps : [...ps, r.data as Pelicula])
    return null
  }, [])

  const ahoraISO = () => new Date().toISOString()
  /** Marca la elegida y quita la marca a las demás que siguen en la ruleta (solo una pendiente a la vez). */
  const elegir = useCallback(async (id: number) => {
    const en = ahoraISO()
    const e = await cambiar(
      ps => ps.map(p => p.id === id ? { ...p, elegida_en: en } : p.vista_en ? p : { ...p, elegida_en: null }),
      () => supabase.from('peliculas').update({ elegida_en: en }).eq('id', id))
    if (e || DEMO) return e
    const r = await supabase.from('peliculas').update({ elegida_en: null }).neq('id', id).is('vista_en', null).not('elegida_en', 'is', null)
    return r.error?.message ?? null
  }, [cambiar])
  const marcarVista = useCallback((id: number, vista: boolean) => {
    const en = vista ? ahoraISO() : null
    // Al devolverla a la ruleta deja de ser "la elegida".
    const cambios = vista ? { vista_en: en } : { vista_en: null, elegida_en: null }
    return cambiar(ps => ps.map(p => p.id === id ? { ...p, ...cambios } : p), () => supabase.from('peliculas').update(cambios).eq('id', id))
  }, [cambiar])
  const quitar = useCallback((id: number) =>
    cambiar(ps => ps.filter(p => p.id !== id), () => supabase.from('peliculas').delete().eq('id', id)), [cambiar])

  return { peliculas, disponible, error, agregar, elegir, marcarVista, quitar }
}
