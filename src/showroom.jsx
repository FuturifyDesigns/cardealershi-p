import React from 'react'
import { ArrowRight,ArrowUpRight,Clock3,Mail,MapPin,Phone } from 'lucide-react'
import { asset } from './api'
import { hrefFor } from './routes'
import { HeroGallery } from './gallery'

export const showroomLink = hrefFor('/showroom')
export const listingLink = hrefFor('/contact')+'#list-your-car'

export function Hero({brand,availableCount=0,loading=false}){
  const countLabel=loading ? 'Loading live stock…' : availableCount===1 ? '1 vehicle ready' : availableCount+' vehicles ready'
  return <section className="hero motor-hero" aria-label={brand.name + ' showroom'}>
    <HeroGallery section="home" priority/>
    <div className="hero-shade"/>
    <div className="shell hero-inner">
      <p className="hero-kicker">{brand.location} · <span className="hero-count">{countLabel}</span></p>
      <h1>Find your<br/>next drive<span>.</span></h1>
      <p className="hero-lead">Prepared stock, transparent listings, and a team on hand for viewings, finance questions, and consignments.</p>
      <div className="hero-actions">
        <a className="button accent" href={showroomLink}>Browse vehicles <ArrowRight size={19}/></a>
        <a className="button outline light" href={listingLink}>Submit your car <ArrowUpRight size={17}/></a>
      </div>
    </div>
  </section>
}

export function HomeIntro({brand,availableCount=0,loading}){
  return <>
    <section className="shell home-stats" aria-label="Showroom highlights">
      <div className="home-stat home-card"><strong>{loading ? '—' : availableCount}</strong><span>Available now</span><small>Updates live when stock is approved</small></div>
      <div className="home-stat home-card"><strong>Same day</strong><span>Enquiry follow-up</span><small>Test drives & reservations from each listing</small></div>
      <div className="home-stat home-card"><strong>Mon–Sat</strong><span>Showroom hours</span><small>08:00–17:00 weekdays · 09:00–13:00 Saturday</small></div>
      <div className="home-stat home-card"><strong>Photos</strong><span>Upload only</span><small>Seller submissions reviewed before listing</small></div>
    </section>
    <section className="shell home-intro" aria-label={'About '+brand.name}>
      <div className="home-intro-copy">
        <p className="overline">{brand.location}</p>
        <h2>{brand.name} showroom</h2>
        <p className="home-lead">A single place to explore verified stock, book a viewing, request a test drive, or send your vehicle for consignment. Every public listing is backed by the team’s review workflow—not scraped links or stale ads.</p>
        <div className="home-contact-chips">
          {brand.phone && <a href={'tel:'+brand.phone.replace(/\s+/g,'')}><Phone size={16}/>{brand.phone}</a>}
          {brand.email && <a href={'mailto:'+brand.email}><Mail size={16}/>{brand.email}</a>}
          <span><Clock3 size={16}/> Mon–Fri 08:00–17:00</span>
        </div>
        <div className="home-intro-actions">
          <a className="button outline" href={showroomLink}>View the showroom <ArrowUpRight size={17}/></a>
          <a className="text-button" href={hrefFor('/contact')}>Contact the team <ArrowRight size={15}/></a>
        </div>
      </div>
      <ul className="home-points">
        <li className="home-point home-card"><strong>Live inventory</strong><span>What you see in the showroom is what we have on the floor right now—updated as cars arrive and leave.</span></li>
        <li className="home-point home-card"><strong>Viewings on request</strong><span>Open any listing to ask a question, book a viewing, or request a test drive at a time that suits you.</span></li>
        <li className="home-point home-card"><strong>Sell your car</strong><span>Send us photos and details of your vehicle. We review it and, if it is a fit, list it in the showroom for you.</span></li>
      </ul>
    </section>
    <section className="shell home-steps" aria-label="How it works">
      <h2 className="home-steps-title">How buying or selling works</h2>
      <ol className="home-steps-list">
        <li className="home-step home-card"><span>01</span><div><strong>Browse or submit</strong><p>Explore available cars or send your vehicle with photos for review.</p></div></li>
        <li className="home-step home-card"><span>02</span><div><strong>Speak with the team</strong><p>We confirm availability, arrange viewings, and talk finance or trade-in options.</p></div></li>
        <li className="home-step home-card"><span>03</span><div><strong>Drive away</strong><p>Reserved and sold vehicles leave the live showroom immediately for other buyers.</p></div></li>
      </ol>
    </section>
  </>
}

export function PageHero({heading,section}){
  return <section className={'page-hero page-hero-'+section}>
    <HeroGallery section={section} priority/>
    <div className="shell"><h1 data-enter>{heading}</h1></div>
  </section>
}

export function About({brand}){
  return <>
    <PageHero heading="About us" section="about"/>
    <section className="shell editorial" aria-label={'About ' + brand.name}>
      <div><h2>Prepared stock, clear process.</h2><p>{brand.name} prepares vehicles for viewing in {brand.location}. The showroom is updated as stock is approved, so buyers see what is actually available.</p><a href={showroomLink} className="button outline">Open the showroom <ArrowUpRight size={17}/></a></div>
      <img src={asset('/cars/hero.jpg')} alt="Silver SUV parked against a wooded hillside" loading="eager" decoding="async" fetchPriority="high"/>
    </section>
  </>
}

export function ContactPage({brand,form,listingForm}){
  return <>
    <PageHero heading="Contact us" section="contact"/>
    <section className="shell sell-page contact-page" aria-label="Contact details">
      <div>
        <h2>Visit or message the team</h2>
        <p className="contact-lead">Ask about a vehicle, book a viewing, or get help with financing. We reply during showroom hours.</p>
        <ContactDetails brand={brand} detailed/>
        <ul className="contact-meta">
          <li><Clock3 size={18}/><div><strong>Showroom hours</strong><span>Mon–Fri 08:00–17:00 · Sat 09:00–13:00 · Closed Sunday</span></div></li>
          <li><MapPin size={18}/><div><strong>Appointments</strong><span>Walk-ins are welcome. For test drives, bring a valid licence and book ahead when you can.</span></div></li>
        </ul>
      </div>
      {form}
    </section>
    <section className="shell listing-form contact-listing" id="list-your-car" tabIndex={-1} aria-label="Submit a vehicle">
      <div>
        <h2>Submit a vehicle</h2>
        <p className="listing-copy">Send photos and details for consignment or a valuation. The Manager reviews the request and publishes approved cars to the showroom.</p>
      </div>
      {listingForm}
    </section>
  </>
}

export function ContactDetails({brand,detailed=false}){
  return <address className={'contact-details'+(detailed?' contact-details-rich':'')}>
    <span><MapPin size={19}/> {brand.location}</span>
    {brand.phone && <a href={'tel:'+brand.phone.replace(/\s+/g,'')}><Phone size={18}/> {brand.phone}</a>}
    {brand.email && <a href={'mailto:'+brand.email}><Mail size={18}/> {brand.email}</a>}
  </address>
}

export function Footer({brand,brandElement}){
  return <footer className="site-footer">
    <div className="shell footer-grid">
      <div className="footer-brand">{brandElement}<ContactDetails brand={brand}/></div>
      <div className="footer-nav"><strong>Explore</strong><a href={showroomLink}>Showroom <ArrowUpRight size={14}/></a><a href={hrefFor('/about')}>About us <ArrowUpRight size={14}/></a><a href={listingLink}>Submit a vehicle <ArrowUpRight size={14}/></a></div>
      <div className="footer-nav"><strong>Get in touch</strong><a href={hrefFor('/contact')}>Contact us <ArrowUpRight size={14}/></a></div>
    </div>
    <div className="shell footer-bottom"><span>© {new Date().getFullYear()} {brand.name}</span><a href="https://futurifydesigns.com" rel="noopener noreferrer">Futurify Designs</a></div>
  </footer>
}