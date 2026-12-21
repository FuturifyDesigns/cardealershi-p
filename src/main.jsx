import React, { useEffect, useLayoutEffect, useRef, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, ArrowUpRight, Calendar, CarFront, ChevronLeft, ChevronRight, CircleCheck, Fuel, Gauge, MapPin, Menu, Settings2, X } from 'lucide-react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)
import { api, asset, backend, distance, pula, title, vehicleName, watchUpdates } from './api'
import { useSupabase } from './supabase'
import { currentRoute, hrefFor, isAdminRoute, onRouteChange } from './routes'
import { publicSettings } from './sample'
import { About, ContactPage, Footer, Hero, HomeIntro, PageHero, WhatsAppFloat, listingLink, showroomLink, whatsappLink } from './showroom'
import './style.css'
import './showroom.css'
import './refinements.css'
import './santa.css'

const Staff = lazy(() => import('./staff'))
const staticPreview = !useSupabase && (import.meta.env.VITE_STATIC_PREVIEW === '1' || window.location.hostname.endsWith('.github.io'))
const listingFormRoute = '/showroom/list-your-car'
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Gaborone',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const initialFilters = {make:'',model:'',bodyType:'',year:'',price:'',mileage:'',condition:''}

export function Notice({error,children}) {
  return children ? <p className={'notice '+(error ? 'error' : 'success')} role={error ? 'alert' : 'status'}>{children}</p> : null
}
export function Brand({brand,light=false}) {
  return <a className={'brand '+(light ? 'light' : '')} href={hrefFor('/')} aria-label={brand.name+' home'}>
    <img className="brand-logo" src={asset(brand.logo || '/santa-motors-logo.png')} alt={brand.name}/>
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
    let events
    let timer
    let stopWatching
    let requestVersion=0
    const offline = () => { if (active) setMode('offline') }
    async function refresh() {
      const version=++requestVersion
      const data = await api('/catalogue')
      if (active && version===requestVersion) { setBrand(data.brand); setVehicles(data.vehicles); setMode(data.demo ? 'demo' : 'live') }
      return data.pollUpdates
    }
    if (useSupabase) {
      stopWatching = watchUpdates('/updates', refresh, offline)
      return () => { active = false; stopWatching() }
    }
    async function sync() {
      try {
        return await refresh()
      } catch {
        offline()
      }
    }
    sync().then(pollUpdates => {
      if (!active) return
      if (pollUpdates) {
        stopWatching = watchUpdates('/updates', refresh, offline)
        return
      }
      events = new EventSource(backend+'/api/events')
      events.addEventListener('catalogue',sync)
      events.onerror = () => {
        if (timer || !active) return
        timer = setInterval(sync,8000)
      }
      events.addEventListener('open',() => { clearInterval(timer); timer = null })
    })
    return () => { active = false; events?.close(); stopWatching?.(); clearInterval(timer) }
  },[])
  useEffect(() => onRouteChange(next => {
    setRoute(next)
    setMenu(false)
    setForm(null)
    if(next!==listingFormRoute && !(next==='/contact' && window.location.hash==='#list-your-car'))window.scrollTo(0,0)
  }),[])
  useEffect(() => {
    if((route===listingFormRoute || (route==='/contact' && window.location.hash==='#list-your-car')) && mode!=='loading'){
      const target=document.getElementById('list-your-car')
      target?.focus({preventScroll:true})
      target?.scrollIntoView({behavior:'smooth',block:'start'})
    }
  },[route,mode])

  useLayoutEffect(() => {
    const content = main.current
    if (!content) return
    const animations = gsap.matchMedia(content)
    animations.add('(prefers-reduced-motion: no-preference)', () => {
      const mobile = window.matchMedia('(max-width: 780px)').matches
      const fade = { opacity: 0, y: mobile ? 12 : 20, duration: .48, ease: 'power2.out', clearProps: 'opacity,transform' }
      if (route === '/') {
        gsap.from('[data-hero-reveal]', { ...fade, stagger: .12 })
      } else {
        gsap.from('[data-enter]', { ...fade, duration: mobile ? .38 : .62, stagger: mobile ? .05 : .08 })
      }
      content.querySelectorAll('[data-scroll-card]').forEach(card => {
        const timeline = gsap.timeline({
          scrollTrigger: { trigger: card, start: 'top 90%', end: 'bottom 12%', toggleActions: 'play reverse play reverse' },
        })
        timeline.fromTo(card.querySelector('[data-scroll-image]'),
          { opacity: .24, scale: 1.06 },
          { opacity: 1, scale: 1, duration: mobile ? .4 : .6, ease: 'power2.out' }, 0)
        timeline.fromTo(card.querySelectorAll('[data-scroll-item]'),
          { opacity: .18, y: mobile ? 8 : 14 },
          { opacity: 1, y: 0, duration: .38, stagger: .075, ease: 'power2.out' }, .09)
      })
    })
    return () => animations.revert()
  }, [route])

  if (!staticPreview && isAdminRoute(route)) return <Suspense fallback={<div className="waiting">Loading staff portal…</div>}><Staff brand={brand}/></Suspense>

  const records = vehicles
  const activeRecord = records.find(item => '/vehicle/'+item.id === route)
  const home = route === '/'
  const listingForm = route === listingFormRoute
  const showroom = route === '/showroom'
  const publicPage = home || showroom || listingForm || ['/about','/contact'].includes(route)
  const makeOptions = [...new Set(records.map(item => item.make))].sort()
  const modelOptions = [...new Set(records.filter(item => !filters.make || filters.make === item.make).map(item => item.model))].sort()
  const yearOptions = [...new Set(records.map(item => item.year))].sort((a,b)=>b-a)
  const bodyTypeOf = vehicle => String(vehicle.body_type || '').trim().toLowerCase()
  const bodyTypeOptions = [...new Set(records.map(bodyTypeOf).filter(Boolean))].sort()
    .map(type=>[type,type==='suv'?'SUV':title(type)])
  const filtered = records.filter(item => (!filters.make || item.make === filters.make) &&
    (!filters.model || item.model === filters.model) && (!filters.year || item.year >= Number(filters.year)) &&
    (!filters.bodyType || bodyTypeOf(item) === filters.bodyType) &&
    (!filters.price || item.price <= Number(filters.price)*100) && (!filters.mileage || item.mileage <= Number(filters.mileage)) &&
    (!filters.condition || item.condition === filters.condition))
  if (sort === 'low') filtered.sort((a,b)=>a.price-b.price)
  if (sort === 'high') filtered.sort((a,b)=>b.price-a.price)
  if (sort === 'mileage') filtered.sort((a,b)=>a.mileage-b.mileage)

  return <div className="motor-public">
    <a className="skip" href="#main-content" onClick={event => {event.preventDefault(); main.current?.focus()}}>Skip to content</a>
    <header className="site-header"><div className="shell header-inner">
      <Brand brand={brand}/>
      <button className="icon-button mobile-menu" type="button" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <nav aria-label="Main navigation" className={menu ? 'open' : ''}>
        <a href={hrefFor('/')} aria-current={home ? 'page' : undefined}>Home</a>
        <a href={hrefFor('/showroom')} aria-current={(showroom || listingForm || activeRecord) ? 'page' : undefined}>Showroom</a>
        <a href={hrefFor('/about')} aria-current={route==='/about' ? 'page' : undefined}>About</a>
        <a href={hrefFor('/contact')} aria-current={route==='/contact' ? 'page' : undefined}>Contact</a>
      </nav>
    </div></header>
    <main id="main-content" className={activeRecord?'vehicle-detail-main':undefined} tabIndex={-1} ref={main}>
      {home && <><Hero brand={brand}/><HomeIntro/><FeaturedVehicles vehicles={records}/></>}
      {showroom && <PageHero heading="Showroom" section="showroom"/>}
      {showroom && <section className="catalogue shell" id="browse" aria-label="Showroom vehicles">
        <div className="section-heading"><h2>Browse vehicles</h2><div className="showroom-actions"><span>{mode === 'loading' ? 'Loading vehicles' : filtered.length+' '+(filtered.length===1 ? 'vehicle' : 'vehicles')}</span><a className="button outline" href={listingLink}>Submit a vehicle <ArrowUpRight size={15}/></a></div></div>
        {records.length>0 && <><div className="filter-bar" aria-label="Showroom filters">
          {[
            ['make','Make','All makes',makeOptions],['model','Model','All models',modelOptions],['year','Year from','Any year',yearOptions],
            ['bodyType','Body type','All body types',bodyTypeOptions],
            ['price','Maximum price','Any price',[[75000,'P75,000'],[100000,'P100,000'],[150000,'P150,000'],[200000,'P200,000'],[300000,'P300,000'],[500000,'P500,000'],[1000000,'P1,000,000']]],
            ['mileage','Maximum mileage','Any mileage',[[25000,'25,000 km'],[50000,'50,000 km'],[100000,'100,000 km'],[150000,'150,000 km']]],
            ['condition','Condition','Any condition',[['new','New'],['used','Used']]],
          ].map(([key,label,placeholder,options])=><label key={key}>{label}<select value={filters[key]} onChange={event=>setFilters({...filters,[key]:event.target.value,...(key==='make' ? {model:''} : {})})}><option value="">{placeholder}</option>{options.map(item=><option key={Array.isArray(item)?item[0]:item} value={Array.isArray(item)?item[0]:item}>{Array.isArray(item)?item[1]:item}</option>)}</select></label>)}
        </div>
        <div className="sort-row"><button className="text-button" type="button" onClick={()=>setFilters(initialFilters)} disabled={!Object.values(filters).some(Boolean)}>Clear filters</button><label>Sort by <select value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Recently listed</option><option value="low">Lowest price</option><option value="high">Highest price</option><option value="mileage">Lowest mileage</option></select></label></div>
        <div className="cards">{filtered.map(item=><VehicleCard key={item.id} vehicle={item}/>)}</div></>}
        {mode !== 'loading' && !filtered.length && (records.length ? <div className="santa-public-empty">
          <h3>No vehicles match your filters</h3><p>Try another body type, a wider budget or a different year.</p>
          <button className="button outline" onClick={()=>setFilters(initialFilters)}>Show all vehicles</button>
        </div> : <div className="santa-public-empty">
          <h3>{mode==='offline'?'The showroom is temporarily unavailable':'No vehicles are listed right now'}</h3>
          <p>{mode==='offline'?'Check back shortly, or contact us for current availability.':'Contact the team to ask about incoming vehicles or arrange a visit.'}</p>
          <a className="button outline" href={hrefFor('/contact')}>Contact Santa Motors <ArrowRight size={16}/></a>
        </div>)}
      </section>}
      {activeRecord && <VehicleDetail key={activeRecord.id} vehicle={activeRecord} brand={brand} mode={mode} onRequest={kind=>openForm(kind,activeRecord)}/>}
      {route === '/about' && <About brand={brand}/>}
      {listingForm && <section className="shell listing-form" id="list-your-car" tabIndex={-1} aria-label="Submit a vehicle"><div><h2>Submit a vehicle</h2><p className="listing-copy">Send photos and details. The Manager reviews the request and publishes approved cars to the showroom in real time.</p><a className="back-link" href={showroomLink}>Back to showroom</a></div><RequestForm kind="valuation" mode={mode} inline/></section>}
      {route === '/contact' && <ContactPage brand={brand} form={<RequestForm kind="contact" mode={mode} inline/>} listingForm={<RequestForm kind="valuation" mode={mode} inline/>}/>}
      {!publicPage && !activeRecord && !isAdminRoute(route) && <div className="shell santa-public-empty">
        <h1>{mode === 'loading' ? 'Loading vehicle' : mode==='offline' ? 'Unable to load this listing' : 'Listing unavailable'}</h1>
        {mode !== 'loading' && <p>{mode==='offline'?'Please check back shortly.':'This listing may have been sold or removed. Browse the showroom to see what is available.'}</p>}
        <a className="button outline" href={showroomLink}>Back to showroom <ArrowRight size={16}/></a>
      </div>}
    </main>
    <Footer brand={brand} brandElement={<Brand brand={brand} light/>} whatsappMessage={activeRecord?vehicleWhatsAppMessage(activeRecord):undefined}/>
    <WhatsAppFloat brand={brand} message={activeRecord?vehicleWhatsAppMessage(activeRecord):undefined}/>
    {form && <RequestDialog form={form} close={closeForm} mode={mode}/>}
  </div>
}

function EnquiriesUnavailable(){
  return <p className="coming-soon">Online enquiries are temporarily unavailable. Please contact the dealership directly.</p>
}

function FeaturedVehicles({vehicles}) {
  const featured = vehicles.filter(vehicle => vehicle.status === 'available' && vehicle.photos?.some(Boolean)).slice(0,3)
  if (!featured.length) return null
  return <section className="shell featured-vehicles" aria-labelledby="featured-heading">
    <div className="section-heading">
      <h2 id="featured-heading">Featured vehicles</h2>
      <a className="button outline" href={showroomLink}>View full showroom <ArrowUpRight size={16}/></a>
    </div>
    <div className="cards">{featured.map(vehicle=><VehicleCard key={vehicle.id} vehicle={vehicle} featured/>)}</div>
  </section>
}

function VehicleCard({vehicle,featured=false}) {
  const detail = hrefFor('/vehicle/'+vehicle.id)
  const featuredPhoto = vehicle.photos?.find(Boolean)
  const label = [vehicle.year, vehicle.condition && title(vehicle.condition)].filter(Boolean).join(' · ')
  return <article className="vehicle-card">
    <a className="vehicle-photo" href={detail} aria-label={'View '+vehicleName(vehicle)}>
      {featuredPhoto ? <img src={asset(featuredPhoto)} alt="" loading="lazy" decoding="async"/> : <CarFront size={68}/>} 
      <span className={'availability '+vehicle.status}>{title(vehicle.status)}</span>
    </a>
    <div className="vehicle-body">
      {label && <p className="vehicle-label">{label}</p>}
      <h3><a href={detail}>{vehicle.make} {vehicle.model}</a></h3>
      <div className="spec-line">
        {vehicle.mileage > 0 && <span><Gauge size={16}/>{distance(vehicle.mileage)}</span>}
        {knownSpec(vehicle.transmission) && <span><Settings2 size={16}/>{vehicle.transmission}</span>}
        {knownSpec(vehicle.fuel) && <span><Fuel size={16}/>{vehicle.fuel}</span>}
      </div>
      <div className="vehicle-bottom"><strong>{pula(vehicle.price)}</strong><a className="round-link" href={detail} aria-label={'Details for '+vehicleName(vehicle)}><ArrowUpRight size={19}/></a></div>
    </div>
  </article>
}

const knownSpec = value => value != null && String(value).trim() !== '' && !/^(not specified|unknown|n\/a|ask for more info on this|to be confirmed)$/i.test(String(value).trim())
function vehicleWhatsAppMessage(vehicle) {
  const stock = 'SM-'+String(vehicle.id).padStart(4,'0')
  const details = [vehicle.trim,vehicle.fuel,vehicle.transmission,vehicle.colour].filter(knownSpec)
  if(vehicle.mileage > 0) details.push(distance(vehicle.mileage))
  return `Hi Santa Motors, I'm interested in the ${vehicleName(vehicle)} listed at ${pula(vehicle.price)} (${stock}).${details.length?'\nDetails: '+details.join(' · '):''}\nListing: ${window.location.href}\nCould you please confirm availability and arrange a viewing?`
}

function VehicleDetail({vehicle,brand,mode,onRequest}) {
  const photos = (vehicle.photos || []).filter(Boolean)
  const [selectedPhoto,setPhoto] = useState(0)
  const [paused,setPaused] = useState(false)
  const detailRef = useRef(null)
  const photo = Math.min(selectedPhoto,Math.max(0,photos.length-1))
  useEffect(()=>{
    if (photos.length < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const timer = window.setTimeout(()=>setPhoto(current=>(current+1)%photos.length),5000)
    return ()=>window.clearTimeout(timer)
  },[photos.length,photo,paused])
  useLayoutEffect(()=>{
    const motion=gsap.matchMedia(detailRef.current)
    motion.add('(prefers-reduced-motion: no-preference)',()=>{
      gsap.from('.detail-reveal',{opacity:0,y:16,duration:.55,stagger:.09,ease:'power2.out',clearProps:'opacity,transform'})
    })
    return ()=>motion.revert()
  },[vehicle.id])
  const stockNumber = 'SM-'+String(vehicle.id).padStart(4,'0')
  const price = pula(vehicle.price)
  const name = vehicleName(vehicle)
  const ask = 'Ask for more info on this'
  const mileage = vehicle.mileage > 0 ? distance(vehicle.mileage) : ''
  const specs = [
    ['Year',vehicle.year],['Make',vehicle.make],['Model',vehicle.model],['Trim',vehicle.trim],
    ['Mileage',mileage],['Transmission',vehicle.transmission],['Fuel',vehicle.fuel],['Colour',vehicle.colour],
    ['Condition',vehicle.condition && title(vehicle.condition)],['Body type',vehicle.body_type],['Drivetrain',vehicle.drivetrain],['Stock number',stockNumber],
  ].map(([label,value]) => [label,knownSpec(value)?value:ask])
  const whatsapp = whatsappLink(brand,vehicleWhatsAppMessage(vehicle))
  return <div className="shell detail-page" ref={detailRef}>
    <a className="back-link" href={showroomLink}><ArrowLeft size={16}/> Back to showroom</a>
    <div className="detail-layout">
      <section className="detail-media detail-reveal" aria-label="Vehicle gallery" onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))setPaused(false)}}>
        <div className="detail-photo">
          {photos.length ? <><img className="detail-photo-backdrop" src={asset(photos[photo])} alt="" aria-hidden="true"/><img className="detail-photo-image" key={photos[photo]} src={asset(photos[photo])} alt={name+' photo '+(photo+1)} fetchPriority={photo===0?'high':'auto'}/></> :
            <div className="detail-photo-empty"><CarFront size={60} aria-hidden="true"/><span>Photos coming soon</span></div>}
          {photos.length>1 && <>
            <button type="button" className="detail-photo-nav previous" aria-label="Previous photo" onClick={()=>setPhoto((photo+photos.length-1)%photos.length)}><ChevronLeft size={23}/></button>
            <button type="button" className="detail-photo-nav next" aria-label="Next photo" onClick={()=>setPhoto((photo+1)%photos.length)}><ChevronRight size={23}/></button>
            <span className="detail-photo-counter">Photo {photo+1} of {photos.length}</span>
          </>}
        </div>
        {photos.length>1 && <div className="detail-thumbnails" role="group" aria-label="Vehicle photos">
          {photos.map((path,index)=><button type="button" key={path+index} aria-label={'Show photo '+(index+1)} aria-pressed={photo===index} onClick={()=>setPhoto(index)}><img src={asset(path)} alt="" width="98" height="68" loading="lazy"/></button>)}
        </div>}
      </section>
      <div className="detail-content detail-reveal">
        <div className="detail-meta"><span className={'availability '+vehicle.status}>{title(vehicle.status)}</span><span>{stockNumber}</span></div>
        <p className="overline">{[vehicle.year,vehicle.trim].filter(Boolean).join(' · ')}</p>
        <h1>{vehicle.make} {vehicle.model}</h1>
        <div className="detail-pricing"><span>Asking price</span><strong className="detail-price">{price}</strong></div>
        {['preview','offline'].includes(mode) ? <EnquiriesUnavailable/> : <div className="detail-actions">
          <button className="button dark" onClick={()=>onRequest('enquiry')}>Enquire now <ArrowRight size={16}/></button>
          <button className="button outline" onClick={()=>onRequest('test-drive')}><Calendar size={16}/> Request test drive</button>
          {vehicle.status==='available' && <button className="button outline" onClick={()=>onRequest('reservation')}>Request reservation</button>}
        </div>}
        {whatsapp && <a className="button outline detail-whatsapp" href={whatsapp} target="_blank" rel="noopener noreferrer">Ask on WhatsApp <ArrowUpRight size={16}/></a>}
      </div>
    </div>
    <div className="detail-information">
      <section className="detail-specification detail-reveal" aria-labelledby="vehicle-specs-heading">
        <h2 id="vehicle-specs-heading">Vehicle specifications</h2>
        <dl className="detail-specs">{specs.map(([label,value])=><div key={label}><dt>{label}</dt><dd className={value===ask?'spec-unknown':undefined}>{value}</dd></div>)}</dl>
      </section>
      <div className="detail-information-notes detail-reveal">
        <section className="detail-notes"><h2>About this vehicle</h2>
          {vehicle.description && <p className="preserve">{vehicle.description}</p>}
          <p className="preserve">{vehicle.service_history || 'Ask Santa Motors which service records are available for this vehicle.'}</p>
        </section>
        <section className="detail-finance"><h2>Financing enquiries</h2>
          {vehicle.financing && <p className="preserve">{vehicle.financing}</p>}
          <p>Ask Santa Motors about the deposit, repayment period and documents required. Request a written quote showing the full price and any fees.</p>
          <p>Financing terms depend on the payment option and any lender approval.</p>
        </section>
      </div>
    </div>
  </div>
}

const requestTitles = {enquiry:'Enquire about this vehicle','test-drive':'Request a test drive',reservation:'Request a reservation',valuation:'Submit a vehicle',contact:'Send a message'}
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
    const body = new FormData(event.currentTarget)
    if (!String(body.get('email') || '').trim() && !String(body.get('phone') || '').trim()) {
      setError('Enter an email address or telephone number so we can follow up.')
      return
    }
    setBusy(true)
    if (kind !== 'valuation' || !inline) body.set('kind',kind)
    if (record) body.set('vehicle_id',record.id)
    try {setResult(await api('/requests',{method:'POST',body}))}
    catch(error){setError(error.message)}
    finally{setBusy(false)}
  }
  if (['preview','offline'].includes(mode)) return <EnquiriesUnavailable/>
  if (result) return <div className="request-form" role="status"><CircleCheck size={38}/><h2>Request received</h2><p>Santa Motors will use the contact details you provided to follow up.</p><p>Reference #{result.id}</p></div>
  return <form className="request-form" onSubmit={submit}>
    {!(inline&&kind==='valuation')&&<h2>{requestTitles[kind]}</h2>}
    {record && <p>{vehicleName(record)}</p>}
    {kind==='valuation' && inline && <label>Submission type<select name="kind"><option value="consignment">List my car in the showroom</option><option value="valuation">Request a valuation only</option></select></label>}
    <label>Full name<input name="name" autoComplete="name" required maxLength="140"/></label>
    <div className="form-columns"><label>Email<input name="email" type="email" autoComplete="email" maxLength="254"/></label><label>Telephone<input name="phone" type="tel" autoComplete="tel" maxLength="36"/></label></div>
    <p className="field-hint">Provide at least one contact method.</p>
    {['reservation','test-drive'].includes(kind) && <label>Preferred date<input type="date" name="requested_at" min={today()} required/></label>}
    {kind==='valuation' && inline && <><label>Vehicle details<textarea name="car_details" required maxLength="1000" placeholder="Make, model, year, mileage and condition"/></label><label>Vehicle photos<input name="files" type="file" accept="image/png,image/jpeg,image/webp" multiple required/></label><p className="field-hint">Upload up to 8 JPEG, PNG or WebP files (5 MB each). Image links are not accepted. Approved listings appear in the showroom after review.</p></>}
    <label>Message {kind!=='contact' && <span className="optional">(optional)</span>}<textarea name="message" required={kind==='contact'} maxLength="3000" rows="3"/></label>
    <input className="honeypot" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"/>
    <Notice error>{error}</Notice>
    <button className="button dark" disabled={busy || ['preview','offline','loading'].includes(mode)}>{busy ? 'Sending…' : kind==='contact' ? 'Send message' : 'Submit request'} <ArrowRight size={17}/></button>
  </form>
}
createRoot(document.getElementById('root')).render(<App/>)
