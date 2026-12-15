import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase.ts'
import { DEMO, demoDatos } from './demo.ts'
import type { Ajuste, Canje, Completada, Recompensa, Seleccion, Solicitud, Tarea } from './puntaje.ts'
import type { Articulo, Compra, Equipado } from './tienda.ts'

export interface Perfil { id: number; nombre: string; correo?: string | null }
export interface Datos {
  perfiles: Perfil[]; tareas: Tarea[]; selecciones: Seleccion[]; completadas: Completada[]
  solicitudes: Solicitud[]
  /** false si la base aún no tiene la tabla de solicitudes (migración pendiente). */
  transferencias: boolean
  recompensas: Recompensa[]; canjes: Canje[]
  /** false si la base aún no tiene las tablas de premios (migración 003 pendiente). */
  premios: boolean
  /** true si la base ya admite descripción, quincenal y "cuando sea necesario" (migración 004). */
  descripciones: boolean
  ajustes: Ajuste[]
  /** false si la base aún no tiene la tabla de ajustes de puntos (migración 005 pendiente). */
  conAjustes: boolean
  /** true si la base ya admite tareas compartidas (migración 006). */
  compartidas: boolean
  /** Tienda de cosméticos (migración 018): precios, lo comprado y lo equipado. */
  articulos: Articulo[]; compras: Compra[]; equipados: Equipado[]
  /** false si la base aún no tiene las tablas de la tienda (migración 018 pendiente). */
  tienda: boolean
}

/** Pide recargar los datos tras una escritura propia (no depende de que llegue el aviso en tiempo real). */
let refrescar: () => void = () => {}
export const avisarCambio = () => refrescar()

const vacio: Datos = { perfiles: [], tareas: [], selecciones: [], completadas: [], solicitudes: [], transferencias: false, recompensas: [], canjes: [], premios: false, descripciones: false, ajustes: [], conAjustes: false, compartidas: false, articulos: [], compras: [], equipados: [], tienda: false }

/** Carga todo y se resincroniza ante cualquier cambio hecho desde el otro teléfono. */
export function useDatos(activo: boolean) {
  const [datos, setDatos] = useState<Datos>(vacio)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    if (DEMO) { setDatos(demoDatos()); setCargando(false); return }
    const [p, t, s, c, so, re, ca, de, aj, co, ar, inv, eq] = await Promise.all([
      supabase.from('perfiles').select('*').order('id'),
      supabase.from('tareas').select('*').order('nombre'),
      supabase.from('selecciones').select('*'),
      supabase.from('completadas').select('*'),
      supabase.from('solicitudes').select('*').order('creada_en'),
      supabase.from('recompensas').select('*').order('puntos'),
      supabase.from('canjes').select('*').order('creado_en', { ascending: false }),
      supabase.from('tareas').select('descripcion').limit(1),
      supabase.from('ajustes').select('*').order('creado_en', { ascending: false }),
      supabase.from('tareas').select('compartida').limit(1),
      supabase.from('articulos').select('*').order('orden'),
      supabase.from('inventario').select('*').order('comprado_en', { ascending: false }),
      supabase.from('equipados').select('*'),
    ])
    const e = p.error ?? t.error ?? s.error ?? c.error
    if (e) { setError(e.message); setCargando(false); return }
    // Tabla de solicitudes ausente (PGRST205): la app funciona sin transferencias.
    const sinTabla = so.error?.code === 'PGRST205'
    if (so.error && !sinTabla) { setError(so.error.message); setCargando(false); return }
    const sinPremios = re.error?.code === 'PGRST205' || ca.error?.code === 'PGRST205'
    const ePremios = sinPremios ? null : (re.error ?? ca.error)
    if (ePremios) { setError(ePremios.message); setCargando(false); return }
    const sinAjustes = aj.error?.code === 'PGRST205'
    if (aj.error && !sinAjustes) { setError(aj.error.message); setCargando(false); return }
    const sinTienda = [ar, inv, eq].some(r => r.error?.code === 'PGRST205')
    const eTienda = sinTienda ? null : (ar.error ?? inv.error ?? eq.error)
    if (eTienda) { setError(eTienda.message); setCargando(false); return }
    setError(null)
    setDatos({
      perfiles: p.data!, tareas: t.data!, selecciones: s.data!, completadas: c.data!,
      solicitudes: sinTabla ? [] : so.data!, transferencias: !sinTabla,
      recompensas: sinPremios ? [] : re.data!, canjes: sinPremios ? [] : ca.data!, premios: !sinPremios,
      descripciones: !de.error,
      ajustes: sinAjustes ? [] : aj.data!, conAjustes: !sinAjustes,
      compartidas: !co.error,
      articulos: sinTienda ? [] : ar.data!, compras: sinTienda ? [] : inv.data!, equipados: sinTienda ? [] : eq.data!, tienda: !sinTienda,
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
      // Los mensajes del chat se sincronizan aparte (lib/mensajes.ts): no recargan todo.
      .on('postgres_changes', { event: '*', schema: 'public' }, p => { if (p.table !== 'mensajes') programar() })
      .subscribe()
    const alVolver = () => { if (document.visibilityState === 'visible') void recargar() }
    document.addEventListener('visibilitychange', alVolver)
    // Respaldo por si el aviso en tiempo real no llega: recarga cada 20 s con la app visible.
    const sondeo = setInterval(() => { if (document.visibilityState === 'visible') void recargar() }, 20_000)
    return () => { refrescar = () => {}; clearTimeout(t); clearInterval(sondeo); void supabase.removeChannel(canal); document.removeEventListener('visibilitychange', alVolver) }
  }, [activo, recargar])

  return { datos, error, cargando, recargar }
}
