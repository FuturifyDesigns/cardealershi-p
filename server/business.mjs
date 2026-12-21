import { all, one, run, transaction, insert, update, audit, today } from './db.mjs'
import { assert, fields, isSellerRequest, validate, visible } from './fields.mjs'

export function linkBuyerCustomer(lead) {
  if (isSellerRequest(lead.kind)) return null
  const email = lead.email?.trim().toLowerCase()
  const phone = lead.phone?.replace(/\D/g,'')
  const customer = lead.customer_id
    ? one('SELECT * FROM customers WHERE id=?',lead.customer_id)
    : (email && one('SELECT * FROM customers WHERE lower(trim(email))=? ORDER BY id LIMIT 1',email)) ||
      (phone && all('SELECT * FROM customers WHERE phone IS NOT NULL ORDER BY id').find(row=>row.phone.replace(/\D/g,'')===phone))
  if (!customer) return insert('customers',{name:lead.name,email:email||null,phone:lead.phone,assigned_to:lead.assigned_to})
  if (lead.assigned_to) {
    assert(!customer.assigned_to || customer.assigned_to===lead.assigned_to,'This customer is assigned to another salesperson. Reassign the customer first.')
    if (!customer.assigned_to) update('customers',customer.id,{assigned_to:lead.assigned_to})
  }
  return customer.id
}

export function reviewSellerRequest(staff,id,decision,body) {
  assert(['owner','manager'].includes(staff.role),'Only the Owner or Manager can review seller requests',403)
  return transaction(() => {
    const lead = one('SELECT * FROM leads WHERE id=?',id)
    assert(lead && isSellerRequest(lead.kind),'Seller request not found',404)
    assert(!lead.vehicle_id && !['declined','closed'].includes(lead.status),'This request has already been resolved',409)
    if (decision === 'decline') {
      update('leads',id,{status:'declined'})
      audit(staff,'decline seller request','leads',id)
      return {id}
    }
    const vehicle = validate(fields.vehicles,{...body,status:'available'})
    assert(vehicle.price > 0,'Enter a listing price above zero')
    const approvedPhotos = JSON.parse(vehicle.photos)
    const submittedPhotos = new Set(JSON.parse(lead.photos))
    assert(approvedPhotos.length && approvedPhotos.every(photo=>submittedPhotos.has(photo)),'Select at least one photo from this submission')
    const vehicleId = insert('vehicles',vehicle)
    update('leads',id,{status:'approved',vehicle_id:vehicleId})
    audit(staff,'approve seller request','leads',id,'Vehicle #'+vehicleId)
    audit(staff,'publish seller listing','vehicles',vehicleId,'available')
    return {id,vehicleId}
  })
}

export function dealSummary(id) {
  const deal = one('SELECT * FROM deals WHERE id=?',id)
  const payments = all('SELECT * FROM payments WHERE deal_id=? ORDER BY id',id)
  const paid = payments.reduce((sum,payment) => sum+payment.amount,0)
  let applied = paid
  const schedule = all('SELECT * FROM instalments WHERE deal_id=? ORDER BY due_date,id',id).map(item => {
    const settled = Math.min(applied,item.amount)
    applied -= settled
    const remaining = item.amount-settled
    return {...item,paid:settled,remaining,status:remaining === 0 ? 'paid' : item.due_date < today() ? 'overdue' : 'upcoming'}
  })
  return {payments,paid,schedule,balance:deal.agreed-paid,overdue:schedule.reduce((sum,item) => sum+(item.status === 'overdue' ? item.remaining : 0),0)}
}

export function saveRecord(table, staff, id, changes) {
  return transaction(() => {
    const old = id ? visible(table,staff,id)[0] : null
    assert(!id || old,'Record not found',404)
    const next = {...old,...changes}
    if (table === 'leads' && isSellerRequest(next.kind) && (!old || !isSellerRequest(old.kind))) {
      assert(!next.vehicle_id && !['approved','declined'].includes(next.status),'Use the seller review workflow to publish or decline')
    }
    if (table === 'leads' && old && isSellerRequest(old.kind)) {
      assert(next.kind === old.kind && next.vehicle_id === old.vehicle_id,'Use the seller review workflow to link a listing')
      assert(next.status === old.status || !['approved','declined'].includes(next.status),'Use the seller review buttons to approve or decline')
      assert(!['declined','closed'].includes(old.status) || next.status === old.status,'This seller request is closed')
    }
    if (staff.role === 'sales') {
      if (['customers','leads'].includes(table)) changes.assigned_to = staff.id
      if (table === 'deals') {
        changes.salesperson_id = staff.id
        assert(visible('customers',staff,next.customer_id).length,'Choose a customer assigned to you',403)
      }
      if (table === 'payments') assert(visible('deals',staff,next.deal_id).length,'Deal not found',404)
      if (table === 'interactions') {
        assert(!next.customer_id || visible('customers',staff,next.customer_id).length,'Customer not found',404)
        assert(!next.lead_id || visible('leads',staff,next.lead_id).length,'Lead not found',404)
      }
      if (table === 'leads' && next.customer_id) {
        assert(visible('customers',staff,next.customer_id).length,'Customer not found',404)
      }
    }
    if (table === 'leads' && !isSellerRequest(next.kind)) {
      const assigned_to=Object.hasOwn(changes,'assigned_to')?changes.assigned_to:next.assigned_to
      if (!['closed','declined'].includes(next.status)) {
        assert(assigned_to && one("SELECT id FROM staff WHERE id=? AND role='sales' AND active=1",assigned_to),'Assign an active salesperson')
        assert(next.follow_up,'Enter a follow-up date')
      }
      changes.customer_id=linkBuyerCustomer({...next,assigned_to})
    }
    if (table === 'interactions') {
      assert(next.customer_id || next.lead_id,'Choose a lead or customer')
      changes.staff_id = staff.id
    }
    if (table === 'vehicles') {
      const commitment = id && one("SELECT stage FROM deals WHERE vehicle_id=? AND stage IN ('reserved','sold')",id)
      assert(!commitment || !changes.status || changes.status === commitment.stage,'Change availability from the linked deal')
      assert(next.status !== 'sold' || commitment?.stage === 'sold' || old?.status === 'sold','Finalise a sale from Sales & quotes')
      if (['available','reserved'].includes(next.status)) {
        assert(JSON.parse(next.photos || '[]').length,'Upload at least one image file for showroom vehicles')
      }
    }
    if (table === 'payments' || table === 'instalments') {
      const deal = one('SELECT * FROM deals WHERE id=?',next.deal_id)
      assert(deal.stage === 'reserved' || deal.stage === 'sold','Reserve or finalise the deal first')
      if (table === 'payments') {
        assert(next.amount <= dealSummary(deal.id).balance,'Payment exceeds the outstanding balance')
        changes.staff_id = staff.id
      } else {
        assert(deal.payment_type === 'instalment','Select instalments on the deal first')
        const scheduled = one('SELECT coalesce(sum(amount),0) AS total FROM instalments WHERE deal_id=? AND id<>?',deal.id,id || 0).total
        assert(scheduled+next.amount <= deal.agreed,'Schedule would exceed the agreed sale price')
      }
    }
    if (table === 'orders') {
      if (old?.status === 'received') {
        assert(next.status === 'received' && old.vehicle_id === next.vehicle_id && old.cost === next.cost &&
          old.supplier_id === next.supplier_id,'A received order retains its vehicle, acquisition cost and supplier')
      }
      if (next.status === 'received' && next.vehicle_id && old?.status !== 'received') {
        const vehicle = one('SELECT status,photos FROM vehicles WHERE id=?',next.vehicle_id)
        const existing = one("SELECT id FROM orders WHERE id<>? AND vehicle_id=? AND status='received'",id || 0,next.vehicle_id)
        assert(vehicle.status !== 'sold' && !existing,'Vehicle already has a received order or a final sale',409)
        const values = {purchase_price:next.cost,supplier_id:next.supplier_id}
        if (vehicle.status === 'incoming' && JSON.parse(vehicle.photos || '[]').some(Boolean)) values.status = 'available'
        update('vehicles',next.vehicle_id,values)
        audit(staff,'receive purchase','vehicles',next.vehicle_id,values.status ?? null)
      }
    }
    if (table === 'deals') {
      const locked = old && ['sold','cancelled'].includes(old.stage)
      assert(!locked,'Finalised and cancelled deals are read-only')
      const vehicle = one('SELECT * FROM vehicles WHERE id=?',next.vehicle_id)
      const paid = old ? dealSummary(id).paid : 0
      const scheduled = old ? one('SELECT coalesce(sum(amount),0) AS total FROM instalments WHERE deal_id=?',id).total : 0
      assert(!old || old.vehicle_id === next.vehicle_id,'Create a new deal for a different vehicle')
      assert(!paid || old.customer_id === next.customer_id,'A deal with payments must retain its customer')
      assert(next.agreed >= Math.max(paid,scheduled),'Agreed price must cover payments and the instalment schedule')
      assert(!paid || ['reserved','sold'].includes(next.stage),'A deal with payments must remain reserved or be finalised')
      assert(!scheduled || next.payment_type === 'instalment','Remove scheduled instalments before switching to cash')
      if (['reserved','sold'].includes(next.stage)) {
        const conflict = one("SELECT id FROM deals WHERE vehicle_id=? AND id<>? AND stage IN ('reserved','sold')",vehicle.id,id || 0)
        assert(!conflict && ['available','reserved'].includes(vehicle.status),'Vehicle is unavailable',409)
        run('UPDATE vehicles SET status=? WHERE id=?',next.stage,vehicle.id)
        audit(staff,'availability','vehicles',vehicle.id,next.stage)
      } else if (old?.stage === 'reserved') {
        run("UPDATE vehicles SET status='available' WHERE id=?",vehicle.id)
        audit(staff,'availability','vehicles',vehicle.id,'available')
      }
      if (next.stage === 'sold') {
        changes.sold_at = today()
        changes.supplier_id = vehicle.supplier_id
      }
    }
    if (id) update(table,id,changes)
    else id = insert(table,changes)
    audit(staff,old ? 'update' : 'create',table,id,table === 'vehicles' ? next.status : null)
    return {id,catalogue:table === 'vehicles' || table === 'deals' || table === 'orders'}
  })
}

export function removeInstalment(staff,id) {
  transaction(() => {
    assert(one('SELECT id FROM instalments WHERE id=?',id),'Instalment not found',404)
    run('DELETE FROM instalments WHERE id=?',id)
    audit(staff,'remove','instalments',id)
  })
}

export function deleteRecord(staff,table,id) {
  return transaction(() => {
    assert(Object.hasOwn(fields,table) && permissionsWrite(table,staff.role),'Your role cannot change this record',403)
    const deletable = ['interactions','leads','customers','suppliers','expenses','orders','payments','instalments']
    assert(deletable.includes(table),'This record cannot be deleted',403)
    const record = visible(table,staff,id)[0]
    assert(record,'Record not found',404)
    if (table === 'orders') assert(record.status !== 'received','Received purchase orders cannot be deleted',409)
    if (table === 'customers') assert(!one('SELECT id FROM deals WHERE customer_id=? LIMIT 1',id),'Remove or reassign linked sales before deleting this customer',409)
    if (table === 'suppliers') {
      assert(!one('SELECT id FROM vehicles WHERE supplier_id=? LIMIT 1',id),'This supplier is linked to vehicles or purchase orders',409)
      assert(!one('SELECT id FROM orders WHERE supplier_id=? LIMIT 1',id),'This supplier is linked to vehicles or purchase orders',409)
    }
    if (table === 'leads') run('DELETE FROM interactions WHERE lead_id=?',id)
    if (table === 'customers') run('DELETE FROM interactions WHERE customer_id=?',id)
    run('DELETE FROM '+table+' WHERE id=?',id)
    audit(staff,'delete',table,id,record.status ?? record.stage ?? record.channel ?? null)
    return {ok:true}
  })
}

function permissionsWrite(table, role) {
  const access = {
    vehicles:'owner manager',suppliers:'owner manager',customers:'owner manager sales',leads:'owner manager sales',
    interactions:'owner manager sales',deals:'owner manager sales',instalments:'owner manager accountant',
    payments:'owner manager accountant sales',expenses:'owner manager accountant',orders:'owner manager',
  }[table]
  return access?.split(' ').includes(role)
}

export function removeVehicle(staff,id) {
  assert(['owner','manager'].includes(staff.role),'Only the Owner or Manager can delete showroom vehicles',403)
  return transaction(() => {
    const vehicle = one('SELECT * FROM vehicles WHERE id=?',id)
    assert(vehicle,'Vehicle not found',404)
    assert(!['reserved','sold'].includes(vehicle.status),'Reserved or sold vehicles cannot be deleted',409)
    assert(!one("SELECT id FROM deals WHERE vehicle_id=? AND stage IN ('reserved','sold')",id),'Clear the linked sale before deleting this vehicle',409)
    assert(!one("SELECT id FROM orders WHERE vehicle_id=? AND status='received'",id),'A received purchase order is linked to this vehicle',409)
    run("UPDATE deals SET stage='cancelled' WHERE vehicle_id=? AND stage IN ('quote','negotiating')",id)
    run('UPDATE leads SET vehicle_id=NULL WHERE vehicle_id=?',id)
    run("UPDATE orders SET vehicle_id=NULL WHERE vehicle_id=? AND status<>'received'",id)
    run('DELETE FROM expenses WHERE vehicle_id=?',id)
    run('DELETE FROM vehicles WHERE id=?',id)
    audit(staff,'delete','vehicles',id,vehicle.status)
    return {catalogue:true}
  })
}

export function report(filters) {
  const args = []
  const conditions = ["d.stage='sold'"]
  for (const [key,column,comparison] of [
    ['from','d.sold_at','>='],['to','d.sold_at','<='],['vehicle','d.vehicle_id','='],
    ['salesperson','d.salesperson_id','='],['supplier','coalesce(d.supplier_id,v.supplier_id)','='],
  ]) {
    if (filters[key]) { conditions.push(column+comparison+'?'); args.push(filters[key]) }
  }
  const rows = all("SELECT d.id,d.sold_at,c.name AS customer,s.name AS salesperson,coalesce(su.name,'') AS supplier, v.make||' '||v.model AS vehicle,d.agreed AS revenue,v.purchase_price,coalesce((SELECT sum(amount) FROM expenses WHERE vehicle_id=v.id),0) AS expenses FROM deals d JOIN vehicles v ON v.id=d.vehicle_id JOIN customers c ON c.id=d.customer_id JOIN staff s ON s.id=d.salesperson_id LEFT JOIN suppliers su ON su.id=coalesce(d.supplier_id,v.supplier_id) WHERE "+conditions.join(' AND ')+' ORDER BY d.sold_at DESC,d.id DESC',...args)
    .map(row => ({...row,profit:row.revenue-row.purchase_price-row.expenses}))
  const totals = rows.reduce((sum,row) => ({
    revenue:sum.revenue+row.revenue, acquisition:sum.acquisition+row.purchase_price,
    vehicleExpenses:sum.vehicleExpenses+row.expenses, profit:sum.profit+row.profit,
  }),{revenue:0,acquisition:0,vehicleExpenses:0,profit:0})
  const expenseConditions = ['vehicle_id IS NULL']
  const expenseArgs = []
  if (filters.from) { expenseConditions.push('expense_date>=?'); expenseArgs.push(filters.from) }
  if (filters.to) { expenseConditions.push('expense_date<=?'); expenseArgs.push(filters.to) }
  const overhead = filters.vehicle || filters.supplier || filters.salesperson ? 0
    : one('SELECT coalesce(sum(amount),0) AS total FROM expenses WHERE '+expenseConditions.join(' AND '),...expenseArgs).total
  function dimensions(dateColumn, vehicleColumn, salespersonColumn, supplierColumn) {
    const checks = []
    const values = []
    for (const [key,column,comparison] of [
      ['from',dateColumn,'>='],['to',dateColumn,'<='],['vehicle',vehicleColumn,'='],
      ['salesperson',salespersonColumn,'='],['supplier',supplierColumn,'='],
    ]) {
      if (column && filters[key]) { checks.push(column+comparison+'?'); values.push(filters[key]) }
    }
    return [checks.length ? ' AND '+checks.join(' AND ') : '',values]
  }
  const [stockFilter,stockArgs] = dimensions('date(v.created_at)','v.id','d.salesperson_id','v.supplier_id')
  const stock = all("SELECT v.status,count(DISTINCT v.id) AS count FROM vehicles v LEFT JOIN deals d ON d.vehicle_id=v.id WHERE 1=1"+stockFilter+' GROUP BY v.status',...stockArgs)
  const [auditFilter,auditArgs] = dimensions('date(a.created_at)','v.id','d.salesperson_id','v.supplier_id')
  const movement = all("SELECT strftime('%Y-%m',a.created_at) AS month,a.details AS status,count(DISTINCT a.id) AS count FROM audit a JOIN vehicles v ON v.id=a.record_id LEFT JOIN deals d ON d.vehicle_id=v.id WHERE a.entity='vehicles' AND a.details IS NOT NULL"+auditFilter+' GROUP BY 1,2 ORDER BY 1 DESC',...auditArgs)
  const [leadFilter,leadArgs] = dimensions('date(l.created_at)','l.vehicle_id','l.assigned_to','v.supplier_id')
  const engagement = all('SELECT l.kind,l.status,count(*) AS count FROM leads l LEFT JOIN vehicles v ON v.id=l.vehicle_id WHERE 1=1'+leadFilter+' GROUP BY l.kind,l.status',...leadArgs)
  const [activityFilter,activityArgs] = dimensions('date(i.created_at)','v.id','i.staff_id','v.supplier_id')
  const interactionActivity = all("SELECT strftime('%Y-%m',i.created_at) AS month,count(DISTINCT i.id) AS count FROM interactions i LEFT JOIN leads l ON l.id=i.lead_id LEFT JOIN deals d ON d.customer_id=i.customer_id LEFT JOIN vehicles v ON v.id=coalesce(l.vehicle_id,d.vehicle_id) WHERE 1=1"+activityFilter+' GROUP BY 1 ORDER BY 1 DESC',...activityArgs)
  const monthly = Object.values(rows.reduce((months,row) => {
    const month = row.sold_at.slice(0,7)
    const bucket = months[month] ??= {month,quantity:0,revenue:0,profit:0}
    bucket.quantity++
    bucket.revenue += row.revenue
    bucket.profit += row.profit
    return months
  },{}))
  return {rows,monthly,stock,movement,engagement,interactionActivity,totals:{...totals,overhead,net:totals.profit-overhead}}
}
