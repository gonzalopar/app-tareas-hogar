import { supabase } from './supabase.ts'

/** Clave pública VAPID (la privada vive solo en los secretos de la función de Supabase). */
export const VAPID_PUBLICA = 'BA8veHd5uXTBvkjFOb1m4JhJLt3TcFnIgZzCe6wfQrKYyvfG4CjIUBBs_80ETT6WlRmfB9GWP31R5emnK_ItZE4'

export const pushDisponible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function bytes(b64url: string) {
  const s = atob(b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - b64url.length % 4) % 4))
  return Uint8Array.from(s, c => c.charCodeAt(0))
}

export async function suscripcionActual() {
  if (!pushDisponible()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** Pide permiso, suscribe este teléfono y lo asocia al perfil. */
export async function activarAvisos(perfilId: number): Promise<string | null> {
  if (!pushDisponible()) return 'Este navegador no admite notificaciones. Instala la app desde Chrome.'
  // En Android, la primera vez el sistema pide el permiso de notificaciones para Chrome y la
  // promesa puede resolverse antes de que el sitio quede autorizado: se vuelve a consultar el estado.
  let permiso = Notification.permission
  if (permiso !== 'granted') permiso = await Notification.requestPermission()
  for (let i = 0; i < 6 && permiso !== 'granted'; i++) {
    await new Promise(r => setTimeout(r, 500))
    permiso = Notification.permission
  }
  if (permiso === 'default') return 'Android acaba de autorizar a Chrome. Toca otra vez “Activar recordatorios” para terminar.'
  if (permiso !== 'granted') return 'Las notificaciones están bloqueadas para esta app. Mantén presionado el ícono de la app → Información de la app → Notificaciones → Permitir, y vuelve a intentarlo.'
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription())
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(VAPID_PUBLICA) })
  const j = sub.toJSON()
  const { error } = await supabase.from('suscripciones').upsert({ endpoint: sub.endpoint, perfil_id: perfilId, p256dh: j.keys!.p256dh, auth: j.keys!.auth })
  return error?.message ?? null
}

export async function desactivarAvisos(): Promise<string | null> {
  const sub = await suscripcionActual()
  if (!sub) return null
  const { error } = await supabase.from('suscripciones').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
  return error?.message ?? null
}

/** Al cambiar de perfil en este teléfono, los avisos pasan a ser del nuevo perfil. */
export async function reasignarAvisos(perfilId: number) {
  const sub = await suscripcionActual()
  if (sub) await supabase.from('suscripciones').update({ perfil_id: perfilId }).eq('endpoint', sub.endpoint)
}
