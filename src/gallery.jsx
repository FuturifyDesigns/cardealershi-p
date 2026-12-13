import React,{useEffect,useRef,useState} from 'react'
import {asset} from './api'

const heroImages={
  home:['/editorial/home-road.jpg','/editorial/home-night.jpg'],
  showroom:['/editorial/showroom-floor.jpg','/editorial/showroom-collection.jpg'],
  about:['/editorial/about-workshop.jpg','/editorial/about-detail.jpg'],
  sell:['/editorial/sell-keys.jpg','/editorial/sell-interior.jpg'],
  contact:['/editorial/contact-arrival.jpg','/editorial/contact-city.jpg'],
  staff:['/editorial/staff-garage.jpg','/editorial/staff-drive.jpg'],
}

export function AutoGallery({photos,label,priority=false,interval=5500}){
  const frame=useRef(null)
  const [index,setIndex]=useState(0)
  const [onscreen,setOnscreen]=useState(false)
  useEffect(()=>{
    if(photos.length<2)return
    const observer=new IntersectionObserver(([entry])=>setOnscreen(entry.isIntersecting),{threshold:.12})
    observer.observe(frame.current)
    return ()=>observer.disconnect()
  },[photos.length])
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
    {photos.map((photo,i)=><img key={photo+i} className={i===index%photos.length?'gallery-current':''} src={asset(photo)} alt="" loading={(priority&&i===0)||i===index&&onscreen?'eager':'lazy'} fetchPriority={priority&&i===0?'high':'auto'}/>)}
  </div>
}

export function HeroGallery({section,priority=false}){
  return <AutoGallery photos={heroImages[section]} priority={priority} interval={6500}/>
}
