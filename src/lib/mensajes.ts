import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase.ts'
import { DEMO } from './demo.ts'
import type { Invitacion } from './invitacion.ts'
export { resumenMensaje } from './citas.ts'

export interface Mensaje {
  id: number; de_id: number; para_id: number; texto: string; creado_en: string; leido_en: string | null
  /** Ruta de la foto en el depósito privado "fotos" (migración 010), o null. */
  foto?: string | null
  /** true cuando la foto ya se borró (duran 1 hora). */
  foto_vencida?: boolean
  /** Invitación con formato (migración 016), o null. */
  invitacion?: Invitacion | null
  /** Id del mensaje al que responde, citándolo (migración 017), o null. */
  responde_a?: number | null
}


/** Las fotos del chat se borran 1 hora después de enviadas. */
export const DURACION_FOTO = 3600_000
export const fotoVencida = (m: Mensaje, ahora = Date.now()) =>
  Boolean(m.foto_vencida) || (Boolean(m.foto) && ahora - new Date(m.creado_en).getTime() > DURACION_FOTO)

/** Reduce la foto (lado mayor 1600 px, JPEG) antes de subirla: ahorra datos y quita los metadatos (ubicación GPS). */
export async function comprimirFoto(archivo: File, lado = 1600, calidad = 0.82): Promise<Blob> {
  const img = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
  const k = Math.min(1, lado / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  return await new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error('No se pudo procesar la foto')), 'image/jpeg', calidad))
}

/** Enlaces firmados (1 h) para mostrar las fotos del depósito privado. Pide solo las que faltan. */
const enlaces = new Map<string, { url: string; vence: number }>()
export function useEnlacesFotos(rutas: string[]) {
  const [, refrescar] = useState(0)
  const clave = rutas.join('|')
  useEffect(() => {
    const ahora = Date.now()
    const faltan = rutas.filter(r => !r.startsWith('demo:') && !r.startsWith('blob:') && !((enlaces.get(r)?.vence ?? 0) > ahora + 60_000))
    if (faltan.length === 0) return
    void supabase.storage.from('fotos').createSignedUrls(faltan, 3600).then(({ data }) => {
      for (const d of data ?? []) if (d.path && d.signedUrl) enlaces.set(d.path, { url: d.signedUrl, vence: Date.now() + 3600_000 })
      refrescar(n => n + 1)
    })
  }, [clave]) // eslint-disable-line react-hooks/exhaustive-deps
  return (ruta: string) => ruta.startsWith('demo:') ? ruta.slice(5) : ruta.startsWith('blob:') ? ruta : enlaces.get(ruta)?.url
}

/** Cuántos mensajes recientes se cargan (los más antiguos quedan en la base). */
export const LIMITE = 500

function demoMensajes(): Mensaje[] {
  const ahora = Date.now()
  const m = (id: number, de: number, horas: number, texto: string, leido = true): Mensaje => ({
    id, de_id: de, para_id: de === 1 ? 2 : 1, texto,
    creado_en: new Date(ahora - horas * 3600000).toISOString(), leido_en: leido ? new Date(ahora - horas * 3600000 + 60000).toISOString() : null,
  })
  return unir([], [
    m(1, 2, 27, '¿Compraste detergente?'),
    m(2, 1, 26.9, 'Sí, quedó en la despensa'),
    m(3, 2, 26.8, 'Gracias 🙌'),
    m(4, 1, 1.2, 'Hoy saco yo la basura, tú riega las plantas'),
    { ...m(7, 1, 26, ''), foto_vencida: true },
    { ...m(6, 2, 0.4, 'Mira cómo quedó el living 😍'), foto: 'demo:logo.webp' },
    m(5, 2, 0.3, 'Dale. ¿Cocinamos juntos a la noche?', false),
    { ...m(8, 1, 0.2, '💌 Te invité: Nuestro aniversario'), invitacion: {
      formato: 'elegante', titulo: 'Nuestro aniversario', inicio: new Date(ahora + 6 * 86400000).toISOString(), duracion_min: 180,
      lugar: 'Hotel W, Isidora Goyenechea 3000', mensaje: 'Siete años y contando.', estado: 'pendiente',
    } },
    { ...m(9, 1, 0.25, '¡Dale! Yo compro las cosas'), responde_a: 5 },
  ])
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

  /** Guarda el mensaje; la base de datos avisa al otro perfil. */
  const enviar = useCallback(async (de: number, para: number, texto: string, foto?: Blob, invitacion?: Invitacion, respondeA?: number): Promise<string | null> => {
    texto = texto.trim()
    if (!texto && !foto) return null
    if (DEMO) {
      const m: Mensaje = { id: Date.now(), de_id: de, para_id: para, texto, creado_en: new Date().toISOString(), leido_en: null, foto: foto ? URL.createObjectURL(foto) : null, invitacion: invitacion ?? null, responde_a: respondeA ?? null }
      demo.current = unir(demo.current, [m]); setMensajes([...demo.current]); return null
    }
    let ruta: string | null = null
    if (foto) {
      ruta = `chat/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.jpg`
      const sub = await supabase.storage.from('fotos').upload(ruta, foto, { contentType: 'image/jpeg' })
      if (sub.error) return 'No se pudo subir la foto: ' + sub.error.message
    }
    const r = await supabase.from('mensajes').insert({ de_id: de, para_id: para, texto, ...(ruta ? { foto: ruta } : {}), ...(invitacion ? { invitacion } : {}), ...(respondeA ? { responde_a: respondeA } : {}) }).select().single()
    if (r.error) return r.error.message
    // La notificación al otro teléfono la pide la base de datos al guardar el mensaje (migración 008).
    setMensajes(ms => unir(ms, [r.data as Mensaje]))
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

  /** Guarda la respuesta en la tarjeta de la invitación. */
  const actualizarInvitacion = useCallback(async (id: number, invitacion: Invitacion): Promise<string | null> => {
    if (DEMO) {
      demo.current = demo.current.map(m => m.id === id ? { ...m, invitacion } : m)
      setMensajes([...demo.current]); return null
    }
    setMensajes(ms => ms.map(m => m.id === id ? { ...m, invitacion } : m))
    const r = await supabase.from('mensajes').update({ invitacion }).eq('id', id)
    return r.error?.message ?? null
  }, [])

  return { mensajes, disponible, error, enviar, marcarLeidos, actualizarInvitacion }
}
