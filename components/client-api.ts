export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...options, headers:{ 'Content-Type':'application/json', ...options.headers } });
  if (!response.ok) {
    if (response.status >= 500 && path !== '/api/errors') {
      void fetch('/api/errors', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({message:`API ${response.status} on ${path.split('?')[0]}`,route:location.pathname,source:'api',severity:'HIGH'})}).catch(()=>{});
    }
    const data = await response.json().catch(()=>({}));
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}
export function json(method: string, data?: unknown): RequestInit {
  return {method, ...(data === undefined ? {} : {body:JSON.stringify(data)})};
}
export type Price = {durationDays:number; price:number};
export type Toy = {id:number; slug:string; name:string; description:string; category:string; imageUrl:string; minAge:number; maxAge:number; originalPrice:number; deposit:number; isListed:boolean; available:boolean; prices:Price[]};
export type Feedback = {id:number; toyId:number|null; title:string; message:string; category:string|null; priority:string|null; summary:string|null; suggestedAction:string|null; status:string; analysisStatus:string; analysisSource?:string|null; createdAt:string; toy?:{name:string}|null};
export const money = (cents:number) => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100 ? 2 : 0}).format(cents/100);
export const nice = (s:string|null|undefined) => s ? s.toLowerCase().replace(/(^|[_ -])\w/g, v=>v.toUpperCase()).replaceAll('_',' ') : 'Pending';
