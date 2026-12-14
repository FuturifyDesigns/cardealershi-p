import React,{useEffect,useState} from 'react'
import { ArrowRight,ArrowUpRight,Clock3,Mail,MapPin,Phone } from 'lucide-react'
import { asset } from './api'
import { hrefFor } from './routes'
import { HeroGallery,useAutoAdvance,warmImages } from './gallery'
import { publicSettings } from './sample'

export const showroomLink = hrefFor('/showroom')
export const listingLink = hrefFor('/contact')+'#list-your-car'

const services = [
  {title:'Explore the showroom',image:'/santa/service-showroom.jpg',description:'Browse current listings and compare vehicle details and prices.',href:showroomLink,action:'See available vehicles'},
  {title:'Plan a viewing',image:'/santa/service-viewing.jpg',description:'Ask about a vehicle or arrange a time to see it in person.',href:hrefFor('/contact'),action:'Contact Santa Motors'},
  {title:'Sell your vehicle',image:'/santa/service-valuation.jpg',description:'Send details and photos for a valuation or consignment review.',href:listingLink,action:'Submit a vehicle'},
]

const aboutPoints = [
  {title:'Browse available stock',copy:'Check the showroom for current prices, photos and specifications. To sell a car, submit it for valuation or consignment.',image:'/santa/about-step-browse.jpg'},
  {title:'Inspect and test drive',copy:'Arrange a viewing and ask about condition, available service records and vehicle paperwork.',image:'/santa/about-step-view.jpg'},
  {title:'Review a written quote',copy:'Ask for the full price, deposit, balance, fees and payment terms in writing.',image:'/santa/about-step-quote.jpg'},
  {title:'Complete the handover',copy:'Review the sale documents and keep your payment receipts. Contact the team if you have questions after collection.',image:'/santa/about-step-handover.jpg'},
]

function FacebookIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
    <path d="M14 9h3V6h-3c-2.2 0-4 1.8-4 4v2H8v3h2v7h3v-7h3l1-3h-4v-2c0-.6.4-1 1-1Z"/>
  </svg>
}

function TikTokIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
    <path d="M16.6 5.8A5.5 5.5 0 0 0 14.2 3h-3v13.3a2.6 2.6 0 1 1-2.6-2.6c.2 0 .5 0 .7.1V10a6.3 6.3 0 1 0 5.6 6.3V10a8.4 8.4 0 0 0 4.9 1.6V8.4A5.5 5.5 0 0 1 16.6 5.8Z"/>
  </svg>
}

function WhatsAppIcon({size=22}) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="currentColor">
    <path d="M12 2a10 10 0 0 0-8.7 15L2 22l5.2-1.4A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3.1.8.8-3-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.5.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-2-1.2 7.4 7.4 0 0 1-1.4-1.7c-.1-.3 0-.4.1-.5l.4-.4.2-.4c.1-.1 0-.3 0-.4l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3s-.8.8-.8 1.9.8 2.2.9 2.4a10 10 0 0 0 3.8 3.6c1.4.8 2 .9 2.7.8.4-.1 1.4-.6 1.6-1.1s.2-1 .1-1.1-.2-.2-.4-.3Z"/>
  </svg>
}

export function SocialLinks({brand,label='Follow SANTA MOTORS'}) {
  const links = [
    brand.facebook && {href:brand.facebook,label:'Facebook',icon:<FacebookIcon/>},
    brand.tiktok && {href:brand.tiktok,label:'TikTok',icon:<TikTokIcon/>},
  ].filter(Boolean)
  if (!links.length) return null
  return <nav className="social-links" aria-label={label}>
    {links.map(item=><a key={item.label} href={item.href} target="_blank" rel="noopener noreferrer" aria-label={item.label}>{item.icon}</a>)}
  </nav>
}

export function whatsappLink(brand,message='Hi Santa Motors, I’d like to enquire about your vehicles. Could you please help me?'){
  if(!/^https:\/\/wa\.me\/[1-9]\d{7,14}\/?$/.test(brand.whatsapp || ''))return null
  const url=new URL(brand.whatsapp)
  url.searchParams.set('text',message)
  return url.href
}

export function WhatsAppFloat({brand}) {
  const url=whatsappLink(brand)
  if (!url) return null
  return <a className="whatsapp-float" href={url} target="_blank" rel="noopener noreferrer" aria-label="Chat with SANTA MOTORS on WhatsApp">
    <WhatsAppIcon size={29}/>
  </a>
}

function mapEmbed(location) {
  return 'https://maps.google.com/maps?q='+encodeURIComponent(location)+'&z=15&output=embed'
}

export function Hero({brand}){
  return <section className="hero motor-hero santa-hero" aria-label={brand.name}>
    <HeroGallery section="home" priority/>
    <div className="hero-shade"/>
    <div className="shell hero-inner">
      <div className="santa-hero-copy">
        <span className="santa-location" data-hero-reveal><MapPin size={14}/> {brand.location}</span>
        <h1 className="hero-brand" data-hero-reveal>{brand.name}</h1>
        <p className="hero-lead" data-hero-reveal>Best of UK, Japanese & Singapore cars in Gaborone.</p>
        <div className="hero-actions">
          <a className="button accent" href={showroomLink} data-hero-reveal>Browse showroom <ArrowRight size={19}/></a>
          <a className="button outline light" href={hrefFor('/contact')} data-hero-reveal>Contact us <ArrowUpRight size={17}/></a>
        </div>
      </div>
    </div>
  </section>
}

export function HomeIntro({brand}){
  const [hovered,setHovered]=useState(false)
  const [focused,setFocused]=useState(false)
  const {frame,index}=useAutoAdvance(services.length,{paused:hovered||focused,interval:5000})
  const service=services[index]
  useEffect(()=>{warmImages(services.map(item=>item.image))},[])
  return <section className="shell santa-services" aria-labelledby="santa-services-heading">
    <div className="santa-services-intro">
      <h2 id="santa-services-heading">What we do</h2>
      <p className="santa-home-lead">Buy, view or sell a vehicle with {brand.name} in Gaborone.</p>
    </div>
    <div className="santa-service-carousel" ref={frame} aria-live="off"
      onPointerEnter={event=>{if(event.pointerType==='mouse')setHovered(true)}}
      onPointerLeave={()=>setHovered(false)}
      onFocus={()=>setFocused(true)}
      onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false)}}>
      <article className="santa-service-card" key={service.title}>
        <div className="santa-service-photo"><img src={asset(service.image)} width="764" height="508" alt="" loading="eager" decoding="async"/></div>
        <div className="santa-service-copy">
          <h3>{service.title}</h3>
          <p>{service.description}</p>
          <a className="text-button" href={service.href}>{service.action} <ArrowUpRight size={16} aria-hidden="true"/></a>
        </div>
      </article>
    </div>
  </section>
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
    <section className="shell editorial santa-about" aria-label={'About ' + brand.name}>
      <div>
        <p className="overline" data-enter>Automotive dealership · Gaborone</p>
        <h2 data-enter>Meet Santa Motors</h2>
        <p data-enter>{brand.name} is a Gaborone dealership that helps customers find and view vehicles, ask about payment options, and submit cars for valuation or consignment.</p>
        <p data-enter>Our focus is imported vehicles from the UK, Japan and Singapore. Each published listing shows the condition and details of the vehicle on offer.</p>
        <div className="santa-about-actions">
          <a href={showroomLink} className="button outline">Open the showroom <ArrowUpRight size={17}/></a>
        </div>
      </div>
      <img src={asset('/santa/about-paperwork.jpg')} alt="Illustration of dealership staff reviewing vehicle paperwork" loading="eager" decoding="async"/>
    </section>
    <section className="shell santa-buying" aria-labelledby="buying-heading">
      <h2 id="buying-heading">How buying works</h2>
      <ol className="santa-about-points">
        {aboutPoints.map(point=><li key={point.title}>
          <article className="santa-about-branch" data-scroll-card>
            <div className="santa-about-photo"><img data-scroll-image src={asset(point.image)} width="764" height="508" alt="" loading="eager" decoding="async"/></div>
            <div className="santa-about-copy"><h3 data-scroll-item>{point.title}</h3><p data-scroll-item>{point.copy}</p></div>
          </article>
        </li>)}
      </ol>
    </section>
    <section className="shell santa-about-cta">
      <div>
        <h2>Experience hassle-free car buying in Gaborone</h2>
        <p>Ask about a listing, arrange a viewing or enquire about selling your vehicle.</p>
      </div>
      <div className="santa-about-actions">
        <a className="button outline" href={hrefFor('/contact')}>Visit or call <ArrowUpRight size={17}/></a>
      </div>
    </section>
  </>
}

export function ContactPage({brand,form,listingForm}){
  const location = brand.map_location || brand.location
  return <>
    <PageHero heading="Contact us" section="contact"/>
    <section className="shell santa-contact" aria-label="Contact details">
      <div className="santa-contact-info">
        <h2>Visit Santa Motors</h2>
        <p className="contact-lead">Contact the team for viewings, sales and consignment enquiries.</p>
        <ContactDetails brand={brand} detailed/>
        <ul className="contact-meta">
          <li><Clock3 size={19}/><div><strong>Showroom hours</strong><span className="santa-hours">{brand.hours || publicSettings.hours}</span></div></li>
        </ul>
        <SocialLinks brand={brand} label="SANTA MOTORS on social media"/>
        <div className="santa-map-wrap">
          <iframe className="santa-map" title={'Map of '+location} src={mapEmbed(location)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen/>
        </div>
        <a className="button outline" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(location)} target="_blank" rel="noreferrer">Open in Google Maps <ArrowUpRight size={16}/></a>
      </div>
      <div className="santa-contact-form">{form}</div>
    </section>
    <section className="shell santa-contact santa-listing" id="list-your-car" tabIndex={-1} aria-label="Submit a vehicle">
      <div className="santa-listing-intro">
        <img src={asset('/santa/valuation.jpg')} alt="A dealership adviser reviewing a vehicle" loading="eager" decoding="async"/>
        <div><h2>Sell your vehicle</h2><p>Send details and photos for a valuation or consignment review.</p></div>
      </div>
      <div className="santa-contact-form">{listingForm}</div>
    </section>
  </>
}

export function ContactDetails({brand,detailed=false,plainPhone=false}){
  return <address className={'contact-details'+(detailed?' contact-details-rich':'')}>
    <span><MapPin size={19}/> {brand.location}</span>
    {brand.phone && (plainPhone ? <span><Phone size={18}/> {brand.phone}</span> :
      <a href={'tel:'+brand.phone.replace(/\s+/g,'')}><Phone size={18}/> {brand.phone}</a>)}
    {brand.email && <a href={'mailto:'+brand.email}><Mail size={18}/> {brand.email}</a>}
  </address>
}

export function Footer({brand,brandElement}){
  return <footer className="site-footer">
    <div className="shell footer-grid">
      <div className="footer-brand">{brandElement}<p>Find your next drive.</p></div>
      <div className="footer-nav"><strong>Explore</strong><a href={showroomLink}>Showroom <ArrowUpRight size={14}/></a><a href={hrefFor('/about')}>About us <ArrowUpRight size={14}/></a><a href={listingLink}>Submit a vehicle <ArrowUpRight size={14}/></a></div>
      <div className="footer-nav footer-contact">
        <strong>Get in touch</strong>
        <ContactDetails brand={brand} plainPhone/>
        <p className="santa-hours">{brand.hours || publicSettings.hours}</p>
        <SocialLinks brand={brand}/>
      </div>
    </div>
    <div className="shell footer-bottom"><span>© {new Date().getFullYear()} {brand.name}</span><a href="https://futurifydesigns.com" rel="noopener noreferrer">Built by Futurify Designs</a></div>
  </footer>
}
