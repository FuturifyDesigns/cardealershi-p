import { supabase, storagePublicUrl, supabaseUrl } from './supabase'
import { workbook } from './workbook.js'
import { withBrandDefaults } from './sample'

const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status })
}

const asPhotos = value => {
  if (Array.isArray(value)) return value
  if (typeof value === 'string') {
    try { return JSON.parse(value) } catch { return [] }
  }
  return []
}

async function currentStaff() {
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) fail('Sign in required', 401)
  const { data, error: staffError } = await supabase.from('staff').select('id,email,name,role,active').eq('auth_user_id', user.id).eq('active', true).maybeSingle()
  if (staffError) fail(staffError.message, 500)
  if (!data) fail('Sign in required', 401)
  return { ...data, pollUpdates: true }
}

async function brandSettings() {
  const { data, error } = await supabase.from('settings').select('value').eq('key', 'brand').maybeSingle()
  if (error) fail(error.message, 500)
  const value = data?.value
  if (value && typeof value === 'object') return value
  try { return JSON.parse(value || '{}') } catch { return {} }
}

async function uploadFiles(files, folder) {
  const uploaded = []
  for (const file of files) {
    if (!file?.type?.startsWith('image/')) fail('Upload image files only')
    if (file.size > 5 * 1024 * 1024) fail('Each image must be 5 MB or smaller')
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = `${folder}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from('vehicle-photos').upload(path, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: false,
    })
    if (error) fail(error.message, 500)
    uploaded.push(storagePublicUrl(path))
  }
  return uploaded
}

async function catalogue() {
  const [{ data: vehicles, error }, brand] = await Promise.all([
    supabase.from('vehicles').select('*').eq('status', 'available').order('id', { ascending: false }),
    brandSettings(),
  ])
  if (error) fail(error.message, 500)
  return {
    vehicles: (vehicles || []).map(row => ({ ...row, photos: asPhotos(row.photos) })),
    brand: withBrandDefaults(brand),
    demo: true,
    pollUpdates: true,
  }
}

async function publicRequest(body) {
  if (body instanceof FormData) {
    if (body.get('website')) fail('Invalid request')
    const files = body.getAll('files').filter(item => item instanceof File && item.size)
    const kind = String(body.get('kind') || '')
    const sell = ['valuation', 'consignment'].includes(kind)
    const payload = {
      kind,
      name: String(body.get('name') || '').trim(),
      email: String(body.get('email') || '').trim().toLowerCase() || null,
      phone: String(body.get('phone') || '').trim() || null,
      message: String(body.get('message') || '').trim() || null,
      vehicle_id: body.get('vehicle_id') ? Number(body.get('vehicle_id')) : null,
      requested_at: body.get('requested_at') || null,
      car_details: String(body.get('car_details') || '').trim() || null,
      status: 'new',
      photos: [],
    }
    if (!payload.name) fail('Enter a valid value')
    if (!payload.email && !payload.phone) fail('Provide an email address or telephone number')
    if (sell) {
      if (!payload.car_details || !files.length) fail('Enter vehicle details and upload at least one photo')
      payload.vehicle_id = null
      const response = await fetch(`${supabaseUrl}/functions/v1/public-request`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body,
      })
      const json = await response.json().catch(() => ({}))
      if (!response.ok) fail(json.error || 'Unable to submit request', response.status)
      return json
    }
    if (payload.kind === 'contact' && !payload.message) fail('Enter a message')
    if (!sell && !payload.vehicle_id && payload.kind !== 'contact') fail('Vehicle is no longer listed', 409)
    const { data, error } = await supabase.from('leads').insert(payload).select('id').single()
    if (error) fail(error.message, 400)
    return { id: data.id }
  }
  fail('Invalid request')
}

async function login(body) {
  const email = String(body.email || '').trim().toLowerCase()
  const password = String(body.password || '')
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) fail('Invalid email or password', 401)
  return currentStaff()
}

async function logout() {
  await supabase.auth.signOut()
  return { ok: true }
}

let exportCapabilities
async function exportFormats() {
  if (exportCapabilities && exportCapabilities.expires > Date.now()) return exportCapabilities.formats
  const response = await staffOffice('/export-formats').catch(() => null)
  const result = response?.ok ? await response.json().catch(() => null) : null
  const formats = Array.isArray(result?.formats) ? result.formats : ['pdf']
  exportCapabilities = { formats,expires:Date.now()+45000 }
  return formats
}

async function workspace() {
  await currentStaff()
  const tables = ['vehicles', 'leads', 'customers', 'interactions', 'deals', 'payments', 'instalments', 'suppliers', 'orders', 'expenses']
  const result = Object.fromEntries(tables.map(table => [table, []]))
  for (const table of tables) {
    const { data, error } = await supabase.from(table).select('*').order('id', { ascending: false })
    if (error) continue
    result[table] = (data || []).map(row => row.photos != null ? { ...row, photos: asPhotos(row.photos) } : row)
  }
  const { data: team } = await supabase.from('staff').select('id,name,role,email,active').order('name')
  result.team = team || []
  ;[result.brand,result.documentFormats] = await Promise.all([brandSettings().then(withBrandDefaults),exportFormats()])
  result.smtpReady = false
  return result
}

async function reminders() {
  await currentStaff()
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Gaborone' }).format(new Date())
  const { data, error } = await supabase.from('notifications').select('*').is('delivered_at', null).lte('reminder_date', today).order('reminder_date')
  if (error) return []
  return data || []
}

async function staffOffice(path, options = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) fail('Sign in required', 401)
  const response = await fetch(`${supabaseUrl}/functions/v1/staff-office${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      ...options.headers,
    },
  })
  return response
}

async function saveRecord(table, id, body) {
  await currentStaff()
  const payload = { ...body }
  if (payload.vin) payload.vin = String(payload.vin).toUpperCase()
  const response = await staffOffice('/save-record', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ table, id: id ? Number(id) : null, changes: payload }),
  })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) fail(json.error || 'Unable to save record', response.status)
  return json
}

async function uploadStaffPhotos(body) {
  await currentStaff()
  if (!(body instanceof FormData)) fail('Upload image files only')
  const files = body.getAll('files').filter(item => item instanceof File && item.size)
  if (!files.length) fail('Upload image files only')
  const folder = body.get('folder') === 'brand' ? 'brand' : 'showroom'
  return { photos: await uploadFiles(files, folder) }
}

async function reviewSeller(id, body) {
  await currentStaff()
  const { data, error } = await supabase.rpc('review_seller_request', {
    p_lead_id: Number(id),
    p_decision: body.decision,
    p_vehicle: body.decision === 'publish' ? body.vehicle : null,
  })
  if (error) fail(error.message, 400)
  return data
}

async function convertLead(id) {
  const staff = await currentStaff()
  const { data: lead, error } = await supabase.from('leads').select('*').eq('id', id).single()
  if (error || !lead) fail('Lead not found', 404)
  if (lead.customer_id) return { id: lead.customer_id }
  const { data: customer, error: customerError } = await supabase.from('customers').insert({
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    assigned_to: staff.id,
  }).select('id').single()
  if (customerError) fail(customerError.message, 400)
  await supabase.from('leads').update({ customer_id: customer.id }).eq('id', id)
  return { id: customer.id }
}

async function removeVehicle(id) {
  await currentStaff()
  const { data, error } = await supabase.rpc('remove_dealership_vehicle', { p_id: Number(id) })
  if (error) fail(error.message, 400)
  return data || { ok: true }
}

async function removeInstalment(id) {
  await currentStaff()
  const { data, error } = await supabase.rpc('remove_dealership_instalment', { p_id: Number(id) })
  if (error) fail(error.message, 400)
  return data || { ok: true }
}

async function dealSummary(id) {
  await currentStaff()
  const { data: deal } = await supabase.from('deals').select('*').eq('id', id).single()
  if (!deal) fail('Deal not found', 404)
  const { data: payments } = await supabase.from('payments').select('*').eq('deal_id', id).order('id')
  const { data: instalments } = await supabase.from('instalments').select('*').eq('deal_id', id).order('due_date')
  const paid = (payments || []).reduce((sum, item) => sum + item.amount, 0)
  let applied = paid
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Gaborone' }).format(new Date())
  const schedule = (instalments || []).map(item => {
    const settled = Math.min(applied, item.amount)
    applied -= settled
    const remaining = item.amount - settled
    return {
      ...item,
      paid: settled,
      remaining,
      status: remaining === 0 ? 'paid' : item.due_date < today ? 'overdue' : 'upcoming',
    }
  })
  return {
    payments: payments || [],
    paid,
    schedule,
    balance: deal.agreed - paid,
    overdue: schedule.reduce((sum, item) => sum + (item.status === 'overdue' ? item.remaining : 0), 0),
  }
}

async function updateBrand(body) {
  await currentStaff()
  const current = await brandSettings()
  const value = JSON.stringify({
    ...current,
    name: body.name || 'SANTA MOTORS',
    location: body.location || '',
    email: body.email || '',
    phone: body.phone || '',
    logo: body.logo || '',
  })
  const { error } = await supabase.from('settings').upsert({ key: 'brand', value })
  if (error) fail(error.message, 400)
  return { ok: true }
}

async function changePassword(body) {
  const staff = await currentStaff()
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: staff.email,
    password: String(body.current || ''),
  })
  if (signInError) fail('Current password is incorrect', 403)
  const next = String(body.password || '')
  if (next.length < 12 || next.length > 200) fail('Use a password of 12 to 200 characters')
  const { error } = await supabase.auth.updateUser({ password: next })
  if (error) fail(error.message, 400)
  return { ok: true }
}

async function createTeam(body) {
  await currentStaff()
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) fail('Sign in required', 401)
  const response = await fetch(`${supabaseUrl}/functions/v1/create-staff`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) fail(json.error || 'Unable to create staff account', response.status)
  return json
}

async function patchTeam(id, body) {
  await currentStaff()
  const { error } = await supabase.from('staff').update({
    role: body.role,
    active: body.active,
    name: body.name,
  }).eq('id', id)
  if (error) fail(error.message, 400)
  return { ok: true }
}

async function auditLog() {
  await currentStaff()
  const { data, error } = await supabase.from('audit').select('*').order('id', { ascending: false }).limit(200)
  if (error) fail(error.message, 500)
  return data || []
}

function reportFilters(path) {
  const qs = path.includes('?') ? path.split('?')[1] : ''
  const params = new URLSearchParams(qs)
  const filters = {}
  for (const key of ['from', 'to', 'vehicle', 'salesperson', 'supplier']) {
    const value = params.get(key)
    if (value) filters[key] = value
  }
  return { filters, format: params.get('format') }
}

async function reports(path) {
  await currentStaff()
  const { filters, format } = reportFilters(path)
  if (filters.from && filters.to && filters.from > filters.to) fail('The end date must follow the start date')
  const { data, error } = await supabase.rpc('dealership_report', { p_filters: filters })
  if (error) fail(error.message, 500)
  if (format === 'xlsx') return data
  if (format === 'pdf' || format === 'docx') {
    const query = new URLSearchParams({ ...filters, format }).toString()
    const response = await staffOffice('/reports?' + query)
    if (!response.ok) {
      const json = await response.json().catch(() => ({}))
      fail(json.error || 'Unable to export report', response.status)
    }
    return response.blob()
  }
  return data
}

export async function supabaseDownloadDocument(type, id, format = 'pdf') {
  const response = await staffOffice('/documents/' + type + '/' + id + '?format=' + encodeURIComponent(format))
  if (!response.ok) {
    const json = await response.json().catch(() => ({}))
    fail(json.error || 'Unable to download document', response.status)
  }
  if(format==='docx'&&!response.headers.get('content-type')?.includes('wordprocessingml.document'))fail('Word export is unavailable on the current server',503)
  return response.blob()
}

export async function supabaseExportReport(format, filters, filename) {
  await currentStaff()
  if (format === 'xlsx') {
    const { data, error } = await supabase.rpc('dealership_report', { p_filters: filters })
    if (error) fail(error.message, 500)
    const bytes = workbook(data)
    downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename || 'dealership-report.xlsx')
    return
  }
  const query = new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), format }).toString()
  const response = await staffOffice('/reports?' + query)
  if (!response.ok) {
    const json = await response.json().catch(() => ({}))
    fail(json.error || 'Unable to export report', response.status)
  }
  if(format==='docx'&&!response.headers.get('content-type')?.includes('wordprocessingml.document'))fail('Word export is unavailable on the current server',503)
  downloadBlob(await response.blob(), filename || 'santa-motors-report.' + format)
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),1000)
}

export async function supabaseApi(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const body = options.body

  if (path === '/catalogue' && method === 'GET') return catalogue()
  if (path.startsWith('/updates')) return { revision: String(Date.now()) }
  if (path === '/requests' && method === 'POST') return publicRequest(body)
  if (path === '/login' && method === 'POST') return login(body)
  if (path === '/staff/me' && method === 'GET') return currentStaff()
  if (path === '/staff/logout' && method === 'POST') return logout()
  if (path === '/staff/workspace' && method === 'GET') return workspace()
  if (path === '/staff/reminders' && method === 'GET') return reminders()
  if (path === '/staff/photos' && method === 'POST') return uploadStaffPhotos(body)
  if (path === '/staff/brand' && method === 'PUT') return updateBrand(body)
  if (path === '/staff/password' && method === 'POST') return changePassword(body)
  if (path === '/staff/team' && method === 'POST') return createTeam(body)
  if (path === '/staff/audit' && method === 'GET') return auditLog()
  if (path.startsWith('/staff/reports')) return reports(path)
  if (path.startsWith('/staff/summary/') && method === 'GET') return dealSummary(path.split('/').pop())
  if (path.startsWith('/staff/convert-lead/') && method === 'POST') return convertLead(path.split('/').pop())
  if (path.startsWith('/staff/seller-requests/') && path.endsWith('/review') && method === 'POST') {
    const id = path.split('/')[3]
    return reviewSeller(id, body)
  }
  if (path.startsWith('/staff/team/') && method === 'PATCH') return patchTeam(path.split('/').pop(), body)
  if (path.startsWith('/staff/records/instalments/') && method === 'DELETE') return removeInstalment(path.split('/').pop())
  if (path.startsWith('/staff/records/vehicles/') && method === 'DELETE') return removeVehicle(path.split('/').pop())
  if (path.startsWith('/staff/records/')) {
    const parts = path.split('/').filter(Boolean)
    const table = parts[2]
    const id = parts[3]
    if (method === 'POST') return saveRecord(table, null, body)
    if (method === 'PATCH') return saveRecord(table, id, body)
  }
  if (path === '/staff/message' && method === 'POST') {
    const staff = await currentStaff()
    const { error } = await supabase.from('interactions').insert({
      customer_id: body.customer_id || null,
      lead_id: body.lead_id || null,
      channel: 'Email',
      notes: body.message || body.notes || '',
      staff_id: staff.id,
    })
    if (error) fail(error.message, 400)
    return { ok: true }
  }
  if (path.startsWith('/staff/updates')) return { revision: String(Date.now()) }
  fail('Endpoint not found', 404)
}

export function watchSupabase(refresh) {
  let channel
  try {
    channel = supabase
      .channel('dealership-live-' + Math.random().toString(36).slice(2, 8))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vehicles' }, () => { refresh().catch(() => {}) })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, () => { refresh().catch(() => {}) })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, () => { refresh().catch(() => {}) })
      .subscribe()
  } catch {
    const timer = setInterval(() => { refresh().catch(() => {}) }, 30000)
    return () => clearInterval(timer)
  }
  const timer = setInterval(() => { refresh().catch(() => {}) }, 60000)
  return () => {
    clearInterval(timer)
    if (channel) supabase.removeChannel(channel)
  }
}
