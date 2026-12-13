import React from 'react'
import { ArrowRight,ArrowUpRight,Clock3,Mail,MapPin,Phone } from 'lucide-react'
import { asset } from './api'
import { hrefFor } from './routes'
import { HeroGallery } from './gallery'

export const showroomLink = hrefFor('/showroom')
export const listingLink = hrefFor('/contact')+'#list-your-car'

const services = [
  {title:'Explore the showroom',image:'/editorial/showroom-floor.jpg',description:'Browse current listings, compare vehicle details and enquire about a car that interests you.',href:showroomLink,action:'See available vehicles'},
  {title:'Plan a viewing',image:'/santa/contact-team.jpg',description:'Ask the Santa Motors team about a listing or arrange a time to see a vehicle in person.',href:hrefFor('/contact'),action:'Contact Santa Motors'},
  {title:'Sell your vehicle',image:'/santa/valuation.jpg',description:'Send your vehicle details and photos for a valuation or to discuss selling on consignment.',href:listingLink,action:'Submit a vehicle'},
]

const aboutPoints = [
  {title:'Wide selection',copy:'Quality vehicles for sale, with stock that is ready to view.'},
  {title:'Open 7 days a week',copy:'Convenient hours so you can visit when it works for you.'},
  {title:'Easy Gaborone access',copy:'Find us on Mogoditshane Road in Gaborone.'},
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

export function WhatsAppFloat({brand}) {
  if (!brand.whatsapp) return null
  return <a className="whatsapp-float" href={brand.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Chat with SANTA MOTORS on WhatsApp">
    <WhatsAppIcon/>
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
  return <section className="shell santa-services" aria-labelledby="santa-services-heading">
    <p className="overline" data-service-reveal>SANTA MOTORS Bw</p>
    <h2 id="santa-services-heading">Discover your next vehicle</h2>
    <p className="santa-home-lead">{brand.name} is a leading car dealer in Gaborone, Botswana, dedicated to helping you find your next vehicle. Visit us on Mogoditshane Road for quality cars and hassle-free buying.</p>
    <div className="santa-service-grid">{services.map(service=><article className="santa-service-card" key={service.title}>
      <img src={asset(service.image)} alt="" loading="eager" decoding="async" data-service-reveal/>
      <div>
        <h3 data-service-reveal>{service.title}</h3>
        <p data-service-reveal>{service.description}</p>
        <a className="text-button" href={service.href} data-service-reveal>{service.action} <ArrowUpRight size={16} aria-hidden="true"/></a>
      </div>
    </article>)}</div>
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
        <h2 data-enter>Helping you find your next vehicle.</h2>
        <p data-enter>SANTA MOTORS Bw is a leading car dealer in Gaborone, Botswana, dedicated to helping you find your next vehicle. Located conveniently on Mogoditshane Road, we offer a selection of quality vehicles for sale. Whether you are searching for used cars in Botswana or exploring options for car sales in Gaborone, our team is here to assist you.</p>
        <p data-enter>We specialise in the best of UK, Japanese and Singapore cars, and we are open 7 days a week so you can visit when it suits you.</p>
        <div className="santa-about-actions">
          <a href={showroomLink} className="button outline">Open the showroom <ArrowUpRight size={17}/></a>
          <SocialLinks brand={brand}/>
        </div>
      </div>
      <img src={asset('/editorial/about-workshop.jpg')} alt="Vehicles prepared for viewing at SANTA MOTORS" loading="eager" decoding="async" fetchPriority="high"/>
    </section>
    <section className="shell santa-about-points" aria-label="Why visit SANTA MOTORS">
      {aboutPoints.map(point=><article key={point.title}><h3>{point.title}</h3><p>{point.copy}</p></article>)}
    </section>
    <section className="shell santa-about-cta">
      <div>
        <h2>Experience hassle-free car buying in Gaborone</h2>
        <p>Connect with us on WhatsApp or call {brand.phone} to learn more about our current inventory and special offers.</p>
      </div>
      <div className="santa-about-actions">
        {brand.whatsapp && <a className="button accent" href={brand.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp us <ArrowUpRight size={17}/></a>}
        <a className="button outline" href={hrefFor('/contact')}>Visit or call <ArrowUpRight size={17}/></a>
      </div>
    </section>
  </>
}

export function ContactPage({brand,form,listingForm}){
  const location = brand.location || 'Mogoditshane Road, Gaborone, Botswana'
  return <>
    <PageHero heading="Contact us" section="contact"/>
    <section className="shell santa-contact" aria-label="Contact details">
      <div className="santa-contact-info">
        <h2>Visit Santa Motors</h2>
        <p className="contact-lead">Mogoditshane, Gaborone. Open 7 days a week for viewings, sales and consignment enquiries.</p>
        <ContactDetails brand={brand} detailed/>
        <ul className="contact-meta">
          <li><Clock3 size={19}/><div><strong>Showroom hours</strong><span>Open 7 days a week</span></div></li>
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
      <div className="footer-brand">{brandElement}<ContactDetails brand={brand}/><SocialLinks brand={brand}/></div>
      <div className="footer-nav"><strong>Explore</strong><a href={showroomLink}>Showroom <ArrowUpRight size={14}/></a><a href={hrefFor('/about')}>About us <ArrowUpRight size={14}/></a><a href={listingLink}>Submit a vehicle <ArrowUpRight size={14}/></a></div>
      <div className="footer-nav"><strong>Get in touch</strong><a href={hrefFor('/contact')}>Contact us <ArrowUpRight size={14}/></a>{brand.whatsapp && <a href={brand.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp <ArrowUpRight size={14}/></a>}<a href={'tel:'+brand.phone.replace(/\s+/g,'')}>{brand.phone} <ArrowUpRight size={14}/></a></div>
    </div>
    <div className="shell footer-bottom"><span>© {new Date().getFullYear()} {brand.name}</span><a href="https://futurifydesigns.com" rel="noopener noreferrer">Built by Futurify Designs</a></div>
  </footer>
}
