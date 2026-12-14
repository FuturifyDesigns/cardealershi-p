import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import multer from 'multer'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { once } from 'node:events'
import { all, one, run, insert, update, transaction, audit, digest, random, hashPassword, verifyPassword, settings, today, demo, uploads, saveBackup } from './db.mjs'
import { assert, validate, fields, email, date, choice, isSellerRequest, catalog, visible, permissions } from './fields.mjs'
import { dealSummary, saveRecord, deleteRecord, removeInstalment, removeVehicle, report, reviewSellerRequest,linkBuyerCustomer } from './business.mjs'
import { sendDocumentFile, sendDocument, sendWorkbook, money } from './documents.mjs'
import { refreshReminders, sendEmail, smtpReady } from './reminders.mjs'

const app = express()
const port = Number(process.env.PORT || 4173)
const secure = process.env.COOKIE_SECURE === '1' || process.env.NODE_ENV === 'production'
const cookie = {httpOnly:true,sameSite:'strict',secure,path:'/api'}
const publicPath = resolve('dist')
const subscribers = new Map()
const updates = {catalogue:{revision:random(),waiters:new Set()},staff:{revision:random(),waiters:new Set()}}
const dummyPassword = hashPassword(random())
const testRuntime = process.env.NODE_ENV === 'test'
const limiter = (limit,windowMs) => rateLimit({
  limit: testRuntime ? Math.max(limit,250) : limit,
  windowMs,
  standardHeaders:'draft-8',
  legacyHeaders:false,
  message:{error:'Too many requests. Please try again later.'},
})
const upload = multer({storage:multer.memoryStorage(),limits:{files:8,fileSize:5*1024*1024,fields:16,fieldSize:5000}})
const types = {'jpg':'image/jpeg','png':'image/png','webp':'image/webp'}
if (process.env.TRUST_PROXY) app.set('trust proxy',Number(process.env.TRUST_PROXY))
app.disable('x-powered-by')
app.use(helmet({strictTransportSecurity:secure ? undefined : false,contentSecurityPolicy:{
  directives:{'style-src':["'self'","'unsafe-inline'"],'img-src':["'self'","data:"],'upgrade-insecure-requests':secure ? [] : null},
}}))
app.use('/api',limiter(500,60*1000),express.json({limit:'80kb'}))
app.use('/api',(req,res,next) => {
  res.set('Cache-Control','no-store')
  if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
    const origin = (process.env.PUBLIC_ORIGIN || req.protocol+'://'+req.get('host')).replace(/\/$/,'')
    const supplied = req.get('origin')
    const development = !secure && process.env.DEV_ORIGIN && supplied === process.env.DEV_ORIGIN
    assert((!supplied && req.get('sec-fetch-site') !== 'cross-site') || supplied === origin || development,'Request origin is not allowed',403)
  }
  next()
})

function event(name) {
  for (const channel of name === 'catalogue' ? [updates.catalogue,updates.staff] : [updates.staff]) {
    channel.revision = random()
    for (const notify of channel.waiters) notify()
  }
  for (const [response,authenticated] of subscribers) if (name === 'catalogue' || authenticated) response.write('event: '+name+'\ndata: {}\n\n')
}

function waitForUpdate(channel,req,res) {
  if (req.query.since !== channel.revision) return res.json({revision:channel.revision})
  if (channel.waiters.size >= 150) return res.status(503).json({error:'Update service is busy'})
  function finish() {
    release()
    res.json({revision:channel.revision})
  }
  function release() {
    clearTimeout(timer)
    channel.waiters.delete(finish)
  }
  const timer = setTimeout(finish,20000)
  channel.waiters.add(finish)
  res.on('close',release)
}

function findSession(req) {
  const value = req.get('cookie')?.match(/(?:^|;\s*)dealer_session=([a-f0-9]{64})(?:;|$)/)?.[1]
  return value ? digest(value) : null
}
function loginRequired(req,res,next) {
  req.session = findSession(req)
  req.staff = req.session && one('SELECT s.id,s.email,s.name,s.role,s.active,s.must_change_password,a.password_deferred FROM sessions a JOIN staff s ON s.id=a.staff_id WHERE a.token=? AND a.expires>? AND s.active=1',req.session,Date.now())
  assert(req.staff,'Sign in to continue',401)
  next()
}
function requireWorkspace(req,res,next){
  assert(!req.staff.must_change_password || req.staff.password_deferred,'Change your temporary password or skip for this sign-in',403)
  next()
}
const allow = (...accepted) => (req,res,next) => {
  assert(accepted.includes(req.staff.role),'Your role does not have access',403)
  next()
}
const idOf = req => {
  const id = Number(req.params.id)
  assert(Number.isSafeInteger(id) && id > 0,'Record not found',404)
  return id
}
const publicBrand = () => {
  const values=settings()
  return Object.fromEntries(['name','location','email','phone','logo','whatsapp','facebook','tiktok','hours','map_location','company_line'].map(key=>[key,values[key]]))
}
const managedRoles = ['accountant','sales']
const listStaff = () => all('SELECT id,name,email,role,active,created_at FROM staff ORDER BY name')
const mediaFilename = /^[a-f0-9]{64}\.(jpg|webp|png)$/
function storePhotos(files) {
  return files.map(file => {
    const bytes = file.buffer
    const png = bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a'
    const jpg = bytes.subarray(0,3).toString('hex') === 'ffd8ff'
    const webp = bytes.subarray(0,4).toString() === 'RIFF' && bytes.subarray(8,12).toString() === 'WEBP'
    assert(png || jpg || webp,'Only JPEG, PNG and WebP photos are accepted')
    const filename = digest(bytes)+'.'+(png ? 'png' : jpg ? 'jpg' : 'webp')
    try { writeFileSync(join(uploads,filename),bytes,{flag:'wx'}) } catch (error) { if (error.code !== 'EEXIST') throw error }
    return '/api/media/'+filename
  })
}

const pollUpdates = process.env.POLL_UPDATES === '1'

app.get('/api/health',(req,res) => res.json({status:'ok',demo}))
app.get('/api/catalogue',(req,res) => res.json({vehicles:catalog(),brand:publicBrand(),demo,pollUpdates}))
app.get('/api/updates',(req,res) => waitForUpdate(updates.catalogue,req,res))
app.get('/api/events',(req,res) => {
  if (subscribers.size >= 150) return res.sendStatus(503)
  res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'})
  res.flushHeaders()
  res.write('event: catalogue\ndata: {}\n\n')
  const session = findSession(req)
  const signedIn = session && one('SELECT token FROM sessions WHERE token=? AND expires>?',session,Date.now())
  subscribers.set(res,Boolean(signedIn))
  const timer = setInterval(() => res.write(': keepalive\n\n'),45000)
  res.on('close',() => { clearInterval(timer); subscribers.delete(res) })
})
app.get('/api/media/:filename',(req,res) => {
  const {filename} = req.params
  assert(mediaFilename.test(filename),'Image not found',404)
  const url = '/api/media/'+filename
  const listed = catalog().some(vehicle => vehicle.photos.includes(url)) || publicBrand().logo === url
  const send = () => {
    res.set('Cache-Control', listed ? 'public, max-age=86400, immutable' : 'private, no-store')
    res.type(types[filename.split('.').at(-1)]).sendFile(join(uploads,filename))
  }
  if (listed) return send()
  return loginRequired(req,res,() => requireWorkspace(req,res,() => {
    const records = visible('leads',req.staff).filter(() => req.staff.role !== 'accountant')
    const accessible = ['owner','manager'].includes(req.staff.role) ||
      records.some(record => JSON.parse(record.photos).includes(url)) ||
      visible('vehicles',req.staff).some(record => JSON.parse(record.photos).includes(url))
    assert(accessible,'Image not found',404)
    send()
  }))
})
app.post('/api/requests',limiter(12,60*60*1000),upload.array('files',8),(req,res) => {
  const input = req.body ?? {}
  assert(!input.website,'Invalid request')
  const sell = isSellerRequest(input.kind)
  const values = validate(fields.leads,{...input,...(sell ? {vehicle_id:null} : {}),photos:[],customer_id:null,assigned_to:null,status:'new',follow_up:null})
  assert(values.email || values.phone,'Provide an email address or telephone number')
  if (sell) assert(values.car_details && req.files?.length,'Enter vehicle details and upload at least one photo')
  else if (values.kind === 'contact') assert(values.message,'Enter a message')
  else assert(values.vehicle_id && catalog(values.vehicle_id).length,'Vehicle is no longer listed',409)
  if (values.kind === 'reservation') assert(catalog(values.vehicle_id)[0].status === 'available','Vehicle is already reserved',409)
  if (['test-drive','reservation'].includes(values.kind)) assert(values.requested_at >= today(),'Choose today or a future date')
  values.photos = JSON.stringify(storePhotos(sell ? req.files : []))
  const id = transaction(() => {
    values.customer_id=linkBuyerCustomer(values)
    const saved = insert('leads',values)
    audit(null,'public request','leads',saved,values.kind)
    return saved
  })
  event('change')
  res.status(201).json({id})
})
app.post('/api/login',limiter(12,15*60*1000),(req,res) => {
  const address = email(req.body.email)
  const user = address && one('SELECT * FROM staff WHERE email=? AND active=1',address)
  const password = typeof req.body.password === 'string' ? req.body.password : ''
  assert(password.length <= 200 && verifyPassword(password,user?.password || dummyPassword) && user,'Invalid email or password',401)
  const token = random()
  run('DELETE FROM sessions WHERE expires<=?',Date.now())
  insert('sessions',{token:digest(token),staff_id:user.id,expires:Date.now()+8*60*60*1000})
  audit(user,'sign in','staff',user.id)
  res.cookie('dealer_session',token,{...cookie,maxAge:8*60*60*1000})
  res.json({id:user.id,email:user.email,name:user.name,role:user.role,must_change_password:user.must_change_password,password_deferred:false,pollUpdates})
})

app.use('/api/staff',loginRequired)
app.get('/api/staff/me',(req,res) => res.json({...req.staff,pollUpdates}))
app.post('/api/staff/logout',(req,res) => {
  run('DELETE FROM sessions WHERE token=?',req.session)
  res.clearCookie('dealer_session',cookie).json({ok:true})
})
app.post('/api/staff/password',limiter(12,60*60*1000),(req,res) => {
  const {current,password} = req.body
  assert(typeof current === 'string' && current.length <= 200 && verifyPassword(current,one('SELECT password FROM staff WHERE id=?',req.staff.id).password),'Current password is incorrect',403)
  assert(typeof password === 'string' && password.length >= 16 && password.length <= 72,'Use a password of 16 to 72 characters')
  assert(password !== current,'Choose a new password different from your current one')
  const temporary=Boolean(req.staff.must_change_password)
  transaction(() => {
    update('staff',req.staff.id,{password:hashPassword(password),must_change_password:0})
    if(temporary)run('DELETE FROM sessions WHERE staff_id=?',req.staff.id)
    else run('DELETE FROM sessions WHERE staff_id=? AND token<>?',req.staff.id,req.session)
    audit(req.staff,'password changed','staff',req.staff.id)
  })
  if(temporary)res.clearCookie('dealer_session',cookie)
  event('change')
  res.json({ok:true,temporary})
})
app.post('/api/staff/password/defer',(req,res) => {
  assert(req.staff.must_change_password,'No temporary password is set',403)
  run('UPDATE sessions SET password_deferred=1 WHERE token=?',req.session)
  res.json({...req.staff,password_deferred:true,pollUpdates})
})
app.use('/api/staff',requireWorkspace)
app.get('/api/staff/updates',(req,res) => waitForUpdate(updates.staff,req,res))
app.get('/api/staff/team',(req,res) => {
  res.json(req.staff.role === 'manager' ? listStaff() : all('SELECT id,name,role FROM staff WHERE active=1 ORDER BY name'))
})
app.post('/api/staff/team',allow('manager'),(req,res) => {
  const {name,role,password} = req.body
  const address = email(req.body.email)
  assert(typeof name === 'string' && name.trim() && name.length<=140 && address,'Enter a name and valid email')
  assert(typeof password === 'string' && password.length >= 12 && password.length <= 200,'Use a password of 12 to 200 characters')
  const id = transaction(() => {
    const saved = insert('staff',{name:name.trim(),email:address,role:choice(...managedRoles)(role),password:hashPassword(password),must_change_password:1})
    audit(req.staff,'create','staff',saved,role)
    return saved
  })
  event('change')
  res.status(201).json({id})
})
app.patch('/api/staff/team/:id',allow('manager'),(req,res) => {
  const id = idOf(req)
  const user = one('SELECT * FROM staff WHERE id=?',id)
  assert(user,'Staff account not found',404)
  assert(managedRoles.includes(user.role),'Only Accountant and Salesperson access can be changed here',403)
  const role = choice(...managedRoles)(req.body.role)
  const {active} = req.body
  assert(active === 0 || active === 1,'Choose an access status')
  transaction(() => {
    update('staff',id,{role,active})
    run('DELETE FROM sessions WHERE staff_id=?',id)
    audit(req.staff,'access changed','staff',id,role+(active ? ' active' : ' disabled'))
  })
  event('change')
  res.json({id})
})
app.put('/api/staff/brand',allow('owner'),(req,res) => {
  transaction(() => {
    for (const key of ['name','location','email','phone','logo','whatsapp','hours','map_location','company_line']) {
      const value = String(req.body[key] ?? '').trim()
      assert(value.length <= 260 && (key !== 'name' || value),'Invalid branding')
      if (key === 'email') email(value)
      if (key === 'logo' && value) assert(value.startsWith('/api/media/') && mediaFilename.test(value.slice(11)),'Upload a valid logo')
      run('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',key,value)
    }
    audit(req.staff,'update','branding',null)
  })
  event('catalogue')
  res.json(publicBrand())
})
app.post('/api/staff/photos',allow('owner','manager'),limiter(40,60*60*1000),upload.array('files',8),(req,res) => {
  assert(req.files.length,'Choose at least one image')
  res.status(201).json({photos:storePhotos(req.files)})
})
app.get('/api/staff/audit',allow('owner','manager'),(req,res) => {
  res.json(all('SELECT a.*,s.name AS staff_name FROM audit a LEFT JOIN staff s ON a.staff_id=s.id ORDER BY a.id DESC LIMIT 500'))
})
app.get('/api/staff/reminders',async (req,res) => {
  const staff = req.staff
  const leads = staff.role === 'accountant' ? [] : visible('leads',staff)
  const schedule = visible('instalments',staff)
  const next = new Date(today()+'T00:00:00Z')
  next.setUTCDate(next.getUTCDate()+3)
  const cutoff = next.toISOString().slice(0,10)
  const reminders = leads.filter(item => item.follow_up && item.follow_up<=cutoff && !['closed','declined'].includes(item.status))
    .map(item => ({entity:'leads',id:item.id,date:item.follow_up,label:'Follow up with '+item.name}))
  for (const id of new Set(schedule.filter(item => item.due_date<=cutoff).map(item => item.deal_id))) {
    for (const item of dealSummary(id).schedule.filter(item => item.remaining && item.due_date<=cutoff)) {
      reminders.push({entity:'instalments',id:item.id,date:item.due_date,label:'Deal #'+id+' · '+money(item.remaining)+' outstanding'})
    }
  }
  res.json(reminders.sort((a,b)=>a.date.localeCompare(b.date)).map(item=>({...item,overdue:item.date<today()})))
})
app.post('/api/staff/seller-requests/:id/review',allow('owner','manager'),(req,res) => {
  const decision = choice('publish','decline')(req.body?.decision)
  const result = reviewSellerRequest(req.staff,idOf(req),decision,req.body?.vehicle)
  if (result.vehicleId) event('catalogue')
  event('change')
  res.status(result.vehicleId ? 201 : 200).json(result)
})

app.post('/api/staff/convert-lead/:id',allow('owner','manager','sales'),(req,res) => {
  const id = idOf(req)
  const lead = visible('leads',req.staff,id)[0]
  assert(lead && !isSellerRequest(lead.kind),'Buyer lead not found',404)
  const customerId = transaction(() => {
    const linked = one('SELECT customer_id FROM leads WHERE id=?',id).customer_id
    if (linked) return linked
    assert(lead.assigned_to && lead.follow_up,'Assign a salesperson and enter a follow-up date first')
    const saved = linkBuyerCustomer(lead)
    update('leads',id,{customer_id:saved})
    audit(req.staff,'link customer','leads',id,'Customer #'+saved)
    return saved
  })
  event('change')
  res.json({id:customerId})
})
app.post('/api/staff/message',allow('owner','manager','sales'),limiter(30,60*60*1000),async (req,res) => {
  const {subject,message} = req.body
  const table = choice('leads','customers')(req.body.table)
  const target = visible(table,req.staff,Number(req.body.id))[0]
  assert(target?.email,'The selected contact does not have an email address')
  assert(typeof subject === 'string' && subject.trim() && subject.length<=160 && !/[\r\n]/.test(subject),'Enter a subject')
  assert(typeof message === 'string' && message.trim() && message.length<=3000,'Enter a message')
  await sendEmail(target.email,subject,message)
  transaction(() => {
    const entry = insert('interactions',{[table === 'leads' ? 'lead_id' : 'customer_id']:target.id,channel:'Email',notes:subject+'\n'+message,staff_id:req.staff.id})
    audit(req.staff,'email sent','interactions',entry)
  })
  res.json({ok:true})
})
app.get('/api/staff/reports',allow('owner','manager','accountant'),async (req,res) => {
  const {from,to,vehicle,salesperson,supplier,format} = req.query
  const filters = {from:date(from),to:date(to),vehicle:Number(vehicle)||null,salesperson:Number(salesperson)||null,supplier:Number(supplier)||null}
  assert(!filters.from || !filters.to || filters.from<=filters.to,'The end date must follow the start date')
  const data = report(filters)
  if (format === 'xlsx') return sendWorkbook(res,data)
  if (format === 'pdf' || format === 'docx') return sendDocumentFile(res,'Dealership report','REPORT-'+today(),[
    ['Sale date range',(filters.from || 'Start')+' to '+(filters.to || 'Today')],
    ['Sales revenue',money(data.totals.revenue)],['Acquisition cost',money(data.totals.acquisition)],
    ['Vehicle expenses',money(data.totals.vehicleExpenses)],['Vehicle profit',money(data.totals.profit)],['Overhead',money(data.totals.overhead)],
    ['Net after overhead',money(data.totals.net)],
    ...data.rows.map(row => [row.sold_at+' · '+row.vehicle,row.salesperson+' | '+row.supplier+' | Sale '+money(row.revenue)+' | Profit '+money(row.profit)]),
    ...data.stock.map(row => ['Current stock · '+row.status,row.count]),
    ...data.movement.map(row => [row.month+' stock movement · '+row.status,row.count]),
    ...data.engagement.map(row => ['Enquiries · '+row.kind+' · '+row.status,row.count]),
    ...data.interactionActivity.map(row => [row.month+' customer interactions',row.count]),
  ],format)
  res.json(data)
})
app.get('/api/staff/documents/:type/:id',(req,res) => sendDocument(res,req.staff,req.params.type,idOf(req),req.query.format || 'pdf'))
app.get('/api/staff/summary/:id',(req,res) => {
  const id = idOf(req)
  assert(visible('deals',req.staff,id).length,'Deal not found',404)
  res.json(dealSummary(id))
})
app.get('/api/staff/workspace',(req,res) => {
  const data = Object.fromEntries(Object.entries(permissions).filter(([,access]) => access[0].split(' ').includes(req.staff.role))
    .map(([table]) => [table,visible(table,req.staff).map(row => row.photos ? {...row,photos:JSON.parse(row.photos)} : row)]))
  res.json({...data,staff:{...req.staff,pollUpdates},team:req.staff.role === 'manager' ? listStaff() : all('SELECT id,name,role FROM staff WHERE active=1 ORDER BY name'),brand:publicBrand(),smtpReady,documentFormats:['pdf','docx']})
})
app.delete('/api/staff/records/instalments/:id',allow('owner','manager','accountant'),(req,res) => {
  removeInstalment(req.staff,idOf(req))
  res.json({ok:true})
})
app.delete('/api/staff/records/vehicles/:id',allow('owner','manager'),(req,res) => {
  const result = removeVehicle(req.staff,idOf(req))
  if (result.catalogue) event('catalogue')
  event('change')
  res.json({ok:true})
})
app.delete('/api/staff/records/:table/:id',(req,res) => {
  deleteRecord(req.staff,req.params.table,idOf(req))
  event('change')
  res.json({ok:true})
})
app.post('/api/staff/records/:table',(req,res) => save(req,res))
app.patch('/api/staff/records/:table/:id',(req,res) => save(req,res,idOf(req)))
function save(req,res,id) {
  const {table} = req.params
  assert(Object.hasOwn(permissions,table) && permissions[table][1].split(' ').includes(req.staff.role),'Your role cannot change this record',403)
  assert(!id || table !== 'payments','Payment records are permanent once saved',409)
  const input = {...req.body}
  if (req.staff.role === 'sales' && table === 'deals') input.salesperson_id = req.staff.id
  if (req.staff.role === 'sales' && ['customers','leads'].includes(table)) input.assigned_to = req.staff.id
  const values = validate(fields[table],input,Boolean(id))
  const saved = saveRecord(table,req.staff,id,values)
  if (saved.catalogue) event('catalogue')
  event('change')
  res.status(id ? 200 : 201).json({id:saved.id})
}

app.use('/api',(req,res) => res.status(404).json({error:'Endpoint not found'}))
app.get(['/staff','/staff/'],(req,res) => res.redirect(302,'/admin'))
app.use(express.static(publicPath,{maxAge:demo ? 0 : '7d',immutable:!demo}))
app.get(/^(?!\/api(?:\/|$)).*/,(req,res,next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next()
  if (!existsSync(join(publicPath,'index.html'))) return res.status(503).send('Build the frontend first with npm run build.')
  res.sendFile(join(publicPath,'index.html'))
})
app.use((error,req,res,next) => {
  if (res.headersSent) return next(error)
  const constraint = /constraint failed/i.test(error.message)
  const status = error.status || (error instanceof multer.MulterError ? 400 : constraint ? 409 : 500)
  if (status>=500) console.error(error.code || error.name, status === 500 ? error.message : '')
  res.status(status).json({error:status === 500 ? 'Server could not complete the request' :
    constraint ? 'This value conflicts with an existing record' : error.message})
})

const server = app.listen(port,process.env.HOST || '127.0.0.1',() => console.log('Motorhouse is running on port '+port))
server.requestTimeout = 30000
const job = operation => operation().catch(error => console.error('Scheduled task:',error.message))
void job(refreshReminders)
const remindersTimer = setInterval(() => void job(refreshReminders),15*60*1000)
if (!demo || process.env.DEMO_BACKUPS === '1') {
  void job(saveBackup)
  setInterval(() => void job(saveBackup),60*60*1000).unref()
}
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => {
  clearInterval(remindersTimer)
  for (const subscriber of subscribers.keys()) subscriber.end()
  for (const channel of Object.values(updates)) for (const notify of channel.waiters) notify()
  server.close()
})
