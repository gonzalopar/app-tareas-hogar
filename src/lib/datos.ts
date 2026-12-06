import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase.ts'
import { DEMO, demoDatos } from './demo.ts'
import type { Completada, Seleccion, Solicitud, Tarea } from './puntaje.ts'

export interface Perfil { id: number; nombre: string }
export interface Datos {
  perfiles: Perfil[]; tareas: Tarea[]; selecciones: Seleccion[]; completadas: Completada[]
  solicitudes: Solicitud[]
  /** false si la base aún no tiene la tabla de solicitudes (migración pendiente). */
  transferencias: boolean
}

/** Pide recargar los datos tras una escritura propia (no depende de que llegue el aviso en tiempo real). */
let refrescar: () => void = () => {}
export const avisarCambio = () => refrescar()

const vacio: Datos = { perfiles: [], tareas: [], selecciones: [], completadas: [], solicitudes: [], transferencias: false }

/** Carga todo y se resincroniza ante cualquier cambio hecho desde el otro teléfono. */
export function useDatos(activo: boolean) {
  const [datos, setDatos] = useState<Datos>(vacio)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    if (DEMO) { setDatos(demoDatos()); setCargando(false); return }
    const [p, t, s, c, so] = await Promise.all([
      supabase.from('perfiles').select('*').order('id'),
      supabase.from('tareas').select('*').order('nombre'),
      supabase.from('selecciones').select('*'),
      supabase.from('completadas').select('*'),
      supabase.from('solicitudes').select('*').order('creada_en'),
    ])
    const e = p.error ?? t.error ?? s.error ?? c.error
    if (e) { setError(e.message); setCargando(false); return }
    // Tabla de solicitudes ausente (PGRST205): la app funciona sin transferencias.
    const sinTabla = so.error?.code === 'PGRST205'
    if (so.error && !sinTabla) { setError(so.error.message); setCargando(false); return }
    setError(null)
    setDatos({
      perfiles: p.data!, tareas: t.data!, selecciones: s.data!, completadas: c.data!,
      solicitudes: sinTabla ? [] : so.data!, transferencias: !sinTabla,
    })
    setCargando(false)
  }, [])

  useEffect(() => {
    if (!activo) return
    refrescar = () => void recargar()
    void recargar()
    if (DEMO) return
    let t: ReturnType<typeof setTimeout> | undefined
    const programar = () => { clearTimeout(t); t = setTimeout(() => void recargar(), 300) }
    const canal = supabase.channel('hogar')
      .on('postgres_changes', { event: '*', schema: 'public' }, programar)
      .subscribe()
    const alVolver = () => { if (document.visibilityState === 'visible') void recargar() }
    document.addEventListener('visibilitychange', alVolver)
    // Respaldo por si el aviso en tiempo real no llega: recarga cada 20 s con la app visible.
    const sondeo = setInterval(() => { if (document.visibilityState === 'visible') void recargar() }, 20_000)
    return () => { refrescar = () => {}; clearTimeout(t); clearInterval(sondeo); void supabase.removeChannel(canal); document.removeEventListener('visibilitychange', alVolver) }
  }, [activo, recargar])

  return { datos, error, cargando, recargar }
}
