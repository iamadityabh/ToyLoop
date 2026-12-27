'use client';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CircleCheck, MessageCircle, ArrowRight } from 'lucide-react';
export default function BookingConfirmation() {
  const {id}=useParams<{id:string}>();
  const [details,setDetails]=useState<{id:number;toy:string;days:number}|null>(null);
  useEffect(()=>{try {const d=JSON.parse(sessionStorage.getItem('toyloop-booking')||'null'); if(String(d?.id)===id)setDetails(d);}catch{}},[id]);
  return <main className="section-wrap content-page"><div className="panel confirmation">
    <span className="confirm-icon"><CircleCheck size={34}/></span><div className="section-kicker"><span/> BOOKING CONFIRMED</div>
    <h1>Adventure unlocked.</h1><p>Your rental #{id} is confirmed{details?` for ${details.toy} for ${details.days} days`:''}.</p>
    <div className="hero-actions"><Link className="button primary" href="/toys">Explore more toys <ArrowRight size={18}/></Link><Link className="button secondary" href="/discussions/new"><MessageCircle size={17}/> Share feedback</Link></div>
  </div></main>;
}
