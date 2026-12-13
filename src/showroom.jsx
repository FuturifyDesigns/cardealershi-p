import React from 'react'
import { ArrowRight,ArrowUpRight,Clock3,Mail,MapPin,Phone } from 'lucide-react'
import { asset } from './api'
import { hrefFor } from './routes'
import { HeroGallery } from './gallery'

export const showroomLink = hrefFor('/showroom')

export function Hero(){
  return <section className="hero motor-hero" aria-label="Motorhouse showroom">
    <HeroGallery section="home" priority/>
    <div className="hero-shade"/>
    <div className="shell hero-inner">
      <h1 data-enter>Find your<br/>next drive<span>.</span></h1>
      <div className="hero-actions" data-enter><a className="button accent" href={showroomLink}>Browse vehicles <ArrowRight size={19}/></a></div>
    </div>
  </section>
}

export function HomeIntro({brand}){
  return <section className="shell home-intro" aria-label={'About '+brand.name}>
    <div data-enter>
      <p className="overline">{brand.location}</p>
      <h2>{brand.name} showroom</h2>
      <p>Browse available stock, arrange a viewing or test drive, and speak with the team about financing or trading in your current car.</p>
      <div className="home-intro-actions">
        <a className="button outline" href={showroomLink}>View the showroom <ArrowUpRight size={17}/></a>
        <a className="text-button" href={hrefFor('/contact')}>Contact the team <ArrowRight size={15}/></a>
      </div>
    </div>
    <ul className="home-points" data-enter>
      <li><strong>Live inventory</strong><span>Listings update as vehicles are approved for the floor.</span></li>
      <li><strong>Viewings on request</strong><span>Book a visit or test drive from any vehicle page.</span></li>
      <li><strong>Sell through the showroom</strong><span>Submit your car with photos for review and listing.</span></li>
    </ul>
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
    <section className="shell editorial" aria-label="About Motorhouse">
      <div><h2>Prepared stock, clear process.</h2><p>{brand.name} prepares vehicles for viewing in {brand.location}. The showroom is updated as stock is approved, so buyers see what is actually available.</p><a href={showroomLink} className="button outline">Open the showroom <ArrowUpRight size={17}/></a></div>
      <img src={asset('/cars/hero.jpg')} alt="Silver SUV parked against a wooded hillside" loading="eager" decoding="async" fetchPriority="high"/>
    </section>
  </>
}

export function ContactPage({brand,form}){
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
  </>
}

export function ContactDetails({brand,detailed=false}){
  return <address className={'contact-details'+(detailed?' contact-details-rich':'')}>
    <span><MapPin size={19}/> {brand.location}</span>
    {brand.phone && <a href={'tel:'+brand.phone.replace(/\s+/g,'')}><Phone size={18}/> {brand.phone}</a>}
    {brand.email && <a href={'mailto:'+brand.email}><Mail size={18}/> {brand.email}</a>}
  </address>
}
export function Footer({brand,staffLink,brandElement}){
  return <footer className="site-footer">
    <div className="shell footer-grid">
      <div className="footer-brand">{brandElement}<ContactDetails brand={brand}/></div>
      <div className="footer-nav"><strong>Explore</strong><a href={showroomLink}>Showroom</a><a href={hrefFor('/about')}>About us</a></div>
      <div className="footer-nav"><strong>Get in touch</strong><a href={hrefFor('/contact')}>Contact us <ArrowUpRight size={14}/></a>{staffLink&&<a href={staffLink}>Sign in <ArrowUpRight size={14}/></a>}</div>
    </div>
    <div className="shell footer-bottom"><span>© {new Date().getFullYear()} {brand.name}</span><a href="https://futurifydesigns.com">Futurify Designs <ArrowUpRight size={13}/></a></div>
  </footer>
}
