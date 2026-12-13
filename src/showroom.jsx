import React from 'react'
import { ArrowRight,ArrowUpRight,Clock3,Mail,MapPin,Phone } from 'lucide-react'
import { asset } from './api'
import { hrefFor } from './routes'
import { HeroGallery } from './gallery'

export const showroomLink = hrefFor('/showroom')
export const listingLink = hrefFor('/contact')+'#list-your-car'

const models = [
  {name:'Toyota Hilux',style:'Double-cab pickup',image:'/santa/hilux.jpg',description:'A practical option for work, towing and weekends outside town.'},
  {name:'Mercedes-Benz C-Class',style:'Executive sedan',image:'/santa/mercedes.jpg',description:'A comfortable sedan for weekday commutes and longer drives.'},
  {name:'BMW 3 Series',style:'Sport sedan',image:'/santa/bmw.jpg',description:'A compact executive sedan with an emphasis on driving feel.'},
]

export function Hero({brand}){
  return <section className="hero motor-hero santa-hero" aria-label={brand.name}>
    <HeroGallery section="home" priority/>
    <div className="hero-shade"/>
    <div className="shell hero-inner">
      <div className="santa-hero-copy">
        <span className="santa-location"><MapPin size={14}/> {brand.location || 'Gaborone, Botswana'}</span>
        <h1 className="hero-brand">{brand.name}</h1>
        <p className="hero-lead">Find the right car for your next drive, from everyday pickups to executive sedans.</p>
        <div className="hero-actions">
          <a className="button accent" href={showroomLink}>Browse showroom <ArrowRight size={19}/></a>
          <a className="button outline light" href={hrefFor('/contact')}>Contact us <ArrowUpRight size={17}/></a>
        </div>
      </div>
    </div>
  </section>
}

export function HomeIntro(){
  return <section className="shell santa-models" aria-labelledby="santa-models-heading">
    <div className="santa-section-heading">
      <div><h2 id="santa-models-heading">Find your kind of drive</h2><p>Model examples for buyers in Botswana. Check the showroom for current stock.</p></div>
      <a className="text-button" href={showroomLink}>See available vehicles <ArrowUpRight size={16}/></a>
    </div>
    <div className="santa-model-grid">{models.map(model=><article className="santa-model-card" key={model.name}>
      <img src={asset(model.image)} alt={'Illustration of a '+model.name} loading="eager" decoding="async"/>
      <div><span>{model.style}</span><h3>{model.name}</h3><p>{model.description}</p></div>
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
    <section className="shell editorial" aria-label={'About ' + brand.name}>
      <div><h2>Prepared stock, clear process.</h2><p>{brand.name} prepares vehicles for viewing in {brand.location}. The showroom is updated as stock is approved, so buyers see what is actually available.</p><a href={showroomLink} className="button outline">Open the showroom <ArrowUpRight size={17}/></a></div>
      <img src={asset('/cars/hero.jpg')} alt="Silver SUV parked against a wooded hillside" loading="eager" decoding="async" fetchPriority="high"/>
    </section>
  </>
}

export function ContactPage({brand,form,listingForm}){
  return <>
    <PageHero heading="Contact us" section="contact"/>
    <section className="shell santa-contact" aria-label="Contact details">
      <div className="santa-contact-info">
        <h2>Visit Santa Motors</h2>
        <ContactDetails brand={brand} detailed/>
        <ul className="contact-meta">
          <li><Clock3 size={19}/><div><strong>Showroom hours</strong><span>Monday to Friday 08:00–17:00<br/>Saturday 09:00–13:00</span></div></li>
        </ul>
        {brand.location&&<a className="button outline" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(brand.location)} target="_blank" rel="noreferrer">View map <ArrowUpRight size={16}/></a>}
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
      <div className="footer-brand">{brandElement}<ContactDetails brand={brand}/></div>
      <div className="footer-nav"><strong>Explore</strong><a href={showroomLink}>Showroom <ArrowUpRight size={14}/></a><a href={hrefFor('/about')}>About us <ArrowUpRight size={14}/></a><a href={listingLink}>Submit a vehicle <ArrowUpRight size={14}/></a></div>
      <div className="footer-nav"><strong>Get in touch</strong><a href={hrefFor('/contact')}>Contact us <ArrowUpRight size={14}/></a></div>
    </div>
    <div className="shell footer-bottom"><span>© {new Date().getFullYear()} {brand.name}</span><a href="https://futurifydesigns.com" rel="noopener noreferrer">Built by Futurify Designs</a></div>
  </footer>
}