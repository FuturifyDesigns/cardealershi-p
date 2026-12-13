import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const previewSignInPage = {
  name: 'preview-sign-in-page',
  apply: 'build',
  writeBundle({dir}) {
    mkdirSync(join(dir,'admin'),{recursive:true})
    writeFileSync(join(dir,'admin','index.html'),'<!doctype html><meta http-equiv="refresh" content="0;url=../#/staff"><link rel="canonical" href="../#/staff"><script>location.replace("../#/staff")</script>')
  },
}
export default defineConfig({
  base: './',
  plugins: [react(), ...(process.env.VITE_STATIC_PREVIEW === '1' ? [previewSignInPage] : [])],
  server: { proxy: { '/api': 'http://localhost:4173' } },
})
