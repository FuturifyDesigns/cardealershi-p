import React,{useEffect,useState} from 'react'
import { Download } from 'lucide-react'
import { api,backend,formatDateTime,pula,title,exportReport } from './api'
import { useSupabase } from './supabase'
import { Notice } from './main'
import { DataTable,find,relatedLabel,StaffVehicle,vehicleForLink } from './staff-record'
import { currency,roles } from './staff-fields'

export function Reports({data}){
  const [filters,setFilters]=useState({})
  const [result,setResult]=useState(null)
  const [error,setError]=useState('')
  const query=new URLSearchParams(Object.entries(filters).filter(([,value])=>value)).toString()
  useEffect(()=>{
    let alive=true
    api('/staff/reports?'+query).then(result=>{if(alive){setResult(result);setError('')}}).catch(error=>{if(alive)setError(error.message)})
    return ()=>{alive=false}
  },[query,data])
  return <><div className="staff-panel"><div className="report-filters">
    {[['from','From'],['to','To']].map(([key,label])=><label key={key}>{label}<input type="date" value={filters[key]||''} onChange={event=>setFilters({...filters,[key]:event.target.value})}/></label>)}
    {[['vehicle','Vehicle','vehicles'],['salesperson','Salesperson','team'],['supplier','Supplier','suppliers']].map(([key,label,table])=><label key={key}>{label}<select value={filters[key]||''} onChange={event=>setFilters({...filters,[key]:event.target.value})}><option value="">All</option>{data[table]?.map(item=><option key={item.id} value={item.id}>{relatedLabel(data,table,item)}</option>)}</select></label>)}
    </div>{filters.vehicle&&find(data,'vehicles',filters.vehicle)&&<StaffVehicle vehicle={find(data,'vehicles',filters.vehicle)}/>}
    <div className="record-actions">{[['pdf','PDF'],['docx','Word'],['xlsx','Excel']].filter(([format])=>format!=='docx'||data.documentFormats?.includes('docx')).map(([format,label])=>
      useSupabase
        ? <button key={format} type="button" className="button outline" onClick={()=>exportReport(format,filters).catch(error=>setError(error.message))}><Download size={16}/> Export {label}</button>
        : <a key={format} className="button outline" download href={backend+'/api/staff/reports?'+query+'&format='+format}><Download size={16}/> Export {label}</a>
    )}</div></div>
    <Notice error>{error}</Notice>{result&&<>
    <div className="metrics">{[['Revenue','revenue'],['Vehicle costs','acquisition'],['Vehicle expenses','vehicleExpenses'],['Vehicle profit','profit'],['Overhead','overhead'],['Net after overhead','net']].map(([label,key])=><div className="metric" key={key}><span>{label}</span><strong>{pula(result.totals[key])}</strong></div>)}</div>
    {[
      ['Sales and actual vehicle profit','rows',[['sold_at','Sale date'],['vehicle','Vehicle'],['salesperson','Salesperson'],['supplier','Supplier'],['revenue','Revenue'],['purchase_price','Purchase cost'],['expenses','Extra costs'],['profit','Profit']]],
      ['Monthly sales','monthly',[['month','Month'],['quantity','Sold'],['revenue','Revenue'],['profit','Profit']]],
      ['Current stock','stock',[['status','Status'],['count','Vehicles']]],
      ['Stock movements','movement',[['month','Month'],['status','Status'],['count','Changes']]],
      ['Customer enquiries','engagement',[['kind','Request'],['status','Status'],['count','Requests']]],
      ['Customer engagement','interactionActivity',[['month','Month'],['count','Interactions']]],
    ].map(([label,key,columns])=><section className="staff-panel report-section" key={key}><h2>{label}</h2><DataTable columns={columns} rows={result[key]} render={(item,key)=>{
      const vehicle=key==='vehicle'&&(find(data,'vehicles',item.vehicle_id)||vehicleForLink(data,'deals',item.id))
      return vehicle?<StaffVehicle vehicle={vehicle}/>:currency.has(key)?pula(item[key]):item[key]
    }}/></section>)}</>}
  </>
}
export function Audit({data}){
  const [rows,setRows]=useState([])
  const [error,setError]=useState('')
  useEffect(()=>{
    let alive=true
    api('/staff/audit').then(rows=>{if(alive){setRows(rows);setError('')}}).catch(error=>{if(alive)setError(error.message)})
    return ()=>{alive=false}
  },[data])
  return <div className="staff-panel"><Notice error>{error}</Notice><DataTable columns={[['created_at','Date and time'],['staff_name','Staff member'],['action','Action'],['entity','Area'],['record_id','Record'],['details','Details']]} rows={rows} render={(item,key)=>key==='created_at'?formatDateTime(item.created_at):item[key]??'—'}/></div>
}
const canManage = person => ['accountant','sales'].includes(person.role)
const assignableRoles = Object.entries(roles).filter(([role])=>role==='accountant' || role==='sales')
export function Team({data,refresh}){
  const [status,setStatus]=useState({})
  const [busy,setBusy]=useState(false)
  async function create(event){
    event.preventDefault()
    const form=event.currentTarget
    setBusy(true);setStatus({})
    try{await api('/staff/team',{method:'POST',body:Object.fromEntries(new FormData(form))});form.reset();await refresh();setStatus({message:'Staff account created.'})}
    catch(error){setStatus({error:error.message})}
    finally{setBusy(false)}
  }
  async function change(person,values){
    setStatus({})
    try{await api('/staff/team/'+person.id,{method:'PATCH',body:{role:person.role,active:person.active,...values}});await refresh();setStatus({message:'Staff access updated.'})}
    catch(error){setStatus({error:error.message})}
  }
  return <><div className="staff-panel"><Notice error>{status.error}</Notice><Notice>{status.message}</Notice>
    <DataTable columns={[['name','Name'],['email','Email'],['role','Role'],['active','Access']]} rows={data.team} render={(person,key)=>{
      if(key==='role' && !canManage(person))return roles[person.role]
      if(key==='role')return <select aria-label={'Role for '+person.name} value={person.role} onChange={event=>change(person,{role:event.target.value})}>{assignableRoles.map(([role,label])=><option key={role} value={role}>{label}</option>)}</select>
      if(key==='active')return person.active?'Active':'Disabled'
      return person[key]
    }} action={person=>canManage(person)&&<button className="text-button" onClick={()=>change(person,{active:person.active?0:1})}>{person.active?'Disable':'Enable'}</button>}/>
  </div><form className="staff-panel settings-form" onSubmit={create}><h2>Create staff account</h2>
    <div className="record-fields"><label>Name<input name="name" required maxLength="140"/></label><label>Email<input name="email" type="email" required/></label>
    <label>Role<select name="role" defaultValue="sales">{assignableRoles.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label>Temporary password<input name="password" type="password" autoComplete="new-password" required minLength="12" maxLength="200"/></label></div>
    <button className="button dark" disabled={busy}>Create staff account</button>
  </form></>
}
const brandFields=['name','location','email','phone','whatsapp','hours','map_location','company_line']
export function SettingsForm({staff,data,refresh,signedOut}){
  const [status,setStatus]=useState({})
  const [busy,setBusy]=useState(false)
  const [brandDraft,setBrandDraft]=useState({})
  async function save(event,type){
    event.preventDefault()
    setStatus({});setBusy(true)
    const form=event.currentTarget
    const input=new FormData(form)
    try{
      if(type==='brand'){
        const file=input.get('file')
        let logo=data.brand.logo
        if(file.size){
          const body=new FormData()
          body.append('files',file)
          logo=(await api('/staff/photos',{method:'POST',body})).photos[0]
        }
        const body=Object.fromEntries(brandFields.map(key=>[key,input.get(key)]))
        await api('/staff/brand',{method:'PUT',body:{...body,logo:input.get('remove_logo')?'':logo}})
        await refresh()
        setBrandDraft({})
      }else{
        const result=await api('/staff/password',{method:'POST',body:Object.fromEntries(input)})
        if(result.temporary){signedOut();return}
        form.reset()
      }
      setStatus({message:type==='brand'?'Branding saved.':'Password changed.'})
    }catch(error){setStatus({error:error.message})}
    finally{setBusy(false)}
  }
  return <><Notice error>{status.error}</Notice><Notice>{status.message}</Notice>
    {staff.role==='owner'&&<form className="staff-panel settings-form" onSubmit={event=>save(event,'brand')}><h2>Dealership branding</h2><div className="record-fields">
      {brandFields.map(key=><label key={key}>{title(key)}<input name={key} type={key==='email'?'email':'text'} value={brandDraft[key]??data.brand[key]??''} onChange={event=>setBrandDraft({...brandDraft,[key]:event.target.value})} required={key==='name'}/></label>)}
      <label>Logo<input type="file" name="file" accept="image/png,image/jpeg"/></label>{data.brand.logo&&<label className="check"><input type="checkbox" name="remove_logo"/> Remove current logo</label>}
      </div><button className="button dark" disabled={busy}>Save branding</button><p className="field-hint">Outgoing email {data.smtpReady?'is configured.':'requires a verified sender mailbox and an email provider configured for the hosted app.'}</p>
    </form>}
    <form className="staff-panel settings-form" onSubmit={event=>save(event,'password')}><h2>Change password</h2><div className="record-fields"><label>Current password<input type="password" name="current" autoComplete="current-password" required/></label><label>New password<input type="password" name="password" autoComplete="new-password" required minLength="16" maxLength="72"/></label></div><button className="button dark" disabled={busy}>Change password</button></form>
  </>
}
