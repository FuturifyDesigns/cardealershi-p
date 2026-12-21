import { publicSupabase, supabase, storagePublicUrl, supabaseUrl } from './supabase'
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
  const { data, error: staffError } = await supabase.from('staff').select('id,email,name,role,active,must_change_password').eq('auth_user_id', user.id).eq('active', true).maybeSingle()
  if (staffError) fail(staffError.message, 500)
  if (!data) fail('Sign in required', 401)
  let password_deferred=false
  if(data.must_change_password){
    const { data: deferred, error } = await supabase.rpc('temporary_password_deferred')
    if(error)fail('Unable to check the password reminder',500)
    password_deferred=deferred===true
  }
  return { ...data, password_deferred, pollUpdates: true }
}

async function brandSettings(client = supabase) {
  const { data, error } = await client.from('settings').select('value').eq('key', 'brand').maybeSingle()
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
    publicSupabase.from('vehicles').select('id,make,model,year,mileage,trim,transmission,fuel,colour,condition,status,price,description,financing,photos,body_type,drivetrain,service_history').in('status', ['available','reserved']).order('id', { ascending: false }),
    brandSettings(publicSupabase),
  ])
  if (error) fail(error.message, 500)
  return {
    vehicles: (vehicles || []).map(row => ({ ...row, photos: asPhotos(row.photos) })).filter(vehicle=>vehicle.photos.some(Boolean)),
    brand: withBrandDefaults(brand),
    demo: false,
    pollUpdates: true,
  }
}

async function publicRequest(body) {
  if (!(body instanceof FormData)) fail('Invalid request')
  const response = await fetch(`${supabaseUrl}/functions/v1/public-request`, {
    method: 'POST',
    headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    body,
  })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) fail(json.error || 'Unable to submit request', response.status)
  return json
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
  const staff = await currentStaff()
  const tables = staff.role === 'sales'
    ? ['leads','customers','interactions','deals','payments','instalments']
    : staff.role === 'accountant'
      ? ['customers','deals','payments','instalments','suppliers','orders','expenses']
      : ['leads','customers','interactions','deals','payments','instalments','suppliers','orders','expenses']
  const result = {}
  const records = Promise.all(tables.map(async table => {
    const { data, error } = await supabase.from(table).select('*').order('id', { ascending: false })
    if (error) fail(error.message,500)
    result[table] = (data || []).map(row => row.photos != null ? { ...row, photos: asPhotos(row.photos) } : row)
  }))
  const [vehicleResponse,team,brand,documentFormats] = await Promise.all([
    staffOffice('/staff-vehicles'),
    supabase.from('staff').select('id,name,role,email,active').order('name'),
    brandSettings().then(withBrandDefaults),exportFormats(),records,
  ])
  if (!vehicleResponse.ok) fail('Unable to load showroom records',vehicleResponse.status)
  result.vehicles = (await vehicleResponse.json()).map(vehicle=>({...vehicle,photos:asPhotos(vehicle.photos)}))
  const privatePrefix='seller-submissions/'
  const privatePaths=[...new Set((result.leads||[]).flatMap(lead=>lead.photos||[]).filter(path=>path.startsWith(privatePrefix)))]
  if(privatePaths.length){
    const {data}=await supabase.storage.from('seller-submissions').createSignedUrls(privatePaths.map(path=>path.slice(privatePrefix.length)),900)
    const links=new Map((data||[]).map(item=>[privatePrefix+item.path,item.signedUrl]))
    for(const lead of result.leads){
      if(lead.photos?.length)lead.photoLinks=lead.photos.map(path=>path.startsWith(privatePrefix)?links.get(path)||null:path)
    }
  }
  if(team.error)fail(team.error.message,500)
  result.team = team.data || []
  result.staff = staff
  result.brand = brand
  result.documentFormats = documentFormats
  result.smtpReady = false
  return result
}

async function reminders() {
  const response = await staffOffice('/reminders')
  if(!response.ok) fail('Unable to load reminders',response.status)
  return response.json()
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
  const staff=await currentStaff()
  if (!(body instanceof FormData)) fail('Upload image files only')
  const files = body.getAll('files').filter(item => item instanceof File && item.size)
  if (!files.length) fail('Upload image files only')
  const folder = body.get('folder') === 'brand' ? 'brand' : 'showroom'
  if (!(folder === 'brand' ? staff.role === 'owner' : ['owner','manager'].includes(staff.role))) fail('Your role cannot upload these photos',403)
  return { photos: await uploadFiles(files, folder) }
}

async function reviewSeller(id, body) {
  const response = await staffOffice('/review-seller', {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:Number(id),...body}),
  })
  const result=await response.json().catch(()=>({}))
  if(!response.ok) fail(result.error||'Unable to review this submission',response.status)
  return result
}

async function convertLead(id) {
  const response=await staffOffice('/link-customer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:Number(id)})})
  const result=await response.json().catch(()=>({}))
  if(!response.ok) fail(result.error||'Unable to link the customer',response.status)
  return result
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

async function deleteRecord(table, id) {
  await currentStaff()
  const response = await staffOffice('/delete-record', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ table, id: Number(id) }),
  })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) fail(json.error || 'Unable to delete record', response.status)
  return json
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
    whatsapp: body.whatsapp || '',
    hours: body.hours || '',
    map_location: body.map_location || '',
    company_line: body.company_line || '',
  })
  const { error } = await supabase.from('settings').upsert({ key: 'brand', value })
  if (error) fail(error.message, 400)
  return { ok: true }
}

async function changePassword(body) {
  const response=await staffOffice('/change-password',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  })
  const result=await response.json().catch(()=>({}))
  if(!response.ok) fail(result.error||'Unable to change your password',response.status)
  if(result.temporary) await supabase.auth.signOut({scope:'local'})
  return { ok: true, temporary: result.temporary }
}

async function teamUpdate(route, body) {
  const response = await staffOffice(route, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
  })
  const result = await response.json().catch(()=>({}))
  if(!response.ok) fail(result.error || 'Unable to update the staff account', response.status)
  return result
}
const createTeam = body => teamUpdate('/create-staff',body)
const patchTeam = (id,body) => teamUpdate('/update-staff',{...body,id:Number(id)})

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
  if (path === '/requests' && method === 'POST') return publicRequest(body)
  if (path === '/login' && method === 'POST') return login(body)
  if (path === '/staff/me' && method === 'GET') return currentStaff()
  if (path === '/staff/logout' && method === 'POST') return logout()
  if (path === '/staff/workspace' && method === 'GET') return workspace()
  if (path === '/staff/reminders' && method === 'GET') return reminders()
  if (path === '/staff/photos' && method === 'POST') return uploadStaffPhotos(body)
  if (path === '/staff/brand' && method === 'PUT') return updateBrand(body)
  if (path === '/staff/password' && method === 'POST') return changePassword(body)
  if (path === '/staff/password/defer' && method === 'POST') {
    const { error } = await supabase.rpc('defer_temporary_password')
    if (error) fail('Unable to skip the password reminder for this sign-in',403)
    return currentStaff()
  }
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
    if (method === 'DELETE' && id) return deleteRecord(table, id)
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
  fail('Endpoint not found', 404)
}

export function watchSupabase(scope, refresh, onError) {
  const client = scope === 'catalogue' ? publicSupabase : supabase
  const controller = new AbortController()
  const { signal } = controller
  let revision
  let pushedRevision
  let lastRefresh = 0
  let checking = false
  let queued = false

  async function check() {
    if (signal.aborted || document.hidden) return
    if (checking) { queued = true; return }
    checking = true
    try {
      let nextRevision=pushedRevision
      pushedRevision=undefined
      if(!nextRevision){
        const { data } = await client.from('dealership_revisions').select('revision')
          .eq('scope', scope).abortSignal(signal).maybeSingle()
        nextRevision=data?.revision
      }
      if (signal.aborted) return
      // Poll the existing view if the revision endpoint is unavailable. A
      // missing staff revision also prompts the workspace to check the login.
      if (!nextRevision || nextRevision !== revision || Date.now() - lastRefresh >= 60000) {
        await refresh()
        revision = nextRevision
        lastRefresh = Date.now()
      }
    } catch (error) {
      // Idle tabs and dropped websockets should not surface as workspace failures.
      if (!signal.aborted && !document.hidden && error?.name !== 'AbortError') onError?.(error)
    } finally {
      checking = false
      if (queued) { queued = false; void check() }
    }
  }

  const channel = client.channel('dealership-live-' + scope + '-' + crypto.randomUUID())
    .on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'dealership_revisions', filter: 'scope=eq.' + scope,
    }, event => {
      pushedRevision=event.new?.revision
      void check()
    })
  async function subscribe(){
    if(scope==='staff'){
      const {data:{session}}=await client.auth.getSession()
      if(session)await client.realtime.setAuth(session.access_token)
    }
    if(!signal.aborted)channel.subscribe(status=>{
      if(status==='SUBSCRIBED')void check()
      if(status==='CHANNEL_ERROR' || status==='TIMED_OUT'){
        // Fall back to polling; avoid noisy failures when the tab sits idle.
        void check()
      }
    })
  }
  void subscribe().catch(()=>{ if(!signal.aborted) void check() })
  const timer = setInterval(()=>{ if(!document.hidden) void check() }, 12000)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
  window.addEventListener('focus', check)
  void check()
  return () => {
    controller.abort()
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('online', check)
    window.removeEventListener('focus', check)
    void client.removeChannel(channel)
  }
}
