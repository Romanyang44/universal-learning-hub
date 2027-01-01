import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const coopHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

function pwaServiceWorker(): Plugin {
  return {
    name: 'ulh-pwa-sw',
    apply: 'build',
    closeBundle() {
      const dist = path.join(root, 'dist')
      const assets = fs.existsSync(path.join(dist, 'assets')) ? fs.readdirSync(path.join(dist, 'assets')).map((file) => `/assets/${file}`) : []
      const files = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-192.png', '/icons/icon-maskable-512.png', ...assets]
      const version = createHash('sha256').update(files.join('|')).digest('hex').slice(0, 12)
      const template = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8')
      fs.writeFileSync(path.join(dist, 'sw.js'), template.replace('__SW_VERSION__', version).replace('__SW_PRECACHE__', JSON.stringify(files)))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pwaServiceWorker()],
  server: { headers: coopHeaders, proxy: { '/api': 'http://127.0.0.1:8787' } },
  preview: { headers: coopHeaders },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  worker: { format: 'es' },
})
