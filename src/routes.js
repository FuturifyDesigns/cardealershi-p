const rawBase = import.meta.env.BASE_URL || '/'
export const appBase = rawBase === './' ? '' : rawBase.replace(/\/$/, '')

const listeners = new Set()
let listening = false

export function hrefFor(route = '/') {
  const path = !route || route === '/' ? '/' : route.startsWith('/') ? route : '/'+route
  if (!appBase) return path
  return path === '/' ? appBase+'/' : appBase+path
}

export function currentRoute() {
  if (window.location.hash.startsWith('#/')) {
    const legacy = window.location.hash.slice(1).split('?')[0]
    const next = normalize(legacy)
    history.replaceState(null, '', hrefFor(next))
    return next
  }
  let path = window.location.pathname
  if (appBase && (path === appBase || path.startsWith(appBase+'/'))) path = path.slice(appBase.length) || '/'
  return normalize(path)
}

function normalize(path) {
  const clean = ('/'+(path || '/').replace(/^\/+|\/+$/g,'')).replace(/\/+/g,'/') || '/'
  if (clean === '/staff' || clean.startsWith('/staff/')) {
    return '/admin' + (clean.length > 6 ? clean.slice(6) : '')
  }
  if (clean === '/sell') return '/showroom/list-your-car'
  if (clean === '/sign-in') return '/admin'
  if (clean === '/browse') return '/showroom'
  return clean === '/' ? '/' : clean
}

export function staffSection() {
  const parts = currentRoute().split('/').filter(Boolean)
  return parts[0] === 'admin' ? (parts[1] || 'overview') : 'overview'
}

export function isAdminRoute(route = currentRoute()) {
  return route === '/admin' || route.startsWith('/admin/')
}

function notify() {
  const route = currentRoute()
  for (const listener of [...listeners]) listener(route)
}

function onClick(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = event.target.closest?.('a[href]')
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return
  const href = link.getAttribute('href')
  if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return
  let url
  try { url = new URL(link.href, window.location.origin) } catch { return }
  if (url.origin !== window.location.origin) return
  const inApp = !appBase
    ? true
    : url.pathname === appBase || url.pathname.startsWith(appBase+'/')
  if (!inApp) return
  const routePath = appBase
    ? (url.pathname.slice(appBase.length) || '/')
    : url.pathname
  event.preventDefault()
  const next = hrefFor(normalize(routePath)) + url.search + url.hash
  const current = window.location.pathname + window.location.search + window.location.hash
  if (next !== current) history.pushState(null, '', next)
  notify()
}

function ensureListening() {
  if (listening) return
  listening = true
  window.addEventListener('popstate', notify)
  document.addEventListener('click', onClick)
}

export function onRouteChange(handler) {
  ensureListening()
  listeners.add(handler)
  return () => {
    listeners.delete(handler)
    if (!listeners.size && listening) {
      listening = false
      window.removeEventListener('popstate', notify)
      document.removeEventListener('click', onClick)
    }
  }
}
