import PDFDocument from 'pdfkit'
import { workbook } from './workbook.mjs'
import { all, one, settings, today, uploads } from './db.mjs'
import { join } from 'node:path'
import { dealSummary } from './business.mjs'
import { assert, visible } from './fields.mjs'

export const money = value => 'BWP '+(value/100).toLocaleString('en-BW',{minimumFractionDigits:2,maximumFractionDigits:2})
export const roles = ['owner','manager','accountant','sales']

export function sendPdf(response,title,reference,lines) {
  const brand = settings()
  const document = new PDFDocument({size:'A4',margin:50,bufferPages:true,info:{Title:title,Author:brand.name}})
  response.attachment(reference+'.pdf').type('application/pdf')
  document.pipe(response)
  document.rect(0,0,595,124).fill('#17231e')
  const logo = brand.logo?.match(/^\/api\/media\/([a-f0-9]{64}\.(?:png|jpg))$/)
  if (logo) {
    try { document.image(join(uploads,logo[1]),50,26,{fit:[125,26]}) } catch { /* Brand name still prints below. */ }
  }
  document.fillColor('#ffffff').font('Helvetica-Bold').fontSize(21).text(brand.name,50,logo ? 57 : 42)
  document.font('Helvetica').fontSize(10).fillColor('#d9e2d8').text([brand.location,brand.email,brand.phone].filter(Boolean).join('   |   '))
  document.y = 151
  document.fillColor('#17231e').fontSize(24).font('Helvetica-Bold').text(title)
  document.font('Helvetica').fontSize(10).text(reference+'   |   Generated '+today()).moveDown(1.6)
  for (const [label,value] of lines) {
    document.font('Helvetica-Bold').fontSize(10).text(label)
    document.font('Helvetica').fontSize(11).text(String(value ?? '—')).moveDown(.67)
  }
  const pages = document.bufferedPageRange()
  for (let page=pages.start; page<pages.start+pages.count; page++) {
    document.switchToPage(page)
    const bottom = document.page.margins.bottom
    document.page.margins.bottom = 0
    document.fontSize(8).fillColor('#57685f').text(brand.name+'  /  '+reference+'  /  '+(page+1),50,document.page.height-35)
    document.page.margins.bottom = bottom
  }
  document.end()
}

export function sendDocument(response,staff,type,id) {
  if (type === 'purchase-order') {
    assert(visible('orders',staff,id).length && staff.role !== 'sales','Order not found',404)
    const order = one('SELECT o.*,s.name AS supplier,s.email AS email FROM orders o JOIN suppliers s ON s.id=o.supplier_id WHERE o.id=?',id)
    return sendPdf(response,'Purchase order','PO-'+id,[
      ['Supplier',order.supplier],['Supplier email',order.email],['Order status',order.status],
      ['Vehicle or items',order.description],['Cost',money(order.cost)],['Expected delivery',order.delivery_date],['Notes',order.notes],
      ['Approved by','Name and signature ______________________________   Date __________'],
    ])
  }
  assert(['quotation','sales-contract','receipt','statement'].includes(type),'Document not found',404)
  const payment = type === 'receipt' ? visible('payments',staff,id)[0] : null
  assert(type !== 'receipt' || payment,'Payment not found',404)
  const dealId = payment?.deal_id ?? id
  assert(visible('deals',staff,dealId).length,'Deal not found',404)
  const deal = one('SELECT d.*,c.name AS customer,c.email,c.phone,v.make,v.model,v.year,v.vin,v.mileage,v.condition FROM deals d JOIN customers c ON c.id=d.customer_id JOIN vehicles v ON v.id=d.vehicle_id WHERE d.id=?',dealId)
  const {paid,balance,schedule,payments,overdue} = dealSummary(dealId)
  const common = [
    ['Customer',deal.customer],['Contact',[deal.email,deal.phone].filter(Boolean).join('  |  ')],
    ['Vehicle',[deal.year,deal.make,deal.model].join(' ')],['VIN',deal.vin],
  ]
  if (payment) return sendPdf(response,'Payment receipt','REC-'+id,[
    ...common,['Payment date',payment.created_at.slice(0,10)],['Received',money(payment.amount)],['Method',payment.method],
    ['Payment type',payment.kind],['Reference',payment.reference],['Outstanding balance',money(balance)],
  ])
  if (type === 'statement') return sendPdf(response,'Customer payment statement','STM-'+id,[
    ...common,['Agreed amount',money(deal.agreed)],['Total paid',money(paid)],['Outstanding',money(balance)],['Overdue',money(overdue)],
    ...payments.map(p => ['Payment #'+p.id,p.created_at.slice(0,10)+' | '+p.kind+' | '+p.method+' | '+money(p.amount)]),
    ...schedule.map(item => ['Due '+item.due_date,money(item.amount)+' scheduled, '+money(item.remaining)+' outstanding ('+item.status+')']),
  ])
  if (type === 'sales-contract') {
    assert(deal.stage === 'sold','Finalise the sale before generating its contract',409)
    return sendPdf(response,'Vehicle sales contract','SALE-'+id,[
      ...common,['Sale date',deal.sold_at],['Mileage and condition',deal.mileage+' km, '+deal.condition],
      ['Agreed sale price',money(deal.agreed)],['Payment terms',deal.payment_type],['Paid and balance',money(paid)+' paid | '+money(balance)+' outstanding'],
      ['Agreed terms and conditions',deal.notes],...schedule.map(i => ['Scheduled due date',i.due_date+' | '+money(i.amount)]),
      ['Buyer signature','___________________________________________   Date __________'],
      ['Dealership representative','___________________________________________   Date __________'],
    ])
  }
  return sendPdf(response,'Vehicle quotation','QUOTE-'+id,[
    ...common,['Quoted price',money(deal.agreed)],['Payment option',deal.payment_type],['Validity and terms',deal.notes],
    ['Next step','Contact the dealership to confirm availability and accept the quote.'],
  ])
}

export function sendWorkbook(response,data) {
  response.attachment('dealership-report.xlsx').type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  response.send(workbook(data))
}
