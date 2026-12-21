import React,{useState} from 'react'
import { Plus } from 'lucide-react'
import { api } from './api'
import { hrefFor } from './routes'
import { Brand,Notice } from './main'
import { HeroGallery } from './gallery'

const emptyStates = {
  vehicles:['No vehicles in stock','Add a vehicle with details and photos, or approve a seller submission.','Add first vehicle'],
  leads:['No buyer enquiries yet','Website enquiries appear here. You can also add a buyer lead.','Add first lead'],
  customers:['No customers yet','Buyer enquiries create or link customer profiles. You can also add a customer directly.','Add first customer'],
  interactions:['No interactions recorded','Log a conversation against a customer or buyer lead.','Log first interaction'],
  deals:['No quotes or deals yet','Choose a customer and a vehicle to prepare a quote.','Create quote'],
  payments:['No payments recorded','Reserve or finalise a deal before recording its first payment.','Record first payment'],
  instalments:['No instalments scheduled','Open an instalment deal to set up its payment schedule.','Schedule instalment'],
  suppliers:['No suppliers yet','Add a supplier or auction to track where vehicles come from.','Add first supplier'],
  orders:['No purchase orders yet','Create a purchase order when you source stock from a supplier.','Create purchase order'],
  expenses:['No expenses recorded','Record a vehicle cost or general business expense.','Record first expense'],
  'seller-requests':['No seller submissions yet','Valuation and consignment requests from the public form will appear here.','View submission form'],
}

export function EmptyModule({active,canAdd,onAdd,data,role}){
  const [heading,copy,action]=emptyStates[active]
  const dependencies={
    deals:!data.customers?.length ? ['Customers','/admin/customers'] : !data.vehicles?.some(vehicle=>vehicle.status==='available') && ['Showroom',role==='sales'?'/showroom':'/admin/vehicles'],
    payments:!data.deals?.some(deal=>['reserved','sold'].includes(deal.stage)) && ['Sales & quotes','/admin/deals'],
    instalments:!data.deals?.some(deal=>deal.payment_type==='instalment'&&['reserved','sold'].includes(deal.stage)) && ['Sales & quotes','/admin/deals'],
    orders:!data.suppliers?.length && ['Suppliers','/admin/suppliers'],
  }
  const dependency=dependencies[active]
  const readOnlyShowroom=active==='vehicles'&&!canAdd
  return <section className="staff-panel guided-empty"><h2>{heading}</h2><p>{readOnlyShowroom?'An owner or manager can add vehicles or approve a seller submission.':copy}</p>
    {active==='seller-requests' ? <a className="button dark" href={hrefFor('/contact')+'#list-your-car'}>{action}</a> :
      canAdd && (dependency ? <a className="button dark" href={hrefFor(dependency[1])}>Open {dependency[0]}</a> :
        <button className="button dark" onClick={onAdd}><Plus size={17}/>{action}</button>)}
  </section>
}

export function FirstPassword({brand,done,deferred}){
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  async function change(event){
    event.preventDefault()
    const {current,password,confirm}=Object.fromEntries(new FormData(event.currentTarget))
    if(password!==confirm){setError('The new passwords do not match.');return}
    setPending(true);setError('')
    try{await api('/staff/password',{method:'POST',body:{current,password}});done()}
    catch(failure){setError(failure.message)}
    finally{setPending(false)}
  }
  async function skip(){
    setPending(true);setError('')
    try{deferred(await api('/staff/password/defer',{method:'POST'}))}
    catch(failure){setError(failure.message)}
    finally{setPending(false)}
  }
  return <main className="login-page">
    <div className="login-visual"><HeroGallery section="staff" priority/><Brand brand={brand} light/><div><h1>Dealership staff portal</h1></div></div>
    <div className="login-content"><form onSubmit={change}>
      <h2>Set your staff password</h2><p>Replace your temporary password, then sign in again.</p>
      <p className="field-hint">If you skip for now, this reminder will appear each time you sign in until you change your password.</p>
      <label>Temporary password<input type="password" name="current" autoComplete="current-password" required/></label>
      <label>New password<input type="password" name="password" minLength="16" maxLength="72" autoComplete="new-password" required/></label>
      <label>Confirm new password<input type="password" name="confirm" minLength="16" maxLength="72" autoComplete="new-password" required/></label>
      <Notice error>{error}</Notice><button className="button dark" disabled={pending}>{pending?'Saving.':'Set password'}</button>
      <button type="button" className="button outline" disabled={pending} onClick={skip}>Skip for now</button>
      <button type="button" className="button outline" disabled={pending} onClick={async()=>{try{await api('/staff/logout',{method:'POST'});done()}catch(failure){setError(failure.message)}}}>Sign out</button>
    </form></div>
  </main>
}
