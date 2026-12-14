import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase.ts'
import { DEMO } from './demo.ts'
import { describir, ordenValida, type Agente, type Comando, type Orden } from './ordenes.ts'

export * from './ordenes.ts'


export interface Interpretacion { ordenes: Orden[]; respuesta: string }
export interface Video { video_id: string; titulo: string; canal: string }

function demoAgente(): Agente {
  return {
    id: 'pc', visto_en: new Date().toISOString(),
    info: { version: 'demo', pc: { nombre: 'PC-SALA' }, tv: { conectada: true, encendida: true, volumen: 12, apps: [
      { id: 'youtube.leanback.v4', titulo: 'YouTube' }, { id: 'netflix', titulo: 'Netflix' }, { id: 'spotify-beehive', titulo: 'Spotify' },
    ] } },
  }
}

/** Órdenes recientes y estado del agente, sincronizados en tiempo real. */
export function useControl() {
  const [comandos, setComandos] = useState<Comando[]>([])
  const [agente, setAgente] = useState<Agente | null>(DEMO ? demoAgente() : null)
  /** false si la base aún no tiene las tablas (migración 015 pendiente). */
  const [disponible, setDisponible] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const recargar = useCallback(async () => {
    if (DEMO) return
    const [c, a] = await Promise.all([
      supabase.from('comandos').select('*').order('creado_en', { ascending: false }).limit(15),
      supabase.from('agente_estado').select('*').eq('id', 'pc').maybeSingle(),
    ])
    if (c.error) { if (c.error.code === 'PGRST205') setDisponible(false); else setError(c.error.message); return }
    setDisponible(true)
    setComandos(c.data as Comando[])
    if (!a.error) setAgente(a.data as Agente | null)
  }, [])

  useEffect(() => {
    void recargar()
    if (DEMO) return
    const canal = supabase.channel('control')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comandos' }, () => void recargar())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'agente_estado' }, p => {
        if (p.new && 'id' in p.new) setAgente(p.new as Agente)
      })
      .subscribe()
    const alVolver = () => { if (document.visibilityState === 'visible') void recargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { void supabase.removeChannel(canal); document.removeEventListener('visibilitychange', alVolver) }
  }, [recargar])

  const enviar = useCallback(async (ordenes: Orden[], perfilId: number): Promise<string | null> => {
    const validas = ordenes.filter(ordenValida)
    if (validas.length === 0) return 'No hay una acción válida para enviar.'
    const filas = validas.map(o => ({ dispositivo: o.dispositivo, accion: o.accion, params: o.params ?? {}, descripcion: describir(o), perfil_id: perfilId }))
    if (DEMO) {
      const ahora = new Date().toISOString()
      setComandos(cs => [...filas.map((f, i) => ({ ...f, id: Date.now() + i, creado_en: ahora, estado: 'hecho' as const, resultado: 'demo', ejecutado_en: ahora })), ...cs].slice(0, 15))
      return null
    }
    const { error } = await supabase.from('comandos').insert(filas)
    if (error) { setError(error.message); return error.message }
    setError(null)
    return null
  }, [])

  /** Texto libre ("pon karaoke de Mon Laferte en la tele") → órdenes, vía la función `control` (Claude). */
  const interpretar = useCallback(async (texto: string): Promise<Interpretacion | string> => {
    if (DEMO) return { respuesta: 'Demo: abriría YouTube en la TV.', ordenes: [{ dispositivo: 'tv', accion: 'youtube', params: { video_id: 'dQw4w9WgXcQ', titulo: texto } }] }
    const apps = agente?.info.tv?.apps?.map(a => a.titulo) ?? []
    const { data, error } = await supabase.functions.invoke('control', { body: { texto, apps } })
    if (error) return await mensajeDeError(error)
    return data as Interpretacion
  }, [agente])

  const buscarYoutube = useCallback(async (consulta: string): Promise<Video[] | string> => {
    if (DEMO) return [{ video_id: 'dQw4w9WgXcQ', titulo: `${consulta} (demo)`, canal: 'Demo' }]
    const { data, error } = await supabase.functions.invoke('control', { body: { youtube: consulta } })
    if (error) return await mensajeDeError(error)
    return (data as { videos: Video[] }).videos
  }, [])

  return { comandos, agente, disponible, error, enviar, interpretar, buscarYoutube }
}

/** La función responde { error } con un texto legible; si no, se usa el mensaje genérico. */
async function mensajeDeError(error: { message: string; context?: unknown }): Promise<string> {
  const ctx = error.context as Response | undefined
  try { const j = await ctx?.json(); if (j?.error) return String(j.error) } catch { /* sin cuerpo */ }
  return error.message
}
