import React,{useEffect,useRef,useState} from 'react'
import {asset} from './api'

export const heroImages={
  home:['/santa/yard-home.jpg','/santa/yard-home-alt.jpg'],
  showroom:['/santa/yard-showroom.jpg','/santa/yard-showroom-alt.jpg'],
  about:['/santa/about-hero-workshop.jpg','/santa/about-hero-team.jpg'],
  contact:['/santa/contact-hero-welcome.jpg','/santa/contact-hero-arrival.jpg'],
  staff:['/santa/yard-staff.jpg','/santa/yard-staff-alt.jpg'],
}

const warmed=new Set()
export function warmImages(paths=[]){
  for(const path of paths){
    const src=asset(path)
    if(!src||warmed.has(src))continue
    warmed.add(src)
    const image=new Image()
    image.decoding='async'
    image.src=src
  }
}

export function AutoGallery({photos,label,priority=false,interval=5500}){
  const frame=useRef(null)
  const [index,setIndex]=useState(0)
  const [onscreen,setOnscreen]=useState(priority)
  useEffect(()=>{warmImages(photos)},[photos])
  useEffect(()=>{
    if(priority||photos.length<2||!frame.current)return
    const observer=new IntersectionObserver(([entry])=>setOnscreen(entry.isIntersecting),{threshold:.12})
    observer.observe(frame.current)
    return ()=>observer.disconnect()
  },[photos.length,priority])
  useEffect(()=>{
    if(!onscreen||photos.length<2)return
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer
    const resume=()=>{
      clearInterval(timer)
      if(!motion.matches&&!document.hidden)timer=setInterval(()=>setIndex(value=>(value+1)%photos.length),interval)
    }
    resume()
    motion.addEventListener('change',resume)
    document.addEventListener('visibilitychange',resume)
    return ()=>{
      clearInterval(timer)
      motion.removeEventListener('change',resume)
      document.removeEventListener('visibilitychange',resume)
    }
  },[onscreen,photos.length,interval])
  return <div ref={frame} className="auto-gallery" role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}>
    {photos.map((photo,i)=><img key={photo+i} className={i===index%photos.length?'gallery-current':''} src={asset(photo)} alt="" loading="eager" decoding={priority&&i===0?'sync':'async'} fetchPriority={priority&&i===0?'high':'auto'}/>)}
  </div>
}

export function HeroGallery({section,priority=false}){
  useEffect(()=>{warmImages(heroImages[section]||[])},[section])
  return <AutoGallery photos={heroImages[section]} priority={priority} interval={6500}/>
}
