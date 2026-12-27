'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, MessageCircle, Plus } from 'lucide-react';
import { api, Feedback, json, nice, Toy } from './client-api';
export function Discussions() {
  const [items,setItems]=useState<Feedback[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  useEffect(()=>{
    const load = () => api<{feedback:Feedback[]}>('/api/feedback').then(d=>{setItems(d.feedback);setError('');}).catch(e=>setError(e.message)).finally(()=>setLoading(false));
    void load();
    const timer = setInterval(()=>{void load();}, 10000);
    return ()=>clearInterval(timer);
  },[]);
  return <main className="section-wrap content-page">
    <div className="section-heading"><div className="page-heading"><div className="section-kicker"><span/> COMMUNITY</div><h1>Discussions</h1><p>Share experiences, ideas, and feedback with ToyLoop.</p></div>
      <Link className="button primary" href="/discussions/new"><Plus size={18}/> New post</Link></div>
    {error && <div className="notice error">{error}</div>}
    {loading ? <p className="muted">Loading discussions…</p> : items.length ? <div className="discussion-list">{items.map(d=><article className="panel discussion-item" key={d.id}>
      <div className="discussion-icon"><MessageCircle size={20}/></div><div><div className="card-category">{d.toy?.name||'Community'} · {new Date(d.createdAt).toLocaleDateString()}</div>
        <h2>{d.title}</h2><p>{d.message}</p><div className="tag-row"><span className="chip">{nice(d.category||'PENDING')}</span><span className="chip">{nice(d.status)}</span></div></div>
    </article>)}</div> : <div className="empty-state"><MessageCircle size={25}/><h2>No discussions yet</h2><p>Be the first to share a ToyLoop experience.</p><Link className="text-link" href="/discussions/new">Write a post <ArrowRight size={16}/></Link></div>}
  </main>;
}
export function NewDiscussion() {
  const [toys,setToys]=useState<Toy[]>([]);
  const [toyId,setToyId]=useState('');
  const [title,setTitle]=useState('');
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [posted,setPosted]=useState(false);
  useEffect(()=>{api<{toys:Toy[]}>('/api/toys').then(d=>setToys(d.toys)).catch(()=>{});},[]);
  async function submit(e:React.FormEvent) {
    e.preventDefault();setBusy(true);setError('');
    try {await api('/api/feedback',json('POST',{title,message,...(toyId?{toyId:Number(toyId)}:{})}));setPosted(true);}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <main className="section-wrap content-page"><Link className="back-link" href="/discussions"><ArrowLeft size={17}/> Back to discussions</Link>
    <div className="panel form-panel"><div className="section-kicker"><span/> COMMUNITY</div><h1>Share feedback</h1>
      {posted ? <><div className="notice">Your post was submitted. ToyLoop will classify it automatically.</div><Link className="button primary" href="/discussions">View discussions <ArrowRight size={17}/></Link></> :
      <form className="stack-form" onSubmit={submit}>
        <label>Related toy (optional)<select value={toyId} onChange={e=>setToyId(e.target.value)}><option value="">General feedback</option>{toys.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label>Title<input required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="What happened?"/></label>
        <label>Message<textarea required maxLength={3000} rows={6} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Describe your experience or suggestion…"/></label>
        {error && <div className="notice error">{error}</div>}
        <button className="button primary" disabled={busy}>{busy?'Submitting…':'Submit feedback'} <ArrowRight size={18}/></button>
      </form>}
    </div>
  </main>;
}
