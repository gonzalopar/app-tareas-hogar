// Service worker mínimo: deja la app instalable y abre la interfaz sin red.
// Los datos siempre vienen de Supabase (no se guardan en caché).
const CACHE = 'tareas-v1'
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html']))) })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim() })
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return
  // Red primero; si no hay conexión, lo último guardado.
  e.respondWith(fetch(e.request).then(r => {
    const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r
  }).catch(() => caches.match(e.request).then(r => r ?? caches.match('./index.html'))))
})
