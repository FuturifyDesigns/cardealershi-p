import PDFDocument from 'pdfkit'
import * as docx from 'docx'
import { readFileSync } from 'node:fs'
import { buildWord,documentBrand,drawPdf,WORD_MIME } from '../supabase/functions/staff-office/document-layout.mjs'
import { printLogo } from '../supabase/functions/staff-office/print-logo.mjs'
import { workbook } from './workbook.mjs'
import { all, one, settings, today, uploads } from './db.mjs'
import { join } from 'node:path'
import { dealSummary } from './business.mjs'
import { assert, visible } from './fields.mjs'

export const money = value => 'BWP '+(value/100).toLocaleString('en-BW',{minimumFractionDigits:2,maximumFractionDigits:2})
export const roles = ['owner','manager','accountant','sales']
const reference = (kind,id) => `${kind}-${new Date().getFullYear()}-${String(id).padStart(5,'0')}`

function exportLogo(brand) {
  const custom = brand.logo?.match(/^\/api\/media\/([a-f0-9]{64}\.(?:png|jpg))$/)
  if (custom) {
    try {
      const data = readFileSync(join(uploads,custom[1]))
      const dimensions = new PDFDocument({autoFirstPage:false}).openImage(data)
      const scale = Math.min(156/dimensions.width,88/dimensions.height)
      return {data,type:custom[1].endsWith('.png')?'png':'jpg',transformation:{width:Math.max(1,Math.round(dimensions.width*scale)),height:Math.max(1,Math.round(dimensions.height*scale))}}
    } catch { /* The dealership mark remains available if the upload was removed. */ }
  }
  return printLogo(Buffer)
}

export async function sendDocumentFile(response,title,reference,lines,format='pdf') {
  const brand = documentBrand(settings())
  const logo = exportLogo(brand)
  const payload = {title,reference,lines,brand,generated:today()}
  if (format === 'docx') {
    const word = await buildWord(docx,{...payload,logo})
    return response.attachment(reference+'.docx').type(WORD_MIME).send(word)
  }
  assert(format === 'pdf','Choose PDF or Word',400)
  const document = new PDFDocument({size:'A4',margin:50,bufferPages:true,info:{Title:title,Author:brand.name}})
  response.attachment(reference+'.pdf').type('application/pdf')
  document.pipe(response)
  drawPdf(document,{...payload,logo:logo.data})
  document.end()
}

export function sendDocument(response,staff,type,id,format='pdf') {
  const send = (title,reference,lines) => sendDocumentFile(response,title,reference,lines,format)
  if (type === 'purchase-order') {
    assert(visible('orders',staff,id).length && staff.role !== 'sales','Order not found',404)
    const order = one('SELECT o.*,s.name AS supplier,s.email AS email FROM orders o JOIN suppliers s ON s.id=o.supplier_id WHERE o.id=?',id)
    return send('Purchase order',reference('PO',id),[
      ['Supplier',order.supplier],['Supplier email',order.email],['Order status',order.status],
      ['Vehicle or items',order.description],['Order value',money(order.cost)],['Expected delivery',order.delivery_date],['Notes',order.notes || 'No additional notes'],
      ['Authorisation','Approved by: ______________________________   Date: __________'],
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
  if (payment) return send('Payment receipt',reference('REC',id),[
    ...common,['Payment date',payment.created_at.slice(0,10)],['Received',money(payment.amount)],['Method',payment.method],
    ['Payment type',payment.kind],['Reference',payment.reference],['Outstanding balance',money(balance)],
  ])
  if (type === 'statement') return send('Customer payment statement',reference('STM',id),[
    ...common,['Agreed amount',money(deal.agreed)],['Total paid',money(paid)],['Outstanding',money(balance)],['Overdue',money(overdue)],
    ...payments.map(p => ['Payment #'+p.id,p.created_at.slice(0,10)+' | '+p.kind+' | '+p.method+' | '+money(p.amount)]),
    ...schedule.map(item => ['Due '+item.due_date,money(item.amount)+' scheduled, '+money(item.remaining)+' outstanding ('+item.status+')']),
  ])
  if (type === 'sales-contract') {
    assert(deal.stage === 'sold','Finalise the sale before generating its contract',409)
    return send('Vehicle sales contract',reference('SALE',id),[
      ...common,['Sale date',deal.sold_at],['Mileage and condition',deal.mileage+' km, '+deal.condition],
      ['Agreed sale price',money(deal.agreed)],['Payment terms',deal.payment_type],['Paid and balance',money(paid)+' paid | '+money(balance)+' outstanding'],
      ['Terms and conditions',deal.notes || 'The vehicle is sold subject to the agreed payment terms and dealership verification of the information supplied.'],...schedule.map(i => ['Scheduled due date',i.due_date+' | '+money(i.amount)]),
      ['Buyer signature','___________________________________________   Date __________'],
      ['Dealership representative','___________________________________________   Date __________'],
    ])
  }
  return send('Vehicle quotation',reference('QUOTE',id),[
    ...common,['Quoted price',money(deal.agreed)],['Payment option',deal.payment_type],['Quote validity','Valid for 7 days from the issue date, subject to vehicle availability.'],
    ['Terms and notes',deal.notes || 'Price excludes any separately agreed registration, licensing or finance charges.'],
    ['Next step','Contact Santa Motors to confirm availability, arrange a viewing and accept this quotation.'],
  ])
}

export function sendWorkbook(response,data) {
  response.attachment('dealership-report.xlsx').type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  response.send(workbook(data))
}
