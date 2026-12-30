import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  main: { build: { externalizeDeps: false } },
  preload: { build: { externalizeDeps: false } },
  renderer: {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'local-dev-refresh',
        apply: 'serve',
        // Vite's React refresh preamble is an inline module in development only.
        transformIndexHtml(html) {
          return html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
        },
      },
    ],
    build: { assetsInlineLimit: 0 },
    server: { host: '127.0.0.1' },
  },
})
