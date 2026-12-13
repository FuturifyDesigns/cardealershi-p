import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const previewAdminPage = {
  name: 'preview-admin-page',
  apply: 'build',
  writeBundle({dir}) {
    const html = readFileSync(join(dir,'index.html'),'utf8')
    mkdirSync(join(dir,'admin'),{recursive:true})
    writeFileSync(join(dir,'admin','index.html'),html.replace('<head>','<head><base href="../">'))
  },
}
export default defineConfig({
  base: './',
  plugins: [react(), ...(process.env.VITE_STATIC_PREVIEW === '1' ? [previewAdminPage] : [])],
  server: { proxy: { '/api': 'http://localhost:4173' } },
})
