import React,{useState} from 'react'
import { ArrowDown,ArrowLeft,ArrowRight,ArrowUpRight,Mail,MapPin,Phone } from 'lucide-react'
import { asset } from './api'

const slides = [
  {photo:'/cars/road.jpg',position:'center 57%',name:'McLaren 720S'},
  {photo:'/cars/utility.jpg',position:'center 56%',name:'Porsche Panamera Turbo'},
  {photo:'/cars/hero.jpg',position:'center 67%',name:'Nissan Murano'},
]
export const showroomLink = '#/showroom'

export function Hero(){
  const [index,setIndex]=useState(0)
  const move=amount=>setIndex(value=>(value+amount+slides.length)%slides.length)
  return <section className="hero motor-hero" aria-label="Motorhouse showroom">
    {slides.map((slide,i)=><img key={slide.photo} className={'hero-frame '+(i===index?'current':'')} src={asset(slide.photo)} alt="" style={{objectPosition:slide.position}} loading={i===0?'eager':'lazy'} fetchPriority={i===0?'high':'auto'}/>)}
    <div className="hero-shade"/>
    <div className="shell hero-inner">
      <h1 data-enter>Find your<br/>next drive<span>.</span></h1>
      <div className="hero-actions" data-enter><a className="button accent" href={showroomLink}>Browse vehicles <ArrowRight size={19}/></a></div>
    </div>
    <div className="hero-console shell">
      <a href="#browse" className="hero-scroll"><ArrowDown size={17}/> Explore</a>
      <div className="hero-selection">
        <span className="hero-caption" aria-live="polite">{slides[index].name}</span>
        <div className="hero-controls"><button className="icon-button" aria-label="Previous vehicle photo" onClick={()=>move(-1)}><ArrowLeft size={19}/></button><button className="icon-button" aria-label="Next vehicle photo" onClick={()=>move(1)}><ArrowRight size={19}/></button></div>
      </div>
    </div>
  </section>
}

export function PageHero({heading,photo,children}){
  return <section className={'page-hero '+(photo?'with-photo':'')} style={photo?{backgroundImage:'url('+asset(photo)+')'}:undefined}>
    <div className="shell"><h1 data-enter>{heading}</h1>{children}</div>
  </section>
}

export function About({brand}){
  return <>
    <PageHero heading="About us" photo="/cars/utility.jpg"/>
    <section className="shell editorial" aria-label="About Motorhouse">
      <div><h2>A place to start your next drive.</h2><p>{brand.name} is a vehicle showroom based in {brand.location}. Browse the collection, ask about a vehicle or arrange a viewing.</p><p>Have a car of your own to sell? Share its details and photos for a valuation or ask about consignment.</p><a href={showroomLink} className="button outline">Explore the showroom <ArrowUpRight size={17}/></a></div>
      <img src={asset('/cars/hero.jpg')} alt="Silver SUV parked against a wooded hillside" loading="lazy"/>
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
      <div className="footer-nav"><strong>Explore</strong><a href={showroomLink}>Showroom</a><a href="#/sell">Sell your car</a><a href="#/about">About us</a></div>
      <div className="footer-nav"><strong>Get in touch</strong><a href="#/contact">Contact us <ArrowUpRight size={14}/></a>{staffLink&&<a href={staffLink}>Staff sign in <ArrowUpRight size={14}/></a>}</div>
    </div>
    <div className="shell footer-bottom"><span>© {new Date().getFullYear()} {brand.name}</span><a href="https://futurifydesigns.com">Futurify Designs <ArrowUpRight size={13}/></a></div>
  </footer>
}
