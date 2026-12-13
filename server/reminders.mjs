import nodemailer from 'nodemailer'
import { all, run, one, settings, today, demo } from './db.mjs'
import { dealSummary } from './business.mjs'
import { assert } from './fields.mjs'

const smtp = (!demo || process.env.DEMO_ALLOW_EMAIL === '1') && process.env.SMTP_HOST && process.env.SMTP_FROM && nodemailer.createTransport({
  host:process.env.SMTP_HOST, port:Number(process.env.SMTP_PORT || 587), secure:process.env.SMTP_PORT === '465',
  requireTLS:process.env.SMTP_PORT !== '465', connectionTimeout:12000,socketTimeout:20000,
  auth:process.env.SMTP_USER ? {user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD} : undefined,
})
export const smtpReady = Boolean(smtp)
export async function sendEmail(to,subject,text) {
  assert(smtp,'Outbound email has not been configured',503)
  return smtp.sendMail({from:process.env.SMTP_FROM,to,subject,text})
}

let running = false
export async function refreshReminders() {
  if (running) return
  running = true
  try {
    const next = new Date(today()+'T00:00:00Z')
    next.setUTCDate(next.getUTCDate()+3)
    const cutoff = next.toISOString().slice(0,10)
    const active = new Set()
    const remember = (audience,entity,id,date) => {
      active.add([audience,entity,id,date].join('/'))
      run('INSERT OR IGNORE INTO notifications (audience,entity,record_id,reminder_date) VALUES (?,?,?,?)',audience,entity,id,date)
    }
    for (const lead of all("SELECT id,follow_up FROM leads WHERE follow_up<=? AND status IN ('new','contacted','approved')",cutoff)) {
      remember('staff','leads',lead.id,lead.follow_up)
    }
    for (const deal of all("SELECT DISTINCT d.id,c.email,c.name FROM deals d JOIN customers c ON c.id=d.customer_id JOIN instalments i ON i.deal_id=d.id WHERE d.stage IN ('reserved','sold') AND i.due_date<=?",cutoff)) {
      for (const due of dealSummary(deal.id).schedule.filter(item => item.remaining && item.due_date<=cutoff)) {
        remember('staff','instalments',due.id,due.due_date)
        if (!smtpReady || !deal.email) continue
        remember('customer','instalments',due.id,due.due_date)
        const entry = one("SELECT id,delivered_at FROM notifications WHERE audience='customer' AND entity='instalments' AND record_id=? AND reminder_date=?",due.id,due.due_date)
        if (entry.delivered_at) continue
        const brand = settings()
        try {
          await sendEmail(deal.email,brand.name+' instalment reminder','Hello '+deal.name+',\n\nYour instalment due on '+due.due_date+' has BWP '+(due.remaining/100).toFixed(2)+' outstanding. Please contact '+brand.name+' if you need assistance.')
          run('UPDATE notifications SET delivered_at=CURRENT_TIMESTAMP WHERE id=?',entry.id)
        } catch (error) { console.error('Reminder email failed:',error.code || error.name) }
      }
    }
    for (const row of all("SELECT * FROM notifications WHERE audience='staff'")) {
      if (!active.has([row.audience,row.entity,row.record_id,row.reminder_date].join('/'))) {
        run('DELETE FROM notifications WHERE id=?',row.id)
      }
    }
  } finally { running = false }
}
