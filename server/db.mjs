import { DatabaseSync, backup } from 'node:sqlite'
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { mkdirSync, readFileSync, copyFileSync, readdirSync, rmSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { publicSettings } from '../src/sample.js'

export const demo = process.env.DEMO_MODE === '1'
const demoSecret = process.env.DEMO_ACCESS_SECRET
if (demo && (process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === '1') && (demoSecret?.length ?? 0) < 32) {
  throw new Error('Set a unique DEMO_ACCESS_SECRET of at least 32 characters for a hosted demo.')
}
export const directory = resolve(process.env.DATA_DIR || (demo ? 'data/demo' : 'data/live'))
export const uploads = join(directory, 'uploads')
mkdirSync(uploads, { recursive: true })
export const db = new DatabaseSync(join(directory, 'dealership.sqlite'))
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
export const all = (sql, ...args) => db.prepare(sql).all(...args)
export const one = (sql, ...args) => db.prepare(sql).get(...args)
export const run = (sql, ...args) => db.prepare(sql).run(...args)
const vehicleColumns = new Set(all('PRAGMA table_info(vehicles)').map(column=>column.name))
for(const field of ['body_type','drivetrain','service_history']){
  if(!vehicleColumns.has(field))db.exec('ALTER TABLE vehicles ADD COLUMN '+field+' TEXT')
}
if(!all('PRAGMA table_info(staff)').some(column=>column.name==='must_change_password')){
  db.exec('ALTER TABLE staff ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0 CHECK(must_change_password IN (0,1))')
}
if(!all('PRAGMA table_info(sessions)').some(column=>column.name==='password_deferred')){
  db.exec('ALTER TABLE sessions ADD COLUMN password_deferred INTEGER NOT NULL DEFAULT 0 CHECK(password_deferred IN (0,1))')
}
export const digest = value => createHash('sha256').update(value).digest('hex')
export const random = () => randomBytes(32).toString('hex')

export function transaction(operation) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = operation()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function insert(table, values) {
  const keys = Object.keys(values)
  return Number(run('INSERT INTO '+table+' ('+keys.join(',')+') VALUES ('+keys.map(() => '?').join(',')+')', ...Object.values(values)).lastInsertRowid)
}

export function update(table, id, values) {
  const keys = Object.keys(values)
  if (keys.length) run('UPDATE '+table+' SET '+keys.map(key => key+'=?').join(',')+' WHERE id=?', ...Object.values(values), id)
}

export function hashPassword(value, salt = randomBytes(16).toString('hex')) {
  return salt+':'+scryptSync(String(value), salt, 64).toString('hex')
}

export function verifyPassword(value, saved) {
  const [salt] = saved.split(':')
  return timingSafeEqual(Buffer.from(saved), Buffer.from(hashPassword(value, salt)))
}

export const audit = (staff, action, entity, id, details = null) =>
  insert('audit', { staff_id: staff?.id ?? null, action, entity, record_id: id, details })
export const settings = () => ({ ...publicSettings, ...Object.fromEntries(all('SELECT key,value FROM settings').map(row => [row.key,row.value])) })
export const today = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Gaborone', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())

if (demo && one('SELECT id FROM staff LIMIT 1') && !one("SELECT value FROM settings WHERE key='demo_seeded'")) {
  throw new Error('Demo mode requires a separate demo data directory.')
}
if (!demo && one("SELECT value FROM settings WHERE key='demo_seeded'")) {
  throw new Error('The live server requires a separate live data directory.')
}
if (demo && !one("SELECT value FROM settings WHERE key='demo_seeded'")) {
  transaction(() => {
    for (const [role, name, password] of [
      ['owner','Demo Owner','Motorhouse!Demo-Owner27'],
      ['manager','Demo Manager','Motorhouse!Demo-Manager27'],
      ['accountant','Demo Accountant','Motorhouse!Demo-Accounts27'],
      ['sales','Demo Salesperson','Motorhouse!Demo-Sales27'],
    ]) insert('staff', { role, name, email: role+'@motorhouse.demo', password: hashPassword(demoSecret ? digest(demoSecret+':'+role).slice(0,24) : password) })
    const sampleVehicles = process.env.NODE_ENV==='test' ? JSON.parse(readFileSync(new URL('../tests/fixture-vehicles.json',import.meta.url),'utf8')) : []
    const supplier = sampleVehicles.length ? insert('suppliers', {name:'Test Vehicle Auction',type:'Auction',notes:'Test fixture only'}) : null
    for (const { id, price, photos, ...vehicle } of sampleVehicles) {
      insert('vehicles', {...vehicle, price: price*100, purchase_price: Math.round(price*.82)*100,
        photos: JSON.stringify(photos), vin: 'QASANTAMOTORS'+String(id).padStart(3,'0'), supplier_id: supplier})
    }
    run("INSERT INTO settings VALUES ('demo_seeded','1')")
  })
}

if (demo && process.env.NODE_ENV!=='test') {
  run("UPDATE vehicles SET status='hidden' WHERE upper(vin) IN ('DEMOMOTORHOUSE001','DEMOMOTORHOUSE002','DEMOMOTORHOUSE003') AND status='available'")
}

if (!demo && !one('SELECT id FROM staff LIMIT 1')) {
  const { OWNER_EMAIL, OWNER_PASSWORD } = process.env
  if (!OWNER_EMAIL || !OWNER_PASSWORD || OWNER_PASSWORD.length < 16) {
    throw new Error('Set OWNER_EMAIL and an OWNER_PASSWORD of at least 16 characters before first live startup.')
  }
  insert('staff', { role:'owner', name:process.env.OWNER_NAME || 'Dealership Owner', email:OWNER_EMAIL.trim().toLowerCase(), password:hashPassword(OWNER_PASSWORD) })
}

if (!demo && !one("SELECT id FROM staff WHERE role='manager' AND active=1")) {
  const {MANAGER_EMAIL,MANAGER_PASSWORD,MANAGER_NAME} = process.env
  if (MANAGER_EMAIL || MANAGER_PASSWORD) {
    const email = MANAGER_EMAIL?.trim().toLowerCase()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !MANAGER_PASSWORD || MANAGER_PASSWORD.length < 16) {
      throw new Error('Set MANAGER_EMAIL and a MANAGER_PASSWORD of at least 16 characters to provision the first Manager.')
    }
    insert('staff',{role:'manager',name:MANAGER_NAME?.trim() || 'Dealership Manager',email,password:hashPassword(MANAGER_PASSWORD)})
  }
}

let backupRunning = false
export async function saveBackup() {
  if (backupRunning) return
  backupRunning = true
  try {
    const root = resolve(process.env.BACKUP_DIR || join(directory,'backups'))
    const stamp = new Date().toISOString().slice(0,10)
    const snapshot = join(root,stamp)
    mkdirSync(join(snapshot,'uploads'),{recursive:true})
    await backup(db,join(snapshot,'dealership.sqlite'))
    for (const file of readdirSync(uploads)) copyFileSync(join(uploads,file),join(snapshot,'uploads',file))
    for (const name of readdirSync(root).filter(item => /^\d{4}-\d{2}-\d{2}$/.test(item)).sort().slice(0,-14)) {
      rmSync(join(root,name),{recursive:true,force:true})
    }
  } finally {
    backupRunning = false
  }
}
