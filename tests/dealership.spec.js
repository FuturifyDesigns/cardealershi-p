import { test, expect } from '@playwright/test'
import { unzipSync,strFromU8 } from 'fflate'
import { readFileSync } from 'node:fs'

const demoPasswords={
  owner:'Motorhouse!Demo-Owner27',manager:'Motorhouse!Demo-Manager27',
  accountant:'Motorhouse!Demo-Accounts27',sales:'Motorhouse!Demo-Sales27',
}
async function signIn(request,role) {
  const response=await request.post('/api/login',{data:{email:role+'@motorhouse.demo',password:demoPasswords[role]}})
  expect(response.ok(),await response.text()).toBeTruthy()
  return response.json()
}
async function create(request,table,data) {
  const response=await request.post('/api/staff/records/'+table,{data})
  expect(response.status(),await response.text()).toBe(201)
  return (await response.json()).id
}
async function patch(request,table,id,data) {
  const response=await request.patch('/api/staff/records/'+table+'/'+id,{data})
  expect(response.ok(),await response.text()).toBeTruthy()
}
const listing={make:'Toyota',model:'Hilux',vin:'MOTORHOUSEDEMO004',year:2024,mileage:21000,price:200000,purchase_price:140000,
  condition:'used',status:'available',description:'Test vehicle',financing:'Speak with the team',photos:['/cars/hero.jpg']}
const customer={name:'QA Customer',email:'qa@example.com',phone:'71123456',preferences:'Automatic SUV',assigned_to:null}
const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Gaborone',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())

test('mobile catalogue, filters, details, test-drive enquiry and private consignment photos',async({page,request})=>{
  await page.setViewportSize({width:375,height:812})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Find your next drive.'})).toBeVisible()
  await expect(page.getByText('Demo showroom')).toBeVisible()
  await page.getByRole('link',{name:'Browse vehicles'}).click()
  await page.getByRole('combobox',{name:'Make',exact:true}).selectOption('Nissan')
  await expect(page.locator('.vehicle-card')).toHaveCount(1)
  await page.getByRole('link',{name:'Nissan Murano',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Nissan Murano'})).toBeVisible()
  await page.getByRole('button',{name:'Request test drive'}).click()
  const dialog=page.getByRole('dialog')
  await dialog.getByLabel('Full name').fill('Showroom Browser')
  await dialog.getByLabel('Email').fill('browser@example.com')
  await dialog.getByLabel('Preferred date').fill(date)
  await dialog.getByRole('button',{name:'Submit request'}).click()
  await expect(dialog.getByRole('heading',{name:'Request received'})).toBeVisible()
  await dialog.getByRole('button',{name:'Close request'}).click()
  await page.getByRole('button',{name:'Open menu'}).click()
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Sell your car'}).click()
  await page.getByRole('combobox',{name:'What would you like?'}).selectOption('consignment')
  await page.getByLabel('Full name').fill('Consignment Browser')
  await page.getByLabel('Telephone').fill('76123456')
  await page.getByLabel('Vehicle details').fill('2022 Toyota Hilux, 30,000 km, used')
  await page.getByLabel('Vehicle photos').setInputFiles({
    name:'sell.jpg',mimeType:'image/jpeg',buffer:readFileSync('public/cars/hero.jpg'),
  })
  await page.getByRole('button',{name:'Submit request'}).click()
  await expect(page.getByRole('heading',{name:'Request received'})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(errors).toEqual([])
  expect((await request.get('/api/staff/workspace')).status()).toBe(401)
  await signIn(request,'owner')
  const workspace=await (await request.get('/api/staff/workspace')).json()
  const lead=workspace.leads.find(item=>item.kind==='consignment')
  expect(lead.status).toBe('new')
  expect(workspace.leads.some(item=>item.kind==='test-drive')).toBeTruthy()
  expect((await request.get(lead.photos[0])).ok()).toBeTruthy()
  const guest=await page.context().request.get(lead.photos[0])
  expect(guest.status()).toBe(401)
})

test('owner UI creates a staff account and manager scopes sales leads',async({page,request,playwright,baseURL})=>{
  await page.goto('/#/staff')
  await page.getByLabel('Email address').fill('owner@motorhouse.demo')
  await page.getByLabel('Password',{exact:true}).fill(demoPasswords.owner)
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible()
  await page.getByRole('link',{name:'Staff accounts'}).click()
  await page.getByLabel('Name',{exact:true}).fill('New Salesperson')
  await page.getByLabel('Email',{exact:true}).fill('new-sales@example.com')
  await page.getByLabel('Temporary password').fill('TemporarySale!52')
  await page.getByRole('button',{name:'Create staff account',exact:true}).click()
  await expect(page.getByText('Staff account created.')).toBeVisible()

  await signIn(request,'manager')
  const managerData=await (await request.get('/api/staff/workspace')).json()
  const newSeller=managerData.team.find(item=>item.name==='New Salesperson')
  const vehicle = managerData.vehicles[0]
  const requestResult = await request.post('/api/requests',{multipart:{
    kind:'reservation',name:'QA Reservation',email:'reserve@example.com',requested_at:date,vehicle_id:String(vehicle.id),
  }})
  expect(requestResult.status(),await requestResult.text()).toBe(201)
  const lead = await requestResult.json()
  await patch(request,'leads',lead.id,{assigned_to:newSeller.id,follow_up:date})
  const seller=await playwright.request.newContext({baseURL})
  expect((await seller.post('/api/login',{data:{email:'new-sales@example.com',password:'TemporarySale!52'}})).status()).toBe(200)
  const salesData=await (await seller.get('/api/staff/workspace')).json()
  expect(salesData.leads.map(item=>item.id)).toEqual([lead.id])
  expect(salesData.vehicles[0]).not.toHaveProperty('purchase_price')
  expect((await seller.get('/api/staff/reports')).status()).toBe(403)
  expect((await seller.post('/api/staff/team',{data:{name:'Unauthorised'}})).status()).toBe(403)
  const converted=await seller.post('/api/staff/convert-lead/'+lead.id)
  expect(converted.status()).toBe(200)
  const {id}=await converted.json()
  await create(seller,'interactions',{customer_id:id,lead_id:lead.id,channel:'Phone',notes:'Followed up with buyer'})
  expect((await (await seller.get('/api/staff/reminders')).json())[0].id).toBe(lead.id)
  await page.getByRole('row',{name:/New Salesperson/}).getByRole('button',{name:'Disable'}).click()
  await expect(page.getByRole('row',{name:/New Salesperson/}).getByText('Disabled')).toBeVisible()
  expect((await seller.get('/api/staff/me')).status()).toBe(401)
  await seller.dispose()
})

test('purchase receipt, quote, stock sync, deposits, instalments, profit and exports',async({page,request,playwright,baseURL})=>{
  const staff=await signIn(request,'owner')
  const supplierId=await create(request,'suppliers',{name:'Test Auction',type:'Auction'})
  const vehicleId=await create(request,'vehicles',{...listing,status:'incoming',supplier_id:supplierId,photos:[]})
  const orderId=await create(request,'orders',{supplier_id:supplierId,vehicle_id:vehicleId,description:'Vehicle acquisition',cost:145000,delivery_date:date,status:'ordered'})
  await patch(request,'orders',orderId,{status:'received'})
  await create(request,'expenses',{vehicle_id:vehicleId,category:'Transport',amount:5000,expense_date:date})
  const customerId=await create(request,'customers',customer)
  const deal={vehicle_id:vehicleId,customer_id:customerId,salesperson_id:staff.id,agreed:200000,stage:'quote',payment_type:'instalment',notes:'Signed terms to be reviewed'}
  const dealId=await create(request,'deals',deal)
  await page.goto('/#/vehicle/'+vehicleId)
  await expect(page.getByText('Available',{exact:true})).toBeVisible()
  await patch(request,'deals',dealId,{stage:'reserved'})
  await expect(page.getByText('Reserved',{exact:true})).toBeVisible()
  expect((await request.post('/api/staff/records/deals',{data:{...deal,stage:'reserved'}})).status()).toBe(409)
  const accountant=await playwright.request.newContext({baseURL})
  await signIn(accountant,'accountant')
  expect((await accountant.patch('/api/staff/records/vehicles/'+vehicleId,{data:{price:180000}})).status()).toBe(403)
  await create(accountant,'instalments',{deal_id:dealId,due_date:'2020-01-01',amount:100000})
  await create(accountant,'instalments',{deal_id:dealId,due_date:date,amount:100000})
  const paymentId=await create(accountant,'payments',{deal_id:dealId,amount:50000,method:'Bank transfer',kind:'deposit',reference:'TEST-DEP-01'})
  expect((await accountant.post('/api/staff/records/payments',{data:{deal_id:dealId,amount:160000,method:'Cash',kind:'final'}})).status()).toBe(400)
  const summary=await (await accountant.get('/api/staff/summary/'+dealId)).json()
  expect(summary.paid).toBe(5000000)
  expect(summary.balance).toBe(15000000)
  expect(summary.overdue).toBe(5000000)
  await patch(request,'deals',dealId,{stage:'sold'})
  await expect(page.getByRole('heading',{name:'Listing unavailable'})).toBeVisible()
  for (const [type,id] of [['quotation',dealId],['sales-contract',dealId],['statement',dealId],['receipt',paymentId],['purchase-order',orderId]]) {
    const response=await request.get('/api/staff/documents/'+type+'/'+id)
    expect(response.ok(),await response.text().then(text=>text.slice(0,100))).toBeTruthy()
    expect((await response.body()).subarray(0,4).toString()).toBe('%PDF')
  }
  const params='vehicle='+vehicleId+'&supplier='+supplierId+'&salesperson='+staff.id+'&from='+date+'&to='+date
  const report=await (await accountant.get('/api/staff/reports?'+params)).json()
  expect(report.totals).toMatchObject({revenue:20000000,acquisition:14500000,vehicleExpenses:500000,profit:5000000})
  const pdf=await accountant.get('/api/staff/reports?format=pdf')
  expect((await pdf.body()).subarray(0,4).toString()).toBe('%PDF')
  const excel=await accountant.get('/api/staff/reports?format=xlsx&'+params)
  expect(excel.status()).toBe(200)
  const xlsx=unzipSync(new Uint8Array(await excel.body()))
  expect(strFromU8(xlsx['xl/worksheets/sheet2.xml'])).toContain('50000')
  expect(strFromU8(xlsx['xl/workbook.xml'])).toContain('Stock movement')
  const audit=await (await request.get('/api/staff/audit')).json()
  expect(audit.some(item=>item.entity==='vehicles'&&item.record_id===vehicleId&&item.details==='sold')).toBeTruthy()
  await accountant.dispose()
})

test('public screens stay responsive and demo role signs into staff on mobile',async({page,request})=>{
  await page.setViewportSize({width:320,height:740})
  await page.goto('/#/staff')
  await page.getByLabel('Email address').fill('sales@motorhouse.demo')
  await page.getByLabel('Password',{exact:true}).fill(demoPasswords.sales)
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible()
  await page.getByRole('button',{name:'Open staff navigation'}).click()
  const navigation=page.getByRole('navigation',{name:'Staff navigation'})
  await expect(navigation.getByRole('link',{name:'Inventory'})).toBeVisible()
  await expect(navigation.getByRole('link',{name:'Staff accounts'})).toHaveCount(0)
  await navigation.getByRole('link',{name:'Inventory'}).click()
  await expect(page.getByRole('heading',{name:'Inventory'})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button',{name:'Sign out'}).click()
  await expect(page.getByRole('heading',{name:'Staff sign in'})).toBeVisible()
  const publicData=await (await request.get('/api/catalogue')).json()
  expect(publicData.vehicles.every(item=>!Object.hasOwn(item,'vin')&&!Object.hasOwn(item,'purchase_price'))).toBe(true)
})
