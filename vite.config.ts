import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
/** Lists the built files in the service worker so the whole app opens with no signal. */
const offline = (): Plugin => ({ name: 'offline', apply: 'build', closeBundle() {
  const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : [p] })
  const files = walk('dist').filter(f => !/\/(sw\.js|CNAME|\.nojekyll)$|\.woff$|\.map$|gps\/[^/]+\.webp$/.test(f)), h = createHash('sha1'); files.forEach(f => h.update(f).update(readFileSync(f)))
  writeFileSync('dist/sw.js', readFileSync('public/sw.js', 'utf8').replace('__BUILD__', h.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(['./', ...files.map(f => './' + f.slice(5))])))
} })
export default defineConfig({ base: './', plugins: [react(), tailwind(), offline()], build: { outDir: 'dist', target: 'es2022', chunkSizeWarningLimit: 900 } })
