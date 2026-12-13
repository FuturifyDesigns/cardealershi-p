import React, { useEffect, useRef, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, ArrowUpRight, Calendar, CarFront, CircleCheck, Fuel, Gauge, MapPin, Menu, Settings2, ShieldCheck, X } from 'lucide-react'
import gsap from 'gsap'
import { api, asset, backend, distance, pula, title, vehicleName } from './api'
import { publicSettings, sampleVehicles } from './sample'
import './style.css'

const Staff = lazy(() => import('./staff'))
const staticPreview = import.meta.env.VITE_STATIC_PREVIEW === '1' || window.location.hostname.endsWith('.github.io')
const heroPhoto = '/cars/hero.jpg'
const sampleCatalogue = sampleVehicles.map(item => ({...item,price:item.price*100}))
const currentRoute = () => window.location.hash.slice(1) || '/'
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Gaborone',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const initialFilters = {make:'',model:'',year:'',price:'',mileage:'',condition:''}

export function Notice({error,children}) {
  return children ? <p className={'notice '+(error ? 'error' : 'success')} role={error ? 'alert' : 'status'}>{children}</p> : null
}
export function Brand({brand,light=false}) {
  return <a className={'brand '+(light ? 'light' : '')} href="#/" aria-label={brand.name+' home'}>
    {brand.logo ? <img src={asset(brand.logo)} alt="" /> : <span className="brand-icon"><CarFront size={22} strokeWidth={2.4}/></span>}
    <span>{brand.name}<small>Motor dealership</small></span>
  </a>
}

function App() {
  const [route,setRoute] = useState(currentRoute)
  const [brand,setBrand] = useState(publicSettings)
  const [vehicles,setVehicles] = useState([])
  const [mode,setMode] = useState(staticPreview ? 'preview' : 'loading')
  const [menu,setMenu] = useState(false)
  const [form,setForm] = useState(null)
  const [filters,setFilters] = useState(initialFilters)
  const [sort,setSort] = useState('recent')
  const main = useRef(null)
  const requestOpener = useRef(null)
  const openForm = (kind,record) => {
    requestOpener.current = document.activeElement
    setForm({kind,record})
  }
  function closeForm() {
    setForm(null)
    requestOpener.current?.focus()
  }

  useEffect(() => {
    if (staticPreview) return
    let active = true
    async function refresh() {
      try {
        const data = await api('/catalogue')
        if (active) { setBrand(data.brand); setVehicles(data.vehicles); setMode(data.demo ? 'demo' : 'live') }
      } catch {
        if (active) setMode('offline')
      }
    }
    refresh()
    const events = new EventSource(backend+'/api/events')
    events.addEventListener('catalogue',refresh)
    const timer = setInterval(refresh,30000)
    return () => { active = false; events.close(); clearInterval(timer) }
  },[])
  useEffect(() => {
    const change = () => {
      const next = currentRoute()
      setRoute(next)
      setMenu(false)
      setForm(null)
      if (next === 'browse') requestAnimationFrame(() => document.getElementById('browse')?.scrollIntoView())
      else window.scrollTo(0,0)
    }
    window.addEventListener('hashchange',change)
    if (currentRoute() === 'browse') requestAnimationFrame(() => document.getElementById('browse')?.scrollIntoView())
    return () => window.removeEventListener('hashchange',change)
  },[])
  useEffect(() => {
    if (!main.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const context = gsap.context(() => gsap.from('[data-enter]',{opacity:0,y:16,duration:.58,ease:'power2.out',stagger:.09,clearProps:'opacity,transform'}),main)
    return () => context.revert()
  },[route])

  if (!staticPreview && route.startsWith('/staff')) return <Suspense fallback={<div className="waiting">Loading staff portal…</div>}><Staff brand={brand}/></Suspense>

  const records = mode === 'preview' ? sampleCatalogue : vehicles
  const activeRecord = records.find(item => '/vehicle/'+item.id === route)
  const home = route === '/' || route === 'browse'
  const makeOptions = [...new Set(records.map(item => item.make))].sort()
  const modelOptions = [...new Set(records.filter(item => !filters.make || filters.make === item.make).map(item => item.model))].sort()
  const yearOptions = [...new Set(records.map(item => item.year))].sort((a,b)=>b-a)
  const filtered = records.filter(item => (!filters.make || item.make === filters.make) &&
    (!filters.model || item.model === filters.model) && (!filters.year || item.year >= Number(filters.year)) &&
    (!filters.price || item.price <= Number(filters.price)*100) && (!filters.mileage || item.mileage <= Number(filters.mileage)) &&
    (!filters.condition || item.condition === filters.condition))
  if (sort === 'low') filtered.sort((a,b)=>a.price-b.price)
  if (sort === 'high') filtered.sort((a,b)=>b.price-a.price)
  if (sort === 'mileage') filtered.sort((a,b)=>a.mileage-b.mileage)

  return <>
    <a className="skip" href="#main-content" onClick={event => {event.preventDefault(); main.current?.focus()}}>Skip to content</a>
    <div className="topline"><div className="shell"><span><MapPin size={13}/>{brand.location}</span>{brand.phone && <a href={'tel:'+brand.phone}>{brand.phone}</a>}</div></div>
    <header className="site-header"><div className="shell header-inner">
      <Brand brand={brand}/>
      <button className="icon-button mobile-menu" type="button" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <nav aria-label="Main navigation" className={menu ? 'open' : ''}>
        <a href="#/" aria-current={route==='/' ? 'page' : undefined}>Home</a>
        <a href="#browse">Inventory</a><a href="#/sell">Sell your car</a>
        {!staticPreview && <a href="#/staff" className="portal-link">Staff portal <ArrowUpRight size={15}/></a>}
      </nav>
    </div></header>
    <main id="main-content" tabIndex={-1} ref={main}>
      {home && <>
        <section className="hero" style={{backgroundImage:'linear-gradient(90deg,rgba(15,22,19,.97) 0%,rgba(15,22,19,.78) 31%,rgba(15,22,19,.12) 75%),url('+asset(heroPhoto)+')'}}>
          <div className="shell hero-inner">
            <h1 data-enter>Find your<br/><em>next drive.</em></h1>
            <p data-enter>Explore our range of vehicles, compare the details and speak to us when you’re ready to take a closer look.</p>
            <div className="hero-actions" data-enter><a className="button accent" href="#browse">Browse vehicles <ArrowRight size={18}/></a><a className="button glass" href="#/sell">Sell your car <ArrowUpRight size={17}/></a></div>
          </div>
        </section>
        <section className="catalogue shell" id="browse" aria-label="Vehicle inventory">
          <div className="section-heading"><div><span className="overline">THE SHOWROOM</span><h2>Explore our inventory</h2></div><span>{mode === 'loading' ? 'Loading inventory…' : filtered.length+' '+(filtered.length===1 ? 'vehicle' : 'vehicles')}</span></div>
          {['preview','demo','offline'].includes(mode) && <p className="mode-note">{mode === 'preview' ? 'Showroom preview · Sample listings. Enquiries open on the connected dealership site.' : mode === 'offline' ? 'The showroom connection is unavailable. Please check again shortly.' : 'Demo showroom · Sample vehicles and test enquiries.'}</p>}
          <div className="filter-bar" aria-label="Inventory filters">
            {[
              ['make','Make','All makes',makeOptions],['model','Model','All models',modelOptions],['year','Year from','Any year',yearOptions],
              ['price','Maximum price','Any price',[[150000,'P150,000'],[300000,'P300,000'],[500000,'P500,000'],[1000000,'P1,000,000']]],
              ['mileage','Maximum mileage','Any mileage',[[25000,'25,000 km'],[50000,'50,000 km'],[100000,'100,000 km'],[150000,'150,000 km']]],
              ['condition','Condition','Any condition',[['new','New'],['used','Used']]],
            ].map(([key,label,placeholder,options])=><label key={key}>{label}<select value={filters[key]} onChange={event=>setFilters({...filters,[key]:event.target.value,...(key==='make' ? {model:''} : {})})}><option value="">{placeholder}</option>{options.map(item=><option key={Array.isArray(item)?item[0]:item} value={Array.isArray(item)?item[0]:item}>{Array.isArray(item)?item[1]:item}</option>)}</select></label>)}
          </div>
          <div className="sort-row"><button className="text-button" type="button" onClick={()=>setFilters(initialFilters)} disabled={!Object.values(filters).some(Boolean)}>Clear filters</button><label>Sort by <select value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Recently listed</option><option value="low">Lowest price</option><option value="high">Highest price</option><option value="mileage">Lowest mileage</option></select></label></div>
          <div className="cards">{filtered.map(item=><VehicleCard key={item.id} vehicle={item}/>)}</div>
          {mode !== 'loading' && !filtered.length && <div className="empty">No vehicles match these filters. <button className="text-button" onClick={()=>setFilters(initialFilters)}>Clear filters</button></div>}
        </section>
        <section className="sell-band"><div className="shell"><div><h2>Have a car to sell?</h2><p>Send us a few details and photos for a valuation or consignment review.</p></div><a className="button accent" href="#/sell">Submit your vehicle <ArrowRight size={17}/></a></div></section>
      </>}
      {activeRecord && <VehicleDetail key={activeRecord.id} vehicle={activeRecord} mode={mode} onRequest={kind=>openForm(kind,activeRecord)}/>}
      {route === '/sell' && <section className="shell sell-page"><div className="sell-copy"><span className="overline">SELL YOUR CAR</span><h1>Let’s talk about<br/>your vehicle.</h1><p>Send your vehicle’s details and photos. Our team will review your submission and contact you to discuss the next step.</p><ul><li><ShieldCheck/> Submissions are reviewed before publication.</li><li><CircleCheck/> Choose a valuation or ask about consignment.</li></ul></div><RequestForm kind="valuation" mode={mode} inline/></section>}
      {!home && !activeRecord && route !== '/sell' && <div className="shell empty"><h1>{mode === 'loading' ? 'Loading vehicle…' : 'Listing unavailable'}</h1><a href="#browse">Back to inventory <ArrowRight size={16}/></a></div>}
    </main>
    <footer className="site-footer"><div className="shell"><Brand brand={brand} light/><div><a href="#browse">Inventory</a><a href="#/sell">Sell your car</a>{!staticPreview && <a href="#/staff">Staff portal</a>}</div><span>{brand.location}{brand.email && <> · <a href={'mailto:'+brand.email}>{brand.email}</a></>}</span></div></footer>
    {form && <RequestDialog form={form} close={closeForm} mode={mode}/>}
  </>
}

function VehicleCard({vehicle}) {
  return <article className="vehicle-card">
    <a className="vehicle-photo" href={'#/vehicle/'+vehicle.id} aria-label={'View '+vehicleName(vehicle)}>
      {vehicle.photos?.length ? <img loading="lazy" src={asset(vehicle.photos[0])} alt={vehicleName(vehicle)}/> : <CarFront size={68}/>}
      <span className={'availability '+vehicle.status}>{title(vehicle.status)}</span>
    </a>
    <div className="vehicle-body">
      <p className="vehicle-label">{vehicle.year} · {title(vehicle.condition)}</p>
      <h3><a href={'#/vehicle/'+vehicle.id}>{vehicle.make} {vehicle.model}</a></h3>
      <div className="spec-line"><span><Gauge size={16}/>{distance(vehicle.mileage)}</span>{vehicle.transmission && <span><Settings2 size={16}/>{vehicle.transmission}</span>}</div>
      <div className="vehicle-bottom"><strong>{pula(vehicle.price)}</strong><a className="round-link" href={'#/vehicle/'+vehicle.id} aria-label={'Details for '+vehicleName(vehicle)}><ArrowUpRight size={19}/></a></div>
    </div>
  </article>
}

function VehicleDetail({vehicle,mode,onRequest}) {
  const [index,setIndex] = useState(0)
  const photos = vehicle.photos || []
  return <div className="shell detail-page">
    <a className="back-link" href="#browse">← Back to inventory</a>
    <div className="detail-layout">
      <div><div className="detail-photo">{photos.length ? <img src={asset(photos[index] || photos[0])} alt={vehicleName(vehicle)+' photo '+(index+1)}/> : <CarFront size={100}/>}</div>
      {photos.length>1 && <div className="thumbnails">{photos.map((path,i)=><button key={i} aria-label={'View photo '+(i+1)} aria-pressed={i===index} onClick={()=>setIndex(i)}><img src={asset(path)} alt=""/></button>)}</div>}</div>
      <div className="detail-content"><span className={'availability '+vehicle.status}>{title(vehicle.status)}</span><p className="overline">{vehicle.year} · {title(vehicle.condition)}</p>
        <h1>{vehicle.make} {vehicle.model}</h1><strong className="detail-price">{pula(vehicle.price)}</strong>
        <div className="spec-line"><span><Gauge size={18}/>{distance(vehicle.mileage)}</span>{vehicle.transmission && <span><Settings2 size={18}/>{vehicle.transmission}</span>}{vehicle.fuel && <span><Fuel size={18}/>{vehicle.fuel}</span>}</div>
        {vehicle.trim && <p>Trim · {vehicle.trim}</p>}{vehicle.colour && <p>Colour · {vehicle.colour}</p>}
        <p className="preserve">{vehicle.description}</p>
        <div className="finance"><strong>Financing enquiries</strong><p className="preserve">{vehicle.financing || 'Ask the dealership about payment and instalment options for this vehicle.'}</p></div>
        {['preview','offline'].includes(mode) ? <Notice>Enquiries open on the connected dealership site.</Notice> : <div className="detail-actions">
          <button className="button dark" onClick={()=>onRequest('enquiry')}>Enquire now <ArrowRight size={16}/></button>
          <button className="button outline" onClick={()=>onRequest('test-drive')}><Calendar size={16}/> Request test drive</button>
          {vehicle.status==='available' && <button className="button outline" onClick={()=>onRequest('reservation')}>Request reservation</button>}
        </div>}
      </div>
    </div>
  </div>
}

const requestTitles = {enquiry:'Enquire about this vehicle','test-drive':'Request a test drive',reservation:'Request a reservation',valuation:'Submit your vehicle'}
function RequestDialog({form,close,mode}) {
  const dialog = useRef(null)
  useEffect(()=>{dialog.current?.showModal()},[])
  return <dialog ref={dialog} onCancel={event=>{event.preventDefault();close()}} aria-label={requestTitles[form.kind]}>
    <div className="dialog-inner"><button className="icon-button close-dialog" aria-label="Close request" onClick={close}><X/></button>
      <RequestForm {...form} mode={mode}/>
    </div>
  </dialog>
}

function RequestForm({kind,record,mode,inline=false}) {
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [result,setResult] = useState(null)
  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const body = new FormData(event.currentTarget)
    if (!inline) body.set('kind',kind)
    if (record) body.set('vehicle_id',record.id)
    try {setResult(await api('/requests',{method:'POST',body}))}
    catch(error){setError(error.message)}
    finally{setBusy(false)}
  }
  if (result) return <div className="request-form"><CircleCheck size={38}/><h2>Request received</h2><p>Reference #{result.id}. Our team will contact you to follow up.</p></div>
  return <form className="request-form" onSubmit={submit}>
    <h2>{requestTitles[kind]}</h2>
    {record && <p>{vehicleName(record)}</p>}
    {['reservation','test-drive'].includes(kind) && <p>Staff will contact you to confirm availability and timing.</p>}
    {inline && <label>What would you like?<select name="kind"><option value="valuation">Get a valuation</option><option value="consignment">Ask about consignment</option></select></label>}
    <label>Full name<input name="name" autoComplete="name" required maxLength="140"/></label>
    <div className="form-columns"><label>Email<input name="email" type="email" autoComplete="email" maxLength="254"/></label><label>Telephone<input name="phone" type="tel" autoComplete="tel" maxLength="36"/></label></div>
    <p className="field-hint">Provide at least one contact method.</p>
    {['reservation','test-drive'].includes(kind) && <label>Preferred date<input type="date" name="requested_at" min={today()} required/></label>}
    {inline && <><label>Vehicle details<textarea name="car_details" required maxLength="1000" placeholder="Make, model, year, mileage and condition"/></label><label>Vehicle photos<input name="files" type="file" accept="image/png,image/jpeg,image/webp" multiple required/></label><p className="field-hint">Up to 8 JPEG, PNG or WebP images, 5 MB each.</p></>}
    <label>Message <span className="optional">(optional)</span><textarea name="message" maxLength="3000" rows="3"/></label>
    <input className="honeypot" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"/>
    <Notice error>{error}</Notice>
    {mode==='preview' && <p className="mode-note">Submissions open on the connected dealership site.</p>}
    <button className="button dark" disabled={busy || ['preview','offline','loading'].includes(mode)}>{busy ? 'Sending…' : 'Submit request'} <ArrowRight size={17}/></button>
  </form>
}
createRoot(document.getElementById('root')).render(<App/>)
