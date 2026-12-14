import { useSupabase } from './supabase'
import { supabaseApi, watchSupabase, supabaseDownloadDocument, supabaseExportReport } from './supabase-api'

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
export const distance = value => value == null || value === '' ? '' : new Intl.NumberFormat('en-BW').format(value) + ' km'
export const title = label => String(label || '').replace(/(^|[-_ ])([a-z])/g, (_, separator, char) => (separator ? ' ' : '') + char.toUpperCase())
export function formatDateTime(value) {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) return String(value)
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}
export function formatDate(value) {
  if (!value) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    const [year, month, day] = String(value).split('-').map(Number)
    const date = new Date(year, month - 1, day)
    if (!Number.isFinite(date.getTime())) return String(value)
    return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
  }
  return formatDateTime(value).replace(/,.+$/, '')
}
export const asset = path => {
  if (path === '/santa-motors-logo.png' || path === '/motorhouse-mark.png') path = '/santa-motors-transparent.png'
  if (!path) return import.meta.env.BASE_URL + 'cars/hero.jpg'
  if (/^https?:\/\//i.test(path)) return path
  if (path.startsWith('/api/')) return backend + path
  return import.meta.env.BASE_URL + path.replace(/^\//, '')
}
export const vehicleName = record => record ? [record.year, record.make, record.model].join(' ') : ''

export async function downloadDocument(type, id, format = 'pdf') {
  if (useSupabase) return supabaseDownloadDocument(type, id, format)
  const response = await fetch(backend + '/api/staff/documents/' + type + '/' + id + '?format=' + encodeURIComponent(format), { credentials: 'same-origin' })
  if (!response.ok) throw new Error('Unable to download document')
  return response.blob()
}

export async function exportReport(format, filters) {
  if (useSupabase) return supabaseExportReport(format, filters)
  const query = new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), format }).toString()
  window.location.href = backend + '/api/staff/reports?' + query
}

export function watchUpdates(path, refresh, onError) {
  if (useSupabase) return watchSupabase(path === '/staff/updates' ? 'staff' : 'catalogue', refresh, onError)
  const controller = new AbortController()
  const { signal } = controller
  let retry
  async function watch() {
    let revision = ''
    while (!signal.aborted) {
      try {
        const next = await api(path + '?since=' + revision, { signal })
        if (next.revision !== revision) {
          await refresh()
          revision = next.revision
        }
      } catch (error) {
        if (signal.aborted) return
        onError?.(error)
        if (error.status === 401 && onError) return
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
