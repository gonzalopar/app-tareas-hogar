// Service worker: deja la app instalable, la abre sin red y muestra los avisos push.
// Los datos siempre vienen de Supabase (no se guardan en caché).
const CACHE = 'tareas-v2'
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html']))) })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim() })
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return
  e.respondWith(fetch(e.request).then(r => {
    const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r
  }).catch(() => caches.match(e.request).then(r => r ?? caches.match('./index.html'))))
})

self.addEventListener('push', e => {
  let d = { titulo: 'Tareas del hogar', cuerpo: '', etiqueta: 'aviso' }
  try { d = { ...d, ...e.data.json() } } catch { if (e.data) d.cuerpo = e.data.text() }
  e.waitUntil(self.registration.showNotification(d.titulo, {
    body: d.cuerpo, tag: d.etiqueta, renotify: true,
    icon: 'icon-192.png', badge: 'icon-192.png', lang: 'es-CL',
  }))
})

self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws.find(x => x.url.startsWith(self.registration.scope))
    return w ? w.focus() : self.clients.openWindow(self.registration.scope)
  }))
})
