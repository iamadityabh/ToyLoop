'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, CalendarDays, Check, CircleCheck, Heart, Leaf, PackageOpen, Search, Sparkles, Truck } from 'lucide-react';
import { api, money, Toy } from './client-api';

export function Hero() {
  return <section className="hero" aria-label="ToyLoop introduction">
    <div className="hero-copy">
      <div className="eyebrow"><span className="eyebrow-spark"><Sparkles size={14}/></span> THE PREMIUM TOY LIBRARY</div>
      <h1>Play more.<br/><span>Own less.</span></h1>
      <p>Big adventures for little explorers. Rent premium toys your kids will love, for as long as they love them.</p>
      <div className="hero-actions"><Link className="button primary" href="/toys">Explore toys <ArrowRight size={19}/></Link><Link className="button subtle" href="#how-it-works">How it works</Link></div>
      <div className="hero-proof"><span><CircleCheck size={17}/> Premium toys</span><i/><span><Leaf size={17}/> More sustainable</span></div>
    </div>
    <div className="hero-art" aria-hidden="true">
      <div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/>
      <span className="art-star star-one">✦</span><span className="art-star star-two">✧</span><span className="art-star star-three">✦</span>
      <img src="/toys/ride-on.svg" alt="" className="hero-car"/>
      <div className="hero-float"><span className="float-icon"><Heart size={17} fill="currentColor"/></span><span><small>FEATURED TOY</small><strong>Electric Explorer</strong></span></div>
    </div>
  </section>;
}

export function ToyCard({toy}:{toy:Toy}) {
  const start = toy.prices.find(p=>p.durationDays===7)?.price ?? Math.min(...toy.prices.map(p=>p.price));
  return <Link href={`/toys/${toy.id}`} className="toy-card">
    <div className={`toy-art art-${toy.slug}`}>
      <div className="art-disc"/><img src={toy.imageUrl} alt={toy.name} loading="lazy"/>
      <span className={`availability ${toy.available ? '' : 'unavailable'}`}><i/>{toy.available ? 'Available' : toy.isListed ? 'Rented' : 'Unavailable'}</span>
    </div>
    <div className="toy-card-body">
      <div className="card-category">{toy.category} <span>·</span> Ages {toy.minAge}–{toy.maxAge}</div>
      <div className="card-title"><h3>{toy.name}</h3><span className="card-arrow"><ArrowUpRight size={18}/></span></div>
      <div className="card-price"><strong>{Number.isFinite(start) ? money(start) : '—'}</strong><span> / 7 days</span></div>
    </div>
  </Link>;
}
export function Catalog({featured=false}:{featured?:boolean}) {
  const [toys,setToys] = useState<Toy[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [query,setQuery] = useState('');
  const [category,setCategory] = useState('All toys');
  const [available,setAvailable] = useState(false);
  useEffect(()=>{api<{toys:Toy[]}>('/api/toys').then(d=>setToys(d.toys)).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
  const categories = useMemo(()=>['All toys',...Array.from(new Set(toys.map(t=>t.category)))],[toys]);
  const filtered = useMemo(()=>toys.filter(t=>(category==='All toys'||t.category===category) && (!available||t.available) && `${t.name} ${t.description} ${t.category}`.toLowerCase().includes(query.toLowerCase().trim())),[toys,category,available,query]);
  return <section className={`catalog section-wrap ${featured ? 'featured' : ''}`} id="featured">
    {featured ? <div className="section-heading"><div><div className="section-kicker"><span/> THE TOY COLLECTION</div><h2>Explore the collection</h2><p>Thoughtfully selected toys for every kind of imagination.</p></div><Link className="text-link" href="/toys">View all toys <ArrowRight size={18}/></Link></div> :
      <div className="page-heading"><div className="section-kicker"><span/> THE TOY COLLECTION</div><h1>Explore toys</h1><p>Find their next favorite adventure.</p></div>}
    {!featured && <div className="catalog-tools">
      <label className="search-field"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search toys or categories"/></label>
      <label className="check-field"><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> Available only</label>
    </div>}
    {!featured && <div className="category-tabs">{categories.map(c=><button className={category===c?'selected':''} key={c} onClick={()=>setCategory(c)}>{c}</button>)}</div>}
    {loading ? <div className="toy-grid">{Array.from({length:4},(_,i)=><div className="skeleton" key={i}/>)}</div> :
      error ? <div className="notice error">{error}</div> :
      filtered.length ? <div className="toy-grid">{(featured?filtered.slice(0,6):filtered).map(toy=><ToyCard toy={toy} key={toy.id}/>)}</div> :
      <div className="empty-state">No toys match your search. Try a different filter.</div>}
  </section>;
}

export function HowItWorks() {
  const steps = [
    {icon:Search,title:'Discover a toy',text:'Explore our curated collection of premium toys for growing kids.'},
    {icon:CalendarDays,title:'Choose your time',text:'Pick 7, 15, or 30 days and book your toy in a few clicks.'},
    {icon:PackageOpen,title:'Play and return',text:'Enjoy the adventure, then return the toy for another family to play.'}
  ];
  return <section className="how-section" id="how-it-works"><div className="section-wrap">
    <div className="section-kicker"><span/> SIMPLE BY DESIGN</div><h2>How ToyLoop works</h2>
    <div className="steps">{steps.map(({icon:Icon,title,text},i)=><div className="step" key={title}><span className="step-icon"><Icon size={23}/></span><span className="step-num">0{i+1}</span><h3>{title}</h3><p>{text}</p></div>)}</div>
  </div></section>;
}
