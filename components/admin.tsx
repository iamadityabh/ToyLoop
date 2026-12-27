'use client';
import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Bot, Check, LogOut, Package, RefreshCw, ShoppingBag, Wrench } from 'lucide-react';
import { api, Feedback, json, money, nice, Toy } from './client-api';

type Rental = {id:number; toyId:number; toy:{name:string}; customerName:string; durationDays:number; rentalAmount:number; status:string; dueAt:string};
type ErrorRow = {id:number; message:string; route:string; severity:string; occurrenceCount:number; lastSeenAt:string};
type Dashboard = {metrics:{totalToys:number; activeRentals:number; pendingIssues:number; highPriorityIssues:number; availableToys:number}; toys:Toy[]; rentals:Rental[]; feedback:Feedback[]; errors:ErrorRow[]};
type Tab = 'Issues'|'Inventory'|'Rentals'|'Monitoring';
export function Admin() {
  const [data,setData]=useState<Dashboard|null>(null);
  const [loading,setLoading]=useState(true);
  const [password,setPassword]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [tab,setTab]=useState<Tab>('Issues');
  const [edit,setEdit]=useState<Toy|null>(null);
  const [prices,setPrices]=useState<Record<number,string>>({});
  async function refresh() { const d=await api<Dashboard>('/api/admin/dashboard');setData(d); }
  useEffect(()=>{refresh().catch(()=>{}).finally(()=>setLoading(false));},[]);
  const signedIn = Boolean(data);
  useEffect(()=>{
    if (!signedIn) return;
    const timer = setInterval(()=>{void refresh().catch(()=>{});}, 10000);
    return ()=>clearInterval(timer);
  },[signedIn]);
  async function login(e:React.FormEvent) {e.preventDefault();setError('');try {await api('/api/admin/login',json('POST',{password}));await refresh();setPassword('');} catch(e){setError((e as Error).message);}}
  async function action(path:string,method:string,body?:unknown,success='Changes saved.') {
    setError('');setNotice('');
    try {await api(path,json(method,body));await refresh();setNotice(success);return true;} catch(e){setError((e as Error).message);return false;}
  }
  async function logout() {await api('/api/admin/logout',json('POST')).catch(()=>{});setData(null);setNotice('');}
  function openEdit(t:Toy) {setEdit(t);setPrices(Object.fromEntries(t.prices.map(p=>[p.durationDays,String(p.price/100)])));}
  async function saveToy(e:React.FormEvent) {
    e.preventDefault();if(!edit)return;
    const ok=await action(`/api/admin/toys/${edit.id}`,'PATCH',{isListed:edit.isListed,prices:edit.prices.map(p=>({durationDays:p.durationDays,price:Math.round(Number(prices[p.durationDays])*100)}))});
    if(ok)setEdit(null);
  }
  if(loading)return <main className="section-wrap content-page">Loading dashboard…</main>;
  if(!data)return <main className="section-wrap content-page"><div className="panel form-panel login-panel"><div className="section-kicker"><span/> TOYLOOP ADMIN</div><h1>Admin sign in</h1>
    <form className="stack-form" onSubmit={login}><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
      {error&&<div className="notice error">{error}</div>}<button className="button primary">Sign in</button></form>
  </div></main>;
  const metrics=[{label:'Total toys',value:data.metrics.totalToys,icon:Package},{label:'Active rentals',value:data.metrics.activeRentals,icon:ShoppingBag},{label:'Open issues',value:data.metrics.pendingIssues,icon:Bot},{label:'High priority',value:data.metrics.highPriorityIssues,icon:AlertTriangle}];
  return <main className="section-wrap content-page">
    <div className="section-heading"><div className="page-heading"><div className="section-kicker"><span/> CONTROL CENTER</div><h1>Admin dashboard</h1><p>Manage inventory, feedback, and system health.</p></div>
      <button className="button secondary" onClick={logout}><LogOut size={17}/> Sign out</button></div>
    <div className="metrics">{metrics.map(({label,value,icon:Icon})=><div className="panel metric" key={label}><span className="step-icon"><Icon size={20}/></span><strong>{value}</strong><span>{label}</span></div>)}</div>
    {notice&&<div className="notice">{notice}</div>}{error&&<div className="notice error">{error}</div>}
    <div className="category-tabs admin-tabs">{(['Issues','Inventory','Rentals','Monitoring'] as Tab[]).map(t=><button key={t} className={tab===t?'selected':''} onClick={()=>{setTab(t);setNotice('');setError('');}}>{t}</button>)}
      <button onClick={()=>{void refresh().catch(e=>setError(e.message));}}><RefreshCw size={14}/> Refresh</button></div>
    {tab==='Issues'&&<div className="admin-list">{data.feedback.length?data.feedback.map(f=><article className="panel admin-item" key={f.id}>
      <div className="tag-row"><span className="chip">#{f.id}</span><span className="chip">{nice(f.category)}</span><span className={`chip priority-${f.priority?.toLowerCase()}`}>{nice(f.priority)}</span><span className="chip">{nice(f.status)}</span></div>
      <h3>{f.title}</h3><p>{f.summary||f.message}</p>{f.suggestedAction&&<p><strong>Suggested action</strong> · {f.suggestedAction}</p>}
      {f.analysisSource&&<small className="muted">Analysis source · {f.analysisSource==='GROQ'?'Groq':f.analysisSource==='GROK'?'Grok':f.analysisSource==='RULES_FALLBACK'?'Local rules fallback':nice(f.analysisSource)}</small>}
      <div className="row-actions">{f.status!=='RESOLVED'&&<button className="button secondary" onClick={()=>void action(`/api/admin/feedback/${f.id}`,'PATCH',{status:'RESOLVED'},'Issue resolved.')}><Check size={16}/> Resolve</button>}
        {f.analysisStatus==='FAILED'&&<button className="button secondary" onClick={()=>void action(`/api/admin/feedback/${f.id}/retry`,'POST')}>Retry analysis</button>}</div>
    </article>):<div className="empty-state">No feedback yet.</div>}</div>}
    {tab==='Inventory'&&<div className="admin-list">{data.toys.map(t=><article className="panel admin-item inventory-row" key={t.id}><img src={t.imageUrl} alt=""/><div><h3>{t.name}</h3><p>{t.available?'Available':t.isListed?'Rented':'Unlisted'} · {money(t.prices.find(p=>p.durationDays===7)?.price||0)} / 7 days</p></div><button className="button secondary" onClick={()=>openEdit(t)}><Wrench size={16}/> Edit</button></article>)}</div>}
    {tab==='Rentals'&&<div className="admin-list">{data.rentals.length?data.rentals.map(r=><article className="panel admin-item" key={r.id}><h3>#{r.id} · {r.toy.name}</h3><p>{r.customerName} · {r.durationDays} days · {money(r.rentalAmount)} · {nice(r.status)}</p>
      {r.status==='ACTIVE'&&<div className="row-actions"><button className="button secondary" onClick={()=>void action(`/api/admin/rentals/${r.id}`,'PATCH',{status:'COMPLETED'})}>Complete rental</button><button className="button secondary" onClick={()=>void action(`/api/admin/rentals/${r.id}`,'PATCH',{status:'CANCELLED'})}>Cancel rental</button></div>}
    </article>):<div className="empty-state">No rentals yet.</div>}</div>}
    {tab==='Monitoring'&&<div className="admin-list"><div className="panel admin-item"><h3>Runtime monitoring</h3><p>Send a simulated error through the monitoring and alert pipeline.</p>
      <div className="row-actions"><button className="button secondary" onClick={()=>void action('/api/admin/simulate-error','POST',undefined,'Simulated error recorded.')}><Activity size={16}/> Simulate error</button></div></div>
      {data.errors.map(e=><article className="panel admin-item" key={e.id}><div className="tag-row"><span className="chip">{nice(e.severity)}</span><span className="chip">{e.occurrenceCount} occurrence(s)</span></div><h3>{e.message}</h3><p>{e.route} · {new Date(e.lastSeenAt).toLocaleString()}</p></article>)}</div>}
    {edit&&<div className="modal-backdrop" onClick={()=>setEdit(null)}><div className="panel form-panel" role="dialog" aria-modal="true" aria-label="Edit toy" onClick={e=>e.stopPropagation()}><h2>Edit {edit.name}</h2>
      <form className="stack-form" onSubmit={saveToy}><label className="check-field"><input type="checkbox" checked={edit.isListed} onChange={e=>setEdit({...edit,isListed:e.target.checked})}/> Listed for rental</label>
        {edit.prices.slice().sort((a,b)=>a.durationDays-b.durationDays).map(p=><label key={p.durationDays}>{p.durationDays}-day price (USD)<input required type="number" min="0.01" step="0.01" value={prices[p.durationDays]??''} onChange={e=>setPrices({...prices,[p.durationDays]:e.target.value})}/></label>)}
        <div className="row-actions"><button className="button primary">Save changes</button><button type="button" className="button secondary" onClick={()=>setEdit(null)}>Cancel</button></div>
      </form></div></div>}
  </main>;
}
