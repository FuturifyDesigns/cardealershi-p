import { useSupabase } from './supabase'
import { supabaseApi, watchSupabase } from './supabase-api'

export const backend = import.meta.env.VITE_API_BASE || ''

export async function api(path, options = {}) {
  if (useSupabase) return supabaseApi(path, options)
  const config = { credentials: 'same-origin', ...options }
  if (config.body && !(config.body instanceof FormData)) {
    config.headers = { 'Content-Type': 'application/json', ...config.headers }
    config.body = JSON.stringify(config.body)
  }
  const response = await fetch(backend + '/api' + path, config)
  const json = response.headers.get('content-type')?.includes('application/json')
  if (!response.ok || !json) {
    const body = json ? await response.json() : {}
    throw Object.assign(new Error(body.error || 'The dealership service is currently unavailable.'), { status: response.status })
  }
  return response.json()
}

export const pula = cents => new Intl.NumberFormat('en-BW', { style: 'currency', currency: 'BWP', maximumFractionDigits: 2, minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)
export const distance = value => new Intl.NumberFormat('en-BW').format(value) + ' km'
export const title = label => String(label || '').replace(/(^|[-_ ])([a-z])/g, (_, separator, char) => (separator ? ' ' : '') + char.toUpperCase())
export const asset = path => {
  if (!path) return import.meta.env.BASE_URL + 'cars/hero.jpg'
  if (/^https?:\/\//i.test(path)) return path
  if (path.startsWith('/api/')) return backend + path
  return import.meta.env.BASE_URL + path.replace(/^\//, '')
}
export const vehicleName = record => record ? [record.year, record.make, record.model].join(' ') : ''

export function watchUpdates(path, refresh, unauthorized) {
  if (useSupabase) return watchSupabase(refresh, unauthorized)
  const controller = new AbortController()
  const { signal } = controller
  let retry
  async function watch() {
    let revision = ''
    while (!signal.aborted) {
      try {
        const next = await api(path + '?since=' + revision, { signal })
        if (next.revision !== revision) {
          revision = next.revision
          await refresh()
        }
      } catch (error) {
        if (signal.aborted) return
        if (error.status === 401 && unauthorized) { unauthorized(error); return }
        await new Promise(resolve => {
          function resume() { signal.removeEventListener('abort', resume); resolve() }
          retry = setTimeout(resume, 8000)
          signal.addEventListener('abort', resume, { once: true })
        })
      }
    }
  }
  watch()
  return () => { controller.abort(); clearTimeout(retry) }
}
