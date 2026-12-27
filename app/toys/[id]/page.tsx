'use client';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, ShieldCheck } from 'lucide-react';
import { api, json, money, Toy } from '@/components/client-api';

export default function ToyDetail() {
  const {id} = useParams<{id:string}>();
  const router = useRouter();
  const [toy,setToy] = useState<Toy|null>(null);
  const [days,setDays] = useState(7);
  const [name,setName] = useState('');
  const [email,setEmail] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  useEffect(()=>{api<{toy:Toy}>(`/api/toys/${id}`).then(d=>setToy(d.toy)).catch(e=>setError(e.message));},[id]);
  async function book(e:React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const d = await api<{rental:{id:number}}>('/api/rentals',json('POST',{toyId:Number(id),durationDays:days,customerName:name,customerEmail:email}));
      sessionStorage.setItem('toyloop-booking',JSON.stringify({id:d.rental.id,toy:toy?.name,days}));
      router.push(`/booking/${d.rental.id}`);
    } catch(e) {setError((e as Error).message);} finally {setBusy(false);}
  }
  if (!toy) return <main className="section-wrap content-page">{error?<div className="notice error">{error}</div>:'Loading toy…'}</main>;
  const price = toy.prices.find(p=>p.durationDays===days);
  return <main className="section-wrap content-page">
    <Link href="/toys" className="back-link"><ArrowLeft size={17}/> Back to toys</Link>
    <div className="detail-grid">
      <div className={`detail-art toy-art art-${toy.slug}`}><div className="art-disc"/><img src={toy.imageUrl} alt={toy.name}/><span className={`availability ${toy.available?'':'unavailable'}`}><i/>{toy.available?'Available':toy.isListed?'Rented':'Unavailable'}</span></div>
      <div className="detail-info"><div className="section-kicker"><span/> {toy.category.toUpperCase()}</div><h1>{toy.name}</h1>
        <p className="detail-description">{toy.description}</p>
        <div className="detail-facts"><span><CalendarDays size={17}/> Ages {toy.minAge}–{toy.maxAge}</span><span><ShieldCheck size={17}/> Deposit {money(toy.deposit)}</span><span>Original price {money(toy.originalPrice)}</span></div>
        <form className="panel booking-form" onSubmit={book}>
          <h2>Choose your rental</h2><div className="duration-options">{toy.prices.slice().sort((a,b)=>a.durationDays-b.durationDays).map(p=><button type="button" key={p.durationDays} className={days===p.durationDays?'selected':''} onClick={()=>setDays(p.durationDays)}><strong>{p.durationDays} days</strong><span>{money(p.price)}</span></button>)}</div>
          <label>Your name<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Parent or guardian"/></label>
          <label>Email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
          <div className="booking-total"><span>Rental total</span><strong>{price?money(price.price):'—'}</strong></div>
          {error && <div className="notice error">{error}</div>}
          <button className="button primary full" disabled={busy||!toy.available||!price}>{!toy.available?'Currently rented':busy?'Booking…':'Confirm booking'} <ArrowRight size={18}/></button>
          <small className="muted">Demo booking. No payment is collected.</small>
        </form>
      </div>
    </div>
  </main>;
}
