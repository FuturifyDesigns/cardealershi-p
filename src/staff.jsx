import React, {useEffect,useRef,useState} from 'react'
import { ArrowLeft,ArrowRight,ArrowUpRight,Bell,CalendarClock,CarFront,ClipboardList,FileText,Gauge,LayoutDashboard,LogOut,Menu,Plus,Search,Settings,ShieldCheck,Users,Wallet,X } from 'lucide-react'
import { api,backend,pula,title,watchUpdates } from './api'
import { useSupabase } from './supabase'
import { hrefFor, onRouteChange, staffSection } from './routes'
import { HeroGallery } from './gallery'
import { Brand,Notice } from './main'
import { isSellerRequest,modules,roles } from './staff-fields'
import { DataTable,display,fieldLabel,find,recordCell,RecordDialog,StaffVehicle,vehicleForLink } from './staff-record'
import { Team,Reports,Audit,SettingsForm } from './staff-settings'
import { EmptyModule,FirstPassword } from './staff-entry'

const salesModules=new Set(['leads','customers','interactions','deals','payments','instalments'])

const icons={vehicles:CarFront,leads:Users,customers:Users,interactions:ClipboardList,deals:FileText,payments:Wallet,instalments:CalendarClock,suppliers:Users,orders:ClipboardList,expenses:Wallet}
class StaffErrorBoundary extends React.Component {
  constructor(props){super(props);this.state={error:''}}
  static getDerivedStateFromError(error){return{error:error.message||'Staff portal failed to render'}}
  render(){return this.state.error?<main className="waiting"><Notice error>{this.state.error}</Notice><button className="button dark" onClick={()=>location.reload()}>Reload</button></main>:this.props.children}
}
export default function Staff(props){return <StaffErrorBoundary><StaffApp {...props}/></StaffErrorBoundary>}
function StaffApp({brand}) {
  const [staff,setStaff]=useState(undefined)
  const [data,setData]=useState(null)
  const [reminders,setReminders]=useState([])
  const [section,setSection]=useState(staffSection)
  const [editor,setEditor]=useState(null)
  const [drawer,setDrawer]=useState(false)
  const [error,setError]=useState('')
  const [toast,setToast]=useState('')
  const [search,setSearch]=useState('')
  const [pending,setPending]=useState(false)
  const [showPassword,setShowPassword]=useState(false)
  const menuButton=useRef(null)
  const drawerCloseButton=useRef(null)
  const requestVersion=useRef(0)
  const needsPassword=staff?.must_change_password&&!staff.password_deferred
  const canSync=Boolean(staff&&!needsPassword)
  const staffId=staff?.id
  const staffRole=staff?.role
  const staffPolls=staff?.pollUpdates
  function closeDrawer(){
    setDrawer(false)
    menuButton.current?.focus()
  }
  useEffect(()=>{
    if(!drawer)return
    drawerCloseButton.current?.focus()
    const closeOnEscape=event=>{
      if(event.key==='Escape')closeDrawer()
    }
    window.addEventListener('keydown',closeOnEscape)
    return ()=>window.removeEventListener('keydown',closeOnEscape)
  },[drawer])
  function clearWorkspace(){
    requestVersion.current++
    setStaff(null);setData(null);setEditor(null);setReminders([])
  }
  function handle(error) {
    if(error.status===401)clearWorkspace()
    setError(error.message)
  }
  async function refresh(){
    const version=++requestVersion.current
    let workspace,due
    try{
      [workspace,due]=await Promise.all([api('/staff/workspace'),api('/staff/reminders')])
    }catch(error){
      if(version===requestVersion.current)throw error
      return
    }
    if(version!==requestVersion.current)return
    if(workspace.staff.role!==staffRole)setEditor(null)
    setStaff(workspace.staff)
    setData(workspace);setReminders(due)
    setError('')
  }
  useEffect(()=>{
    api('/staff/me').then(setStaff).catch(error=>{setStaff(null);if(error.status!==401)setError(error.message)})
    return onRouteChange(()=>{setSection(staffSection());setEditor(null);setDrawer(false);setSearch('');setError('')})
  },[])
  useEffect(()=>{
    if(!canSync)return
    const sync=()=>refresh().catch(handle)
    let timer
    if(useSupabase || staffPolls){
      const stop=watchUpdates('/staff/updates',sync,handle)
      return ()=>{stop();requestVersion.current++}
    }
    const stream=new EventSource(backend+'/api/events')
    stream.addEventListener('change',sync)
    stream.addEventListener('catalogue',sync)
    stream.onerror=()=>{if(!timer){sync();timer=setInterval(sync,8000)}}
    stream.addEventListener('open',()=>{clearInterval(timer);timer=null})
    return ()=>{stream.close();clearInterval(timer);requestVersion.current++}
  },[canSync,staffId,staffRole,staffPolls])
  useEffect(()=>{
    if(!toast)return
    const timer=setTimeout(()=>setToast(''),3500)
    return ()=>clearTimeout(timer)
  },[toast])
  async function signIn(event){
    event.preventDefault()
    const body=Object.fromEntries(new FormData(event.currentTarget))
    setError('');setPending(true)
    try{setStaff(await api('/login',{method:'POST',body}))}
    catch(error){setError(error.message)}
    finally{setPending(false)}
  }
  async function logout(){
    try{await api('/staff/logout',{method:'POST'});clearWorkspace();setError('')}
    catch(error){handle(error)}
  }
  if(staff===undefined)return <div className="waiting">Loading staff portal…</div>
  if(!staff)return <main className="login-page">
    <div className="login-visual"><HeroGallery section="staff" priority/><Brand brand={brand} light/><div><h1>Dealership<br/>staff portal</h1><p>Manage vehicles, leads, sales and payments.</p></div></div>
    <div className="login-content"><a href={hrefFor('/')} className="back-link"><ArrowLeft size={17}/> Back to showroom</a><form onSubmit={signIn}><h2>Sign in</h2>
    <label>Email address<input type="email" name="email" autoComplete="username" maxLength="254" required/></label>
    <label htmlFor="staff-password">Password</label><div className="password-control"><input id="staff-password" type={showPassword?'text':'password'} name="password" autoComplete="current-password" maxLength="200" required/><button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(!showPassword)}>{showPassword?'Hide':'Show'}</button></div>
    <Notice error>{error}</Notice><button className="button dark" disabled={pending}>{pending?'Signing in…':'Sign in'} <ArrowRight size={17}/></button></form></div>
  </main>
  if(needsPassword)return <FirstPassword brand={brand} deferred={setStaff} done={()=>{clearWorkspace();setError('')}}/>
  if(!data)return <main className="waiting"><Notice error>{error}</Notice>{error?<button className="button dark" onClick={()=>refresh().catch(handle)}>Retry</button>:'Loading dealership workspace…'}</main>
  const tabs=[
    ['overview','Overview',LayoutDashboard],
    ...Object.entries(modules).filter(([key])=>data[key]&&(staff.role!=='sales'||salesModules.has(key))).map(([key,item])=>[key,item.label,icons[key]]),
    ...(['owner','manager'].includes(staff.role)?[['seller-requests','Showroom submissions',CarFront]]:[]),
    ['reminders','Reminders',Bell],
    ...(['owner','manager','accountant'].includes(staff.role)?[['reports','Reports',Gauge]]:[]),
    ...(['owner','manager'].includes(staff.role)?[['audit','Audit trail',ShieldCheck]]:[]),
    ...(staff.role==='manager'?[['team','Staff accounts',Users]]:[]),['settings','Settings',Settings],
  ]
  const [active,label]=tabs.find(([key])=>key===section)||tabs[0]
  const sellerQueue=active==='seller-requests'
  const table=sellerQueue?'leads':active
  const info=modules[table]
  const columns=table==='vehicles'
    ? [['vehicle','Vehicle'],['status','Status'],['price','Asking price (BWP)']]
    : info?.columns.map(key=>[key,fieldLabel(key)])
  const rows=(data[table]||[]).filter(item=>sellerQueue ? isSellerRequest(item.kind) : table!=='leads' || !['owner','manager'].includes(staff.role) || !isSellerRequest(item.kind))
  const open=(section,record)=>setEditor({section,record})
  const canAdd=!sellerQueue&&info?.write.includes(staff.role)
  async function changed(message='Changes saved'){
    setEditor(null)
    setToast(message)
    refresh().catch(handle)
  }
  const workspaceBrand=data.brand||{name:'SANTA MOTORS',location:'',email:'',phone:'',logo:'/santa-motors-logo.png'}
  return <div className="staff-app">
    <aside id="staff-sidebar" className={'staff-sidebar '+(drawer?'open':'')}>
      <Brand brand={workspaceBrand} light/>
      <button ref={drawerCloseButton} type="button" className="icon-button staff-drawer-close" aria-label="Close staff navigation" onClick={closeDrawer}><X size={20}/></button>
      <nav aria-label="Staff navigation">
      {tabs.map(([key,label,Icon])=><a href={hrefFor('/admin/'+key)} key={key} aria-current={active===key?'page':undefined}><Icon size={17}/><span>{label}</span>{key==='reminders'&&reminders.length>0&&<b>{reminders.length}</b>}</a>)}
    </nav><a className="showroom-link" href={hrefFor('/')}>Public showroom <ArrowUpRight size={15}/></a></aside>
    {drawer&&<button type="button" tabIndex={-1} className="drawer-layer" aria-label="Close navigation" onClick={closeDrawer}/>}
    <div className="staff-content"><header className="staff-header"><button ref={menuButton} type="button" className="icon-button staff-menu" aria-label="Open staff navigation" aria-expanded={drawer} aria-controls="staff-sidebar" onClick={()=>setDrawer(true)}><Menu/></button>
      <span>Dealership workspace</span><div className="staff-identity"><span>{staff.name}<small>{roles[staff.role]}</small></span><button className="icon-button" aria-label="Sign out" onClick={logout}><LogOut size={19}/></button></div>
    </header><main className="staff-main"><div className="staff-title"><div><h1>{label}</h1>{active==='overview'&&<p>Welcome, {staff.name}.</p>}</div>
      {canAdd&&rows.length>0&&<button className="button dark" onClick={()=>open(table,null)}><Plus size={17}/> Add {info.noun}</button>}
    </div><Notice error>{error}</Notice><Notice>{toast}</Notice>
    {active==='overview'&&<Overview data={data} reminders={reminders}/>}
    {active==='reminders'&&<ReminderList items={reminders} data={data}/>}
    {active==='reports'&&<Reports data={data}/>}
    {active==='audit'&&<Audit data={data}/>}
    {active==='team'&&<Team data={data} refresh={refresh}/>}
    {active==='settings'&&<SettingsForm staff={staff} data={data} refresh={refresh} signedOut={clearWorkspace}/>}
    {info&&rows.length===0&&<EmptyModule active={active} canAdd={canAdd} onAdd={()=>open(table,null)} data={data} role={staff.role}/>}
    {info&&rows.length>0&&<div className="staff-panel">
      <label className="table-search"><Search size={17}/><input aria-label={'Search '+label.toLowerCase()} placeholder={'Search '+label.toLowerCase()} value={search} onChange={event=>setSearch(event.target.value)}/></label>
      <DataTable columns={columns} rows={rows.filter(item=>info.columns.some(key=>String(display(data,info,item,key)).toLowerCase().includes(search.toLowerCase())))}
        render={(item,key)=>key==='vehicle'?<StaffVehicle vehicle={item} stock/>:recordCell(data,info,item,key)} action={item=><button className="text-button" onClick={()=>open(table,item)}>Open <ArrowUpRight size={14}/></button>}/>
    </div>}
    </main></div>
    {editor&&(!editor.record?.id||data[editor.section]?.some(record=>record.id===editor.record.id))&&
      <RecordDialog key={editor.section+':'+(editor.record?.id||'new')} {...editor} staff={staff} data={data} open={open} close={()=>setEditor(null)} changed={changed}/>}
  </div>
}

function Overview({data,reminders}){
  const current=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Gaborone',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7)
  const sold=data.deals?.filter(item=>item.stage==='sold'&&item.sold_at?.startsWith(current))||[]
  const buyerLeads=data.leads?.filter(item=>!isSellerRequest(item.kind)&&!['closed','declined'].includes(item.status))||[]
  const unassigned=buyerLeads.filter(item=>!item.assigned_to).length
  const missingFollowUp=buyerLeads.filter(item=>!item.follow_up).length
  const overdueInstalments=reminders.filter(item=>item.entity==='instalments'&&item.overdue)
  const available=data.vehicles?.filter(item=>item.status==='available')||[]
  return <><div className="metrics">
    {[['Available vehicles',available.length,CarFront],
      ['Sales this month',sold.length,FileText],['Sales revenue this month',pula(sold.reduce((sum,item)=>sum+item.agreed,0)),Wallet],
      ['Overdue instalments',overdueInstalments.length,Bell]].map(([label,value,Icon])=><div className="metric" key={label}><Icon size={20}/><span>{label}</span><strong>{value}</strong></div>)}
  </div>{available.length>0&&<section className="staff-panel">
    <h2>Available stock</h2>
    <div className="staff-vehicle-grid">{available.slice(0,4).map(vehicle=><StaffVehicle key={vehicle.id} vehicle={vehicle}/>)}</div>
    {data.staff.role!=='sales'&&<a className="text-button stock-link" href={hrefFor('/admin/vehicles')}>View showroom <ArrowUpRight size={14}/></a>}
  </section>}{(unassigned>0||missingFollowUp>0)&&<section className="staff-panel guided-empty overview-attention">
    <h2>Buyer enquiries need attention</h2>
    <ul><li>{unassigned} unassigned</li><li>{missingFollowUp} without a follow-up date</li></ul>
    <a className="button dark" href={hrefFor('/admin/leads')}>Open leads</a>
  </section>}{overdueInstalments.length>0&&<section className="staff-panel overview-attention">
    <h2>Overdue instalments</h2><ReminderList items={overdueInstalments.slice(0,5)} data={data}/>
    <a className="text-button" href={hrefFor('/admin/reminders')}>View all reminders <ArrowUpRight size={14}/></a>
  </section>}<section className="staff-panel"><h2>Follow-ups and other payment reminders</h2><ReminderList items={reminders.filter(item=>item.entity!=='instalments'||!item.overdue).slice(0,8)} data={data}/></section></>
}
function ReminderList({items,data}){
  return <div className="staff-panel reminder-panel">{!items.length?<p className="empty-row">No reminders due within three days.</p>:items.map(item=>{
    const vehicle=item.entity==='leads'
      ? vehicleForLink(data,'leads',item.id)
      : vehicleForLink(data,'deals',find(data,'instalments',item.id)?.deal_id)
    return <a key={item.entity+item.id} href={hrefFor('/admin/'+item.entity)}>
      <CalendarClock size={17}/>
      {vehicle?<StaffVehicle vehicle={vehicle} stock><span>{item.label}</span></StaffVehicle>:<span>{item.label}</span>}
      <time dateTime={item.date} data-overdue={item.overdue}>{item.overdue ? 'Overdue · ' : ''}{item.date}</time><ArrowUpRight size={16}/>
    </a>
  })}</div>
}
