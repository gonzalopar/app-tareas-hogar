import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js', { updateViaCache: 'none' }).then(reg => {
    // Busca una versión nueva cada vez que la app vuelve a primer plano.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void reg.update() })
  })
  // Si se instaló una versión nueva del service worker, recarga una vez para usarla.
  let recargado = false
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargado) { recargado = true; location.reload() } })
  // Comprueba si index.html apunta a otro paquete que el cargado y, si es así, recarga.
  const actual = [...document.scripts].map(s => s.src).find(s => s.includes('/assets/index-'))
  const revisar = () => fetch(import.meta.env.BASE_URL, { cache: 'no-store' }).then(r => r.text()).then(html => {
    const nuevo = html.match(/assets\/index-[^"]+\.js/)?.[0]
    if (actual && nuevo && !actual.endsWith(nuevo)) location.reload()
  }).catch(() => {})
  void revisar()
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void revisar() })
}
