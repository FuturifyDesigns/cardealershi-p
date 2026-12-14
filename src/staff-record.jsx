import React,{useEffect,useRef,useState} from 'react'
import { CarFront,Download,X } from 'lucide-react'
import { api,asset,distance,downloadDocument,pula,title,vehicleName } from './api'
import { Notice } from './main'
import { isSellerRequest,modules,currency } from './staff-fields'

export const find=(data,table,id)=>data[table]?.find(item=>item.id===Number(id))
export function vehicleForLink(data,table,id){
  if(table==='vehicles')return find(data,table,id)
  if(table==='deals'||table==='leads')return find(data,'vehicles',find(data,table,id)?.vehicle_id)
}
export function StaffVehicle({vehicle,submission,stock=false,children}){
  const [failed,setFailed]=useState('')
  const photo=submission?.photoLinks
    ? submission.photoLinks.find(Boolean)
    : (submission?.photos||vehicle?.photos)?.find(path=>!path.startsWith('seller-submissions/'))
  const src=photo ? asset(photo) : ''
  const name=vehicleName(vehicle)||'Submitted vehicle'
  const specs=vehicle && [
    vehicle.trim,vehicle.mileage!=null?distance(vehicle.mileage):'',
    vehicle.condition?title(vehicle.condition):'',vehicle.colour,
  ].filter(Boolean).join(' · ')
  return <div className="staff-vehicle">
    <div className="staff-vehicle-photo">{src&&src!==failed
      ? <img src={src} alt={name+' photo'} loading="lazy" decoding="async" onError={()=>setFailed(src)}/>
      : <CarFront size={22} aria-label="No vehicle photo" role="img"/>}</div>
    <div className="staff-vehicle-copy">
      <strong>{name}</strong>
      {(specs||submission?.car_details)&&<span>{specs||submission.car_details}</span>}
      {!stock&&vehicle&&<span>{[vehicle.status&&title(vehicle.status),vehicle.price!=null&&pula(vehicle.price)].filter(Boolean).join(' · ')}</span>}
      {children}
    </div>
  </div>
}
export function relatedLabel(data,table,item){
  if(!item)return ''
  if(table==='vehicles')return vehicleName(item)
  if(table==='deals')return '#'+item.id+' · '+(find(data,'vehicles',item.vehicle_id)?.model||'Vehicle')+' · '+(find(data,'customers',item.customer_id)?.name||'Customer')
  return item.name||'#'+item.id
}
const labels={assigned_to:'Assigned salesperson',requested_at:'Requested date',car_details:'Submitted vehicle details',agreed:'Agreed price',vin:'VIN',body_type:'Body type',drivetrain:'Drivetrain',service_history:'Service history',purchase_price:'Purchase price (BWP)',price:'Asking price (BWP)',amount:'Amount (BWP)'}
export const fieldLabel=key=>labels[key]||title(key.replace(/_id$/,''))
export function display(data,info,item,key){
  const value=item[key]
  const table=info.fields[key]?.table
  if(table)return value?relatedLabel(data,table,find(data,table,value))||'#'+value:'—'
  if(currency.has(key))return pula(value)
  if(['status','stage','kind','payment_type'].includes(key))return title(value)
  return value??'—'
}
export function recordCell(data,info,item,key){
  const table=info.fields[key]?.table
  const vehicle=vehicleForLink(data,table,item[key])
  if(key==='vehicle_id'&&isSellerRequest(item.kind)&&item.photos?.length){
    return <StaffVehicle vehicle={vehicle} submission={item}/>
  }
  if(vehicle)return <StaffVehicle vehicle={vehicle}>
    {table==='deals'&&<span>Deal #{item[key]}</span>}
    {table==='leads'&&<span>Lead #{item[key]}</span>}
  </StaffVehicle>
  return display(data,info,item,key)
}
export function DataTable({columns,rows,render=(row,key)=>row[key]??'—',action}){
  if(!rows.length)return <p className="empty-row">No records to display.</p>
  return <div className="table-scroll"><table role="table"><thead role="rowgroup"><tr role="row">{columns.map(([key,label])=><th key={key} scope="col" role="columnheader">{label}</th>)}{action&&<th scope="col" role="columnheader">Actions</th>}</tr></thead><tbody role="rowgroup">
    {rows.map((row,index)=><tr key={row.id??index} role="row">{columns.map(([key,label])=><td key={key} role="cell"><span className="table-label" aria-hidden="true">{label}</span><div>{render(row,key)}</div></td>)}{action&&<td className="table-actions" role="cell">{action(row)}</td>}</tr>)}
  </tbody></table></div>
}
function Document({type,id,children,wordEnabled}){
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  async function save(format){
    setBusy(format);setError('')
    try{
      const blob=await downloadDocument(type,id,format)
      const url=URL.createObjectURL(blob)
      const link=document.createElement('a')
      link.href=url
      link.download='santa-motors-'+type+'-'+id+'.'+format
      link.click()
      setTimeout(()=>URL.revokeObjectURL(url),1000)
    }catch(error){setError(error.message)}
    finally{setBusy('')}
  }
  return <div className="document-downloads" role="group" aria-label={children}>
    <span>{children}</span>
    {(wordEnabled ? [['pdf','PDF'],['docx','Word']] : [['pdf','PDF']]).map(([format,label])=><button key={format} type="button" className="button outline document" aria-label={children+' '+label} disabled={Boolean(busy)} onClick={()=>save(format)}><Download size={14}/>{busy===format?'Downloading…':label}</button>)}
    <Notice error>{error}</Notice>
  </div>
}

export function RecordDialog({section,record:initialRecord,staff,data,close,changed,open}){
  const info=modules[section]
  const record=(initialRecord?.id&&find(data,section,initialRecord.id))||initialRecord
  const wordEnabled=data.documentFormats?.includes('docx')
  const dialog=useRef(null)
  const sellerLead=section==='leads' && isSellerRequest(record?.kind)
  const publishDraft=section==='vehicles' && record?.sellerRequest
  const buyerLead=section==='leads' && !isSellerRequest(record?.kind)
  const pendingSellerReview=sellerLead && !record.vehicle_id && !['declined','closed'].includes(record.status)
  const readonly=!info.write.includes(staff.role)||Boolean(record?.id&&(['payments','interactions'].includes(section)||section==='deals'&&['sold','cancelled'].includes(record.stage)))
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [showMessage,setShowMessage]=useState(false)
  const [summary,setSummary]=useState(null)
  const [photoEdit,setPhotoEdit]=useState(null)
  const [files,setFiles]=useState([])
  const [draft,setDraft]=useState({})
  const savedPhotos=record?.photos||[]
  const paths=photoEdit?.paths||savedPhotos
  const liveFields=Object.fromEntries(Object.entries(info.fields)
    .filter(([key])=>!(publishDraft && key==='status') && !(staff.role==='sales'&&['salesperson_id','assigned_to'].includes(key)))
    .map(([key,field])=>{
      const initial=record?.[key]??(field.options?.[0]||'')
      return [key,field.type==='money'&&initial!==''?initial/100:field.type==='photos'?[]:initial]
    }))
  const form={...liveFields,...Object.fromEntries(Object.entries(draft).map(([key,change])=>[key,change.value]))}
  const changedElsewhere=Boolean(record?.id&&(
    Object.entries(draft).some(([key,{base,value}])=>String(liveFields[key])!==String(base)&&String(liveFields[key])!==String(value))
    || (photoEdit&&JSON.stringify(photoEdit.base)!==JSON.stringify(savedPhotos))
  ))
  const routingRequired=buyerLead&&!isSellerRequest(form.kind)&&!['closed','declined'].includes(form.status)
  function setField(key,value){
    setDraft(current=>{
      const next={...current}
      if(String(value)===String(liveFields[key]))delete next[key]
      else next[key]={value,base:current[key]?.base??liveFields[key]}
      return next
    })
  }
  function editPhotos(nextPaths){
    setPhotoEdit(current=>({paths:nextPaths,base:current?.base||savedPhotos}))
  }
  useEffect(()=>{
    dialog.current?.showModal()
  },[section,record?.id])
  useEffect(()=>{
    if(section!=='deals'||!record?.id)return
    let alive=true
    api('/staff/summary/'+record.id).then(result=>{if(alive)setSummary(result)}).catch(error=>{if(alive)setError(error.message)})
    return ()=>{alive=false}
  },[section,record?.id,data])
  async function save(event){
    event.preventDefault()
    if(changedElsewhere){setError('Reopen this record to work with the latest details.');return}
    setError('');setBusy(true)
    try{
      const body=record?.id ? Object.fromEntries(Object.keys(draft).map(key=>[key,form[key]])) : {...form}
      if(section==='vehicles'&&(!record?.id||photoEdit||files.length)){
        body.photos=paths
        if(files.length){
          if(paths.length+files.length>8)throw new Error('Choose up to eight images.')
          const upload=new FormData()
          for(const file of files)upload.append('files',file)
          body.photos=[...paths,...(await api('/staff/photos',{method:'POST',body:upload})).photos]
        }
      }
      if(section==='leads'&&!record?.id)body.photos=[]
      if(record?.id&&!Object.keys(body).length){close();return}
      if(publishDraft){
        if(!paths.length){setError('Select at least one submitted photo.');return}
        await api('/staff/seller-requests/'+publishDraft+'/review',{method:'POST',body:{decision:'publish',vehicle:body}})
        await changed('Seller request approved and vehicle published')
      }else{
        await api('/staff/records/'+section+(record?.id?'/'+record.id:''),{method:record?.id?'PATCH':'POST',body})
        await changed()
      }
    }catch(error){setError(error.message)}
    finally{setBusy(false)}
  }
  async function declineSellerRequest(){
    if(!window.confirm('Decline this seller request?'))return
    setError('');setBusy(true)
    try{
      await api('/staff/seller-requests/'+record.id+'/review',{method:'POST',body:{decision:'decline'}})
      await changed('Seller request declined')
    }catch(error){setError(error.message)}
    finally{setBusy(false)}
  }
  async function remove(){
    if(!window.confirm('Remove this scheduled instalment?'))return
    try{await api('/staff/records/instalments/'+record.id,{method:'DELETE'});await changed('Instalment removed')}
    catch(error){setError(error.message)}
  }
  async function removeVehicle(){
    if(!window.confirm('Delete this vehicle from the showroom? This cannot be undone.'))return
    setError('');setBusy(true)
    try{
      await api('/staff/records/vehicles/'+record.id,{method:'DELETE'})
      await changed('Vehicle deleted from the showroom')
    }catch(error){setError(error.message)}
    finally{setBusy(false)}
  }
  async function contact(event){
    event.preventDefault()
    setError('');setBusy(true)
    const body={...Object.fromEntries(new FormData(event.currentTarget)),table:section,id:record.id}
    try{await api('/staff/message',{method:'POST',body});setShowMessage(false);setMessage('Email sent and logged.')}
    catch(error){setError(error.message)}
    finally{setBusy(false)}
  }
  async function convert(){
    setError('');setBusy(true)
    try{await api('/staff/convert-lead/'+record.id,{method:'POST'});await changed('Customer linked to the lead')}
    catch(error){setError(error.message)}
    finally{setBusy(false)}
  }
  const history=record?.id&&data.interactions?.filter(item=>item[section==='leads'?'lead_id':'customer_id']===record.id)
  const customerDeals=record?.id&&data.deals?.filter(item=>item.customer_id===record.id)
  return <dialog className="record-dialog" ref={dialog} aria-label={info.noun} onCancel={event=>{event.preventDefault();close()}}><div className="dialog-inner">
    <button className="icon-button close-dialog" aria-label="Close record" onClick={close}><X/></button>
    <h2>{publishDraft?'Approve and publish vehicle':record?.id?title(info.noun)+' #'+record.id:'Add '+info.noun}</h2>
    <Notice error>{error}</Notice><Notice>{message}</Notice>
    {changedElsewhere&&!readonly&&<p className="notice" role="status">Someone updated a field you were editing. Reopen this record before saving.</p>}
    {publishDraft&&<div className="notice"><strong>Submitted details</strong><p className="preserve">{record.car_details}</p><span>Only the listing fields and selected photos will appear in the showroom.</span></div>}
    {sellerLead&&<section className="record-actions" aria-label="Seller request review">
      {record.vehicle_id&&<button type="button" className="button outline" onClick={()=>open('vehicles',find(data,'vehicles',record.vehicle_id))}>Open showroom listing</button>}
      {pendingSellerReview&&['owner','manager'].includes(staff.role)&&<>
        <button type="button" className="button dark" onClick={()=>open('vehicles',{sellerRequest:record.id,photos:record.photos,photoLinks:record.photoLinks,car_details:record.car_details})}>Prepare showroom listing</button>
        <button type="button" className="button outline" onClick={declineSellerRequest} disabled={busy}>Decline request</button>
      </>}
    </section>}
    {routingRequired&&(!form.follow_up||staff.role!=='sales'&&!form.assigned_to)&&<p className="notice">Assign a salesperson and enter a follow-up date to work this enquiry.</p>}
    <form className="record-form" onSubmit={save}>
      <div className="record-fields">{Object.entries(info.fields).filter(([key])=>Object.hasOwn(form,key)).map(([key,field])=>{
        const limits = key==='year' ? {min:1900,max:new Date().getFullYear()+1} : key==='mileage' ? {min:0,max:3000000} : field.type==='money' ? {min:(['payments','instalments','expenses','deals'].includes(section) || publishDraft&&key==='price') ? .01 : 0,max:999999999.99} : {}
        const common={id:'field-'+key,name:key,required:field.required || (routingRequired&&['assigned_to','follow_up'].includes(key)),disabled:readonly || (sellerLead && (['kind','vehicle_id'].includes(key) || key==='status'&&['closed','declined'].includes(record.status))),value:form[key],onChange:event=>setField(key,event.target.value)}
        const linkedVehicle=vehicleForLink(data,field.table,form[key])
        const values=field.table?(data[field.table]||[]).filter(item=>key!=='assigned_to'||section!=='leads'||item.role==='sales'&&item.active!==false&&item.active!==0).map(item=>[item.id,relatedLabel(data,field.table,item)]):field.options?.filter(item=>!sellerLead || key!=='status' || item===record.status || !['approved','declined'].includes(item)).map(item=>[item,title(item)])
        if(values&&common.value&&!values.some(([id])=>String(id)===String(common.value)))values.push([common.value,title(common.value)])
        return <div key={key} className={['textarea','photos'].includes(field.type)?'wide':''}><label htmlFor={common.id}>{fieldLabel(key)}</label>
          {field.type==='textarea'?<textarea {...common} rows="3"/>:field.type==='photos'?<>
            <Photos paths={paths} links={record?.photoLinks} originals={record?.photos} remove={readonly?null:index=>editPhotos(paths.filter((_,i)=>i!==index))}/>
            {!readonly&&!publishDraft&&<>
              <input id={common.id} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event=>{setFiles([...event.target.files]);editPhotos(paths)}}/>
              <p className="field-hint">Upload JPEG, PNG or WebP files only. Image links are not accepted.</p>
            </>}
          </>:values?<select {...common}><option value="">Select {fieldLabel(key).toLowerCase()}</option>{values.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>:
          <input {...common} type={field.type==='money'?'number':field.type} {...limits} maxLength={key==='vin'?24:field.type==='email'?254:undefined} step={field.type==='money'?'.01':undefined}/>}
        {linkedVehicle&&<StaffVehicle vehicle={linkedVehicle}/>}</div>
      })}</div>
      {section==='leads'&&<Photos paths={paths} links={record?.photoLinks} originals={record?.photos}/>}
      {!readonly&&<div className="record-actions"><button className="button dark" disabled={busy}>{busy?'Saving…':publishDraft?'Approve & publish':'Save record'}</button>
        {section==='instalments'&&record?.id&&<button type="button" className="button outline" onClick={remove}>Remove instalment</button>}
        {section==='vehicles'&&record?.id&&!publishDraft&&['owner','manager'].includes(staff.role)&&!['reserved','sold'].includes(record.status)&&
          <button type="button" className="button outline" onClick={removeVehicle} disabled={busy}>Delete vehicle</button>}</div>}
    </form>
    {record?.id&&<div className="record-extras">
      {section==='orders'&&<Document wordEnabled={wordEnabled} type="purchase-order" id={record.id}>Purchase order</Document>}
      {section==='payments'&&<Document wordEnabled={wordEnabled} type="receipt" id={record.id}>Payment receipt</Document>}
      {section==='deals'&&<DealInfo wordEnabled={wordEnabled} record={record} summary={summary} staff={staff} open={open}/>}
      {buyerLead&&record.assigned_to&&record.follow_up&&!record.customer_id&&<button className="button outline" disabled={busy} onClick={convert}>Create linked customer</button>}
      {['leads','customers'].includes(section)&&staff.role!=='accountant'&&<div className="record-actions">
        <button className="button outline" onClick={()=>open('interactions',{[section==='leads'?'lead_id':'customer_id']:record.id})}>Log interaction</button>
        {record.email&&data.smtpReady&&<button className="button outline" onClick={()=>setShowMessage(!showMessage)}>Compose email</button>}
      </div>}
      {showMessage&&<form className="record-form" onSubmit={contact}><label>Subject<input name="subject" maxLength="160" required/></label><label>Message<textarea name="message" maxLength="3000" required/></label><button className="button dark" disabled={busy}>Send email</button></form>}
      {['customers','leads'].includes(section)&&<><h3>Interaction history</h3><DataTable columns={[['created_at','Date'],['channel','Channel'],['notes','Notes']]} rows={history||[]}/></>}
      {section==='customers'&&<><h3>Quotes and purchase history</h3><DataTable columns={[['vehicle_id','Vehicle'],['id','Deal'],['stage','Stage'],['agreed','Value']]} rows={customerDeals||[]} render={(item,key)=>recordCell(data,modules.deals,item,key)} action={item=><button className="text-button" onClick={()=>open('deals',item)}>Open deal</button>}/></>}
    </div>}
  </div></dialog>
}
function Photos({paths,links,originals,remove}){
  return paths.length>0&&<div className="editor-photos">{paths.map((path,index)=><div key={path+index}>{(links ? links[originals.indexOf(path)] : path) ? <a href={asset(links ? links[originals.indexOf(path)] : path)} target="_blank" rel="noreferrer"><img src={asset(links ? links[originals.indexOf(path)] : path)} alt={'Vehicle photo '+(index+1)}/></a> : <span>Photo unavailable</span>}{remove&&<button className="text-button" type="button" onClick={()=>remove(index)}>Remove</button>}</div>)}</div>
}
function DealInfo({record,summary,staff,open,wordEnabled}){
  return <><div className="record-actions"><Document wordEnabled={wordEnabled} type="quotation" id={record.id}>Quotation</Document>
    {record.stage==='sold'&&<Document wordEnabled={wordEnabled} type="sales-contract" id={record.id}>Sales contract</Document>}<Document wordEnabled={wordEnabled} type="statement" id={record.id}>Payment statement</Document></div>
    {summary&&<><div className="balances">{[['Paid','paid'],['Outstanding','balance'],['Overdue','overdue']].map(([label,key])=><span key={key}>{label}<strong>{pula(summary[key])}</strong></span>)}</div>
      <h3>Instalment schedule</h3><DataTable columns={[['due_date','Due date'],['amount','Scheduled'],['remaining','Outstanding'],['status','Status']]} rows={summary.schedule} render={(item,key)=>currency.has(key)?pula(item[key]):item[key]}/>
      <h3>Payment history</h3><DataTable columns={[['created_at','Recorded'],['amount','Amount'],['kind','Type'],['method','Method']]} rows={summary.payments} render={(item,key)=>key==='amount'?pula(item.amount):item[key]} action={item=><Document wordEnabled={wordEnabled} type="receipt" id={item.id}>Receipt</Document>}/>
      {['reserved','sold'].includes(record.stage)&&<div className="record-actions"><button className="button outline" onClick={()=>open('payments',{deal_id:record.id})}>Record payment</button>
        {record.payment_type==='instalment'&&staff.role!=='sales'&&<button className="button outline" onClick={()=>open('instalments',{deal_id:record.id})}>Schedule instalment</button>}</div>}
    </>}
  </>
}
