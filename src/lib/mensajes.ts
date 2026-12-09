import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase.ts'
import { DEMO } from './demo.ts'

export interface Mensaje { id: number; de_id: number; para_id: number; texto: string; creado_en: string; leido_en: string | null }

/** Cuántos mensajes recientes se cargan (los más antiguos quedan en la base). */
export const LIMITE = 500

function demoMensajes(): Mensaje[] {
  const ahora = Date.now()
  const m = (id: number, de: number, horas: number, texto: string, leido = true): Mensaje => ({
    id, de_id: de, para_id: de === 1 ? 2 : 1, texto,
    creado_en: new Date(ahora - horas * 3600000).toISOString(), leido_en: leido ? new Date(ahora - horas * 3600000 + 60000).toISOString() : null,
  })
  return [
    m(1, 2, 27, '¿Compraste detergente?'),
    m(2, 1, 26.9, 'Sí, quedó en la despensa'),
    m(3, 2, 26.8, 'Gracias 🙌'),
    m(4, 1, 1.2, 'Hoy saco yo la basura, tú riega las plantas'),
    m(5, 2, 0.3, 'Dale. ¿Cocinamos juntos a la noche?', false),
  ]
}

/** Ordena por fecha y quita duplicados (un mensaje puede llegar por la inserción propia y por tiempo real). */
export function unir(actuales: Mensaje[], nuevos: Mensaje[]): Mensaje[] {
  const porId = new Map(actuales.map(m => [m.id, m]))
  for (const m of nuevos) porId.set(m.id, m)
  return [...porId.values()].sort((a, b) => a.creado_en.localeCompare(b.creado_en) || a.id - b.id).slice(-LIMITE)
}

/** Mensajes entre los dos perfiles, sincronizados en tiempo real. */
export function useMensajes() {
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  /** false si la base aún no tiene la tabla (migración 007 pendiente). */
  const [disponible, setDisponible] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const demo = useRef<Mensaje[]>(DEMO ? demoMensajes() : [])

  const recargar = useCallback(async () => {
    if (DEMO) { setMensajes([...demo.current]); return }
    const r = await supabase.from('mensajes').select('*').order('creado_en', { ascending: false }).limit(LIMITE)
    if (r.error) {
      if (r.error.code === 'PGRST205') setDisponible(false); else setError(r.error.message)
      return
    }
    setDisponible(true); setError(null)
    setMensajes(unir([], r.data as Mensaje[]))
  }, [])

  useEffect(() => {
    void recargar()
    if (DEMO) return
    const canal = supabase.channel('mensajes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mensajes' }, p => {
        if (p.eventType === 'DELETE') { void recargar(); return }
        setMensajes(ms => unir(ms, [p.new as Mensaje]))
      })
      .subscribe()
    const alVolver = () => { if (document.visibilityState === 'visible') void recargar() }
    document.addEventListener('visibilitychange', alVolver)
    // Respaldo por si el aviso en tiempo real no llega.
    const sondeo = setInterval(() => { if (document.visibilityState === 'visible') void recargar() }, 20_000)
    return () => { clearInterval(sondeo); void supabase.removeChannel(canal); document.removeEventListener('visibilitychange', alVolver) }
  }, [recargar])

  /** Guarda el mensaje y pide a la función de avisos que notifique al otro perfil. */
  const enviar = useCallback(async (de: number, para: number, texto: string): Promise<string | null> => {
    texto = texto.trim()
    if (!texto) return null
    if (DEMO) {
      const m: Mensaje = { id: Date.now(), de_id: de, para_id: para, texto, creado_en: new Date().toISOString(), leido_en: null }
      demo.current = unir(demo.current, [m]); setMensajes([...demo.current]); return null
    }
    const r = await supabase.from('mensajes').insert({ de_id: de, para_id: para, texto }).select().single()
    if (r.error) return r.error.message
    setMensajes(ms => unir(ms, [r.data as Mensaje]))
    // La notificación no bloquea el envío: si falla, el mensaje igual queda guardado y se ve en la app.
    void supabase.functions.invoke('avisos', { body: { mensaje: r.data.id } }).catch(() => {})
    return null
  }, [])

  /** Marca como leídos los mensajes recibidos por este perfil. */
  const marcarLeidos = useCallback(async (para: number) => {
    const ahora = new Date().toISOString()
    if (DEMO) {
      demo.current = demo.current.map(m => m.para_id === para && !m.leido_en ? { ...m, leido_en: ahora } : m)
      setMensajes([...demo.current]); return
    }
    setMensajes(ms => ms.map(m => m.para_id === para && !m.leido_en ? { ...m, leido_en: ahora } : m))
    await supabase.from('mensajes').update({ leido_en: ahora }).eq('para_id', para).is('leido_en', null)
  }, [])

  return { mensajes, disponible, error, enviar, marcarLeidos }
}
