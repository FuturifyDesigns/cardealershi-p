import React from 'react'
import { ArrowRight,ArrowUpRight,Mail,MapPin,Phone } from 'lucide-react'
import { asset } from './api'
import { HeroGallery } from './gallery'

export const showroomLink = '#/showroom'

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
export function ContactDetails({brand}){
  return <address className="contact-details">
    <span><MapPin size={19}/> {brand.location}</span>
    {brand.phone && <a href={'tel:'+brand.phone}><Phone size={18}/> {brand.phone}</a>}
    {brand.email && <a href={'mailto:'+brand.email}><Mail size={18}/> {brand.email}</a>}
  </address>
}
export function Footer({brand,staffLink,brandElement}){
  return <footer className="site-footer">
    <div className="shell footer-grid">
      <div className="footer-brand">{brandElement}<ContactDetails brand={brand}/></div>
      <div className="footer-nav"><strong>Explore</strong><a href={showroomLink}>Showroom</a><a href="#/about">About us</a></div>
      <div className="footer-nav"><strong>Get in touch</strong><a href="#/contact">Contact us <ArrowUpRight size={14}/></a>{staffLink&&<a href={staffLink}>Staff sign in <ArrowUpRight size={14}/></a>}</div>
    </div>
    <div className="shell footer-bottom"><span>© {new Date().getFullYear()} {brand.name}</span><a href="https://futurifydesigns.com">Futurify Designs <ArrowUpRight size={13}/></a></div>
  </footer>
}
