'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Menu, X, ShieldCheck, Sparkles } from 'lucide-react';
import { reportBrowserError } from './report-error';

export function Brand() {
  return <Link href="/" className="brand" aria-label="ToyLoop home">
    <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 44 44" fill="none"><path d="M7 22c0-7 5-12 11-12 5 0 8 3 12 8l5 7c2 3 1 7-2 9-3 2-7 1-9-2l-8-11c-2-3-5-4-7-2" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/><path d="M37 22c0 7-5 12-11 12-5 0-8-3-12-8l-5-7c-2-3-1-7 2-9 3-2 7-1 9 2l8 11c2 3 5 4 7 2" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/></svg></span>
    <span>ToyLoop<span className="brand-dot">.</span></span>
  </Link>;
}
export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return <header className="site-header"><div className="header-inner">
    <Brand/>
    <nav className={`main-nav ${open ? 'is-open' : ''}`} aria-label="Main navigation">
      <Link className={path.startsWith('/toys') ? 'active' : ''} href="/toys" onClick={()=>setOpen(false)}>Explore toys</Link>
      <Link href="/#how-it-works" onClick={()=>setOpen(false)}>How it works</Link>
      <Link className={path.startsWith('/discussions') ? 'active' : ''} href="/discussions" onClick={()=>setOpen(false)}>Community</Link>
    </nav>
    <div className="header-actions"><Link className="admin-link" href="/admin"><ShieldCheck size={17}/> Admin</Link>
      <button className="menu-toggle" aria-label={open ? 'Close menu' : 'Open menu'} onClick={()=>setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
    </div>
  </div></header>;
}
export function SiteFooter() {
  return <footer className="site-footer"><div className="footer-inner"><div><Brand/><p>More play, less waste.</p></div>
    <div className="footer-links"><Link href="/toys">Explore toys <ArrowUpRight size={14}/></Link><Link href="/discussions">Community <ArrowUpRight size={14}/></Link></div>
    <span className="footer-note"><Sparkles size={16}/> Made for curious minds</span>
  </div></footer>;
}
export function BrowserMonitor() {
  useEffect(() => {
    function onError(e: ErrorEvent) { if(e.message) reportBrowserError(e.message); }
    function onRejection(e: PromiseRejectionEvent) { reportBrowserError(e.reason instanceof Error ? e.reason.message : String(e.reason)); }
    window.addEventListener('error', onError); window.addEventListener('unhandledrejection', onRejection);
    return () => {window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRejection);};
  }, []);
  return null;
}
