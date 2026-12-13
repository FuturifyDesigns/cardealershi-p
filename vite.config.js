import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const staticPreview = process.env.VITE_STATIC_PREVIEW === '1'
const pagesSpaFallback = {
  name: 'pages-spa-fallback',
  apply: 'build',
  writeBundle({dir}) {
    copyFileSync(join(dir,'index.html'),join(dir,'404.html'))
    mkdirSync(join(dir,'admin'),{recursive:true})
    copyFileSync(join(dir,'index.html'),join(dir,'admin','index.html'))
  },
}

export default defineConfig({
  base: staticPreview ? '/cardealershi-p/' : '/',
  plugins: [react(), ...(staticPreview ? [pagesSpaFallback] : [])],
  server: { proxy: { '/api': 'http://localhost:4173' } },
})
