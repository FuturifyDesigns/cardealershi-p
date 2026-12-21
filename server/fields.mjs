import { one, all } from './db.mjs'

export function assert(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), {status})
}
const string = (max, required = false) => value => {
  assert(value == null || typeof value === 'string','Enter text')
  const result = (value ?? '').trim()
  assert(result.length <= max && (!required || result.length), 'Enter a valid value')
  return result || null
}
const integer = (min, max) => value => {
  const numeric = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))
  assert(numeric && Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= max,'Enter a whole number from '+min+' to '+max)
  return Number(value)
}
export const isSellerRequest = kind => ['valuation','consignment'].includes(kind)
export const cash = (min = 0) => value => {
  assert(/^\d{1,9}(\.\d{1,2})?$/.test(String(value)), 'Enter a valid amount in pula')
  const [whole, fraction = ''] = String(value).split('.')
  const cents = Number(whole)*100 + Number(fraction.padEnd(2,'0'))
  assert(cents >= min, 'Amount must be greater than zero')
  return cents
}
export const choice = (...values) => value => {
  assert(values.includes(value), 'Choose a valid option')
  return value
}
export const email = value => {
  const result = string(254)(value)?.toLowerCase() ?? null
  assert(!result || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result), 'Enter a valid email address')
  return result
}
export const date = value => {
  if (!value) return null
  assert(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Enter a valid date')
  const timestamp = new Date(value)
  assert(Number.isFinite(timestamp.getTime()) && timestamp.toISOString().slice(0,10) === value, 'Enter a valid date')
  return value
}
const requiredDate = value => {
  const result = date(value)
  assert(result,'Enter a date')
  return result
}
const ref = (table, required = false) => value => {
  if (!value && !required) return null
  const id = integer(1,Number.MAX_SAFE_INTEGER)(value)
  const extra = table === 'staff' ? ' AND active=1' : ''
  assert(one('SELECT id FROM '+table+' WHERE id=?'+extra,id), 'Choose an existing record')
  return id
}
export const photos = value => {
  assert(Array.isArray(value) && value.length <= 8, 'Upload up to eight image files')
  assert(value.every(item => typeof item === 'string' && !/^https?:\/\//i.test(item) && !item.includes('://')),
    'Upload image files only. Image links are not allowed')
  assert(value.every(item => /^\/(?:(?:cars|santa)\/[a-z-]+\.jpg|api\/media\/[a-f0-9]{64}\.(jpg|webp|png))$/.test(item)),
    'Upload image files only. Image links are not allowed')
  return JSON.stringify(value)
}
const t = string
export const fields = {
  vehicles: {vin:value => { const result = t(24)(value); return result ? result.toUpperCase() : null }, make:t(70,true), model:t(70,true), trim:t(80),
    year:integer(1900,new Date().getFullYear()+1), mileage:integer(0,3000000), transmission:t(35), fuel:t(35), colour:t(40), body_type:t(40), drivetrain:t(35), service_history:t(3000),
    condition:choice('new','used'), status:choice('available','reserved','sold','incoming','hidden'),
    price:cash(), purchase_price:value => value == null || value === '' ? null : cash()(value), supplier_id:ref('suppliers'), description:t(4000), financing:t(2000), photos},
  suppliers: {name:t(140,true),type:choice('Supplier','Private seller','Trade-in'),email,phone:t(36),notes:t(2000)},
  customers: {name:t(140,true),email,phone:t(36),preferences:t(2000),assigned_to:ref('staff')},
  leads: {kind:choice('enquiry','test-drive','reservation','valuation','consignment','contact'),name:t(140,true),email,phone:t(36),
    message:t(3000),vehicle_id:ref('vehicles'),customer_id:ref('customers'),requested_at:date,car_details:t(1000),
    photos,assigned_to:ref('staff'),status:choice('new','contacted','approved','closed','declined'),follow_up:date},
  interactions: {customer_id:ref('customers'),lead_id:ref('leads'),channel:choice('Email','Phone','WhatsApp','In person','Other'),notes:t(3000,true)},
  deals: {vehicle_id:ref('vehicles',true),customer_id:ref('customers',true),salesperson_id:ref('staff',true),
    agreed:cash(1),stage:choice('quote','negotiating','reserved','sold','cancelled'),payment_type:choice('cash','instalment'),notes:t(4000)},
  instalments: {deal_id:ref('deals',true),due_date:requiredDate,amount:cash(1)},
  payments: {deal_id:ref('deals',true),amount:cash(1),method:choice('Cash','Bank transfer','Card','Mobile money','Other'),
    reference:t(140),kind:choice('deposit','instalment','final','payment')},
  expenses: {vehicle_id:ref('vehicles'),category:choice('Repairs','Transport','Preparation','Marketing','Administration','Other'),
    amount:cash(1),expense_date:requiredDate,notes:t(2000)},
  orders: {supplier_id:ref('suppliers',true),vehicle_id:ref('vehicles'),description:t(2000,true),cost:cash(),
    delivery_date:date,status:choice('draft','ordered','in-transit','received','cancelled'),notes:t(2000)},
}
export function validate(schema, body, partial = false) {
  assert(body && typeof body === 'object' && !Array.isArray(body), 'Invalid form')
  return Object.fromEntries(Object.entries(schema).filter(([key]) => !partial || Object.hasOwn(body,key)).map(([key,parse]) => {
    try { return [key,parse(body[key])] } catch (error) { error.message = key.replaceAll('_',' ') + '. ' + error.message; throw error }
  }))
}
export const permissions = {
  vehicles: ['owner manager accountant sales','owner manager'],
  suppliers: ['owner manager accountant','owner manager'],
  customers: ['owner manager accountant sales','owner manager sales'],
  leads: ['owner manager sales','owner manager sales'],
  interactions: ['owner manager sales','owner manager sales'],
  deals: ['owner manager accountant sales','owner manager sales'],
  instalments: ['owner manager accountant sales','owner manager accountant'],
  payments: ['owner manager accountant sales','owner manager accountant sales'],
  expenses: ['owner manager accountant','owner manager accountant'],
  orders: ['owner manager accountant','owner manager'],
}
export const catalog = id => all(
  "SELECT id,make,model,year,mileage,transmission,fuel,colour,body_type,drivetrain,service_history,trim,condition,status,price,description,financing,photos FROM vehicles WHERE status IN ('available','reserved')"+
  (id ? ' AND id=?' : ' ORDER BY id DESC'), ...(id ? [id] : [])
).map(row => ({...row,photos:JSON.parse(row.photos)})).filter(row=>row.photos.some(Boolean))

export function visible(table, staff, id = null) {
  const scope = {
    customers:'assigned_to=?', leads:'assigned_to=?', deals:'salesperson_id=?',
    instalments:'deal_id IN (SELECT id FROM deals WHERE salesperson_id=?)',
    payments:'deal_id IN (SELECT id FROM deals WHERE salesperson_id=?)',
    interactions:'staff_id=?',
  }[table]
  const conditions = []
  const args = []
  if (id !== null) { conditions.push('id=?'); args.push(id) }
  if (staff.role === 'sales' && scope) { conditions.push(scope); args.push(staff.id) }
  if (table === 'leads' && staff.role === 'sales') conditions.push("kind NOT IN ('valuation','consignment')")
  const selection = table === 'vehicles' && staff.role === 'sales'
    ? 'id,make,model,year,trim,mileage,condition,colour,status,price,photos'
    : '*'
  return all('SELECT '+selection+' FROM '+table+(conditions.length ? ' WHERE '+conditions.join(' AND ') : '')+' ORDER BY id DESC', ...args)
}
