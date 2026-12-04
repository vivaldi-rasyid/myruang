import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

/** CSP produksi (Unit 9.4): hanya saat build — dev server Vite butuh skrip inline (HMR). Pada hosting sungguhan, kirim juga sebagai header HTTP (+ frame-ancestors, yang tak bisa lewat <meta>). */
function cspPlugin() {
  let api = 'http://localhost:3000'
  return {
    name: 'myruang-csp',
    apply: 'build' as const,
    configResolved(c: { mode: string; root: string }) {
      api = (loadEnv(c.mode, c.root, 'VITE_')['VITE_API_BASE_URL'] ?? api).replace(/\/+$/, '')
    },
    transformIndexHtml() {
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'", // atribut style React/Recharts
        `img-src 'self' data: blob: ${api}`,
        `connect-src 'self' ${api}`,
        "font-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
      return [{ tag: 'meta' as const, attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' as const }]
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), cspPlugin()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
