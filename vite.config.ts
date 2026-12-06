import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base relativo: funciona en la raíz de un dominio o en una subcarpeta (p.ej. GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [react()],
  // Versión visible en el menú de perfil (commit publicado).
  define: { __VERSION__: JSON.stringify((process.env.GITHUB_SHA ?? 'local').slice(0, 7)) },
})
