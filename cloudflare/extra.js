// Jiroft Gozaresh — server features: views, comments, polls, site settings, SEO (SSR meta, sitemap, RSS, robots), short links.
import {DurableObject} from 'cloudflare:workers';
import {json,guardedPassword,LOCKED,readBody,sha,ipOf,viaArvan} from './lib.js';

const SITE='جیرفت گزارش';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ctl=v=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,''):'';
const clip=(s,n)=>{s=String(s||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1)+'…':s};
// calendar day in Tehran (UTC+3:30, no DST since 2022)
const tday=(ago=0)=>new Date(Date.now()+12.6e6-ago*864e5).toISOString().slice(0,10),day=()=>tday();

/* ---------- Durable Object with SQLite ---------- */
export class SiteDB extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.sql=ctx.storage.sql;
  for(const q of ['CREATE TABLE IF NOT EXISTS views(id TEXT,day TEXT,n INTEGER,PRIMARY KEY(id,day))','CREATE TABLE IF NOT EXISTS seen(k TEXT PRIMARY KEY,day TEXT)','CREATE TABLE IF NOT EXISTS comments(cid INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT,name TEXT,text TEXT,at TEXT,ok INTEGER DEFAULT 0,ip TEXT)','CREATE TABLE IF NOT EXISTS votes(id TEXT,opt INTEGER,voter TEXT,PRIMARY KEY(id,voter))','CREATE TABLE IF NOT EXISTS fails(k TEXT,at INTEGER)','CREATE TABLE IF NOT EXISTS locks(name TEXT PRIMARY KEY,owner TEXT,until INTEGER)','CREATE TABLE IF NOT EXISTS edges(ip TEXT PRIMARY KEY,asn INTEGER,n INTEGER,last TEXT)','CREATE TABLE IF NOT EXISTS adreqs(rid INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,phone TEXT,biz TEXT,slot TEXT,msg TEXT,at TEXT,ip TEXT,seen INTEGER DEFAULT 0)'])this.sql.exec(q)}
 view(id,voter){const d=day(),k=voter+'|'+id;const s=[...this.sql.exec('SELECT day FROM seen WHERE k=?',k)][0];if(s&&s.day===d)return false;
  this.sql.exec('INSERT INTO seen(k,day) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET day=excluded.day',k,d);
  this.sql.exec('INSERT INTO views(id,day,n) VALUES(?,?,1) ON CONFLICT(id,day) DO UPDATE SET n=n+1',id,d);
  if(Math.random()<.01){const old=tday(2);this.sql.exec('DELETE FROM seen WHERE day<?',old)}return true}
 top(days,limit=8){const from=tday(days-1);return [...this.sql.exec('SELECT id,SUM(n) AS n FROM views WHERE day>=? GROUP BY id ORDER BY n DESC LIMIT ?',from,limit)]}
 counts(ids){if(!ids.length)return {};const out={};for(const r of this.sql.exec(`SELECT id,SUM(n) AS n FROM views WHERE id IN (${ids.map(()=>'?').join(',')}) GROUP BY id`,...ids))out[r.id]=r.n;return out}
 stats(){const total=[...this.sql.exec('SELECT COALESCE(SUM(n),0) AS n FROM views')][0].n,today=[...this.sql.exec('SELECT COALESCE(SUM(n),0) AS n FROM views WHERE day=?',day())][0].n;
  const week=[...this.sql.exec('SELECT day,SUM(n) AS n FROM views WHERE day>=? GROUP BY day ORDER BY day',tday(6))];
  return {total,today,week,top:this.top(30,20),adreqs:this.unseen(),pending:[...this.sql.exec('SELECT COUNT(*) AS n FROM comments WHERE ok=0')][0].n}}
 addComment(id,name,text,ip){const recent=[...this.sql.exec("SELECT COUNT(*) AS n FROM comments WHERE ip=? AND at>?",ip,new Date(Date.now()-6e5).toISOString())][0].n;if(recent>=4)return {error:'تعداد نظرهای شما زیاد است؛ کمی بعد دوباره بفرستید.'};
  this.sql.exec('INSERT INTO comments(id,name,text,at,ip) VALUES(?,?,?,?,?)',id,name,text,new Date().toISOString(),ip);return {ok:true}}
 comments(id){return [...this.sql.exec('SELECT cid,name,text,at FROM comments WHERE id=? AND ok=1 ORDER BY cid',id)]}
 commentCounts(ids){if(!ids.length)return {};const out={};for(const r of this.sql.exec(`SELECT id,COUNT(*) AS n FROM comments WHERE ok=1 AND id IN (${ids.map(()=>'?').join(',')}) GROUP BY id`,...ids))out[r.id]=r.n;return out}
 pending(){return [...this.sql.exec('SELECT cid,id,name,text,at FROM comments WHERE ok=0 ORDER BY cid DESC LIMIT 200')]}
 moderate(cid,action){if(action==='approve')this.sql.exec('UPDATE comments SET ok=1 WHERE cid=?',cid);else this.sql.exec('DELETE FROM comments WHERE cid=?',cid);return {ok:true}}
 failsLocked(k){const since=Date.now()-9e5;if(Math.random()<.05)this.sql.exec('DELETE FROM fails WHERE at<?',since);return [...this.sql.exec('SELECT COUNT(*) AS n FROM fails WHERE k=? AND at>?',k,since)][0].n>=8}
 failAdd(k){this.sql.exec('INSERT INTO fails(k,at) VALUES(?,?)',k,Date.now())}
 lockTake(name,owner,ms){const now=Date.now(),r=[...this.sql.exec('SELECT owner,until FROM locks WHERE name=?',name)][0];if(r&&r.until>now&&r.owner!==owner)return false;this.sql.exec('INSERT INTO locks(name,owner,until) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET owner=excluded.owner,until=excluded.until',name,owner,now+ms);return true}
 lockFree(name,owner){this.sql.exec('DELETE FROM locks WHERE name=? AND owner=?',name,owner)}
 vote(id,opt,voter,ipk){const key=ipk+':'+voter;if([...this.sql.exec('SELECT 1 FROM votes WHERE id=? AND voter IN (?,?)',id,voter,key)].length)return {error:'شما قبلاً رأی داده‌اید.',results:this.results(id)};
  if([...this.sql.exec('SELECT COUNT(*) AS n FROM votes WHERE id=? AND voter LIKE ?',id,ipk+':%')][0].n>=50)return {error:'از این شبکه رأی زیادی ثبت شده است.',results:this.results(id)};
  this.sql.exec('INSERT INTO votes(id,opt,voter) VALUES(?,?,?)',id,opt,key);return {ok:true,results:this.results(id)}}
 addAdreq(r,ip){const recent=[...this.sql.exec('SELECT COUNT(*) AS n FROM adreqs WHERE ip=? AND at>?',ip,new Date(Date.now()-36e5).toISOString())][0].n;if(recent>=3)return {error:'درخواست شما ثبت شده است؛ کمی بعد دوباره امتحان کنید.'};
  this.sql.exec('INSERT INTO adreqs(name,phone,biz,slot,msg,at,ip) VALUES(?,?,?,?,?,?,?)',r.name,r.phone,r.biz,r.slot,r.msg,new Date().toISOString(),ip);return {ok:true}}
 adreqs(){const rows=[...this.sql.exec('SELECT rid,name,phone,biz,slot,msg,at,seen FROM adreqs ORDER BY rid DESC LIMIT 200')];this.sql.exec('UPDATE adreqs SET seen=1 WHERE seen=0');return rows}
 adreqDel(rid){this.sql.exec('DELETE FROM adreqs WHERE rid=?',rid);return {ok:true}}
 unseen(){return [...this.sql.exec('SELECT COUNT(*) AS n FROM adreqs WHERE seen=0')][0].n}
 // CDN edges that sent ar-real-ip but are not in the trusted Arvan list (diagnostics for the trust logic)
 edgeSeen(ip,asn){this.sql.exec('INSERT INTO edges(ip,asn,n,last) VALUES(?,?,1,?) ON CONFLICT(ip) DO UPDATE SET n=n+1,last=excluded.last,asn=excluded.asn',ip,asn||0,new Date().toISOString());if(Math.random()<.02)this.sql.exec('DELETE FROM edges WHERE last<?',new Date(Date.now()-30*864e5).toISOString())}
 edges(){return [...this.sql.exec('SELECT ip,asn,n,last FROM edges ORDER BY n DESC LIMIT 30')]}
 // full backup of the lasting tables (editor-only via /api/admin action export/import); seen/fails/locks/edges are short-lived and skipped
 dump(){const T={views:'id,day,n',comments:'cid,id,name,text,at,ok,ip',votes:'id,opt,voter',adreqs:'rid,name,phone,biz,slot,msg,at,ip,seen'},o={};for(const t in T)o[t]=[...this.sql.exec(`SELECT ${T[t]} FROM ${t}`)];return o}
 restore(d){const T={views:['id','day','n'],comments:['cid','id','name','text','at','ok','ip'],votes:['id','opt','voter'],adreqs:['rid','name','phone','biz','slot','msg','at','ip','seen']},out={};
  for(const t in T){const rows=Array.isArray(d?.[t])?d[t].slice(0,200000):[];let n=0;for(const r of rows){if(!r||typeof r!=='object')continue;const v=T[t].map(c=>{const x=r[c];return typeof x==='number'||typeof x==='string'?(typeof x==='string'?x.slice(0,5000):x):null});
   this.sql.exec(`INSERT OR IGNORE INTO ${t}(${T[t].join(',')}) VALUES(${T[t].map(()=>'?').join(',')})`,...v);n++}out[t]=n}return out}
 results(id){const o={};for(const r of this.sql.exec('SELECT opt,COUNT(*) AS n FROM votes WHERE id=? GROUP BY opt',id))o[r.opt]=r.n;return o}
}
const db=env=>env.SITEDB.get(env.SITEDB.idFromName('main'));

/* ---------- news + site settings ---------- */
export async function loadNews(env,request){let v=await env.NEWS.get('news');if(v===null){const r=await env.ASSETS.fetch(new URL('/news.json',request.url));v=r.ok?await r.text():'[]'}try{return JSON.parse(v)}catch{return []}}
const SITE_KEYS=['about','owner','manager','address','phone','email','telegram','eitaa','bale','instagram','prices','pricesDate','ads'];
export async function loadSite(env){return (await env.NEWS.get('site',{type:'json'}))||{}}
function cleanSite(b){const o={};const S=(v,n)=>typeof v==='string'?v.slice(0,n):'';
 for(const k of ['about','owner','manager','address','phone','email','telegram','eitaa','bale','instagram','pricesDate'])o[k]=S(b[k],k==='about'?4000:300).trim();
 o.prices=Array.isArray(b.prices)?b.prices.slice(0,30).map(p=>({name:S(p?.name,60).trim(),price:S(p?.price,40).trim(),unit:S(p?.unit,30).trim()})).filter(p=>p.name&&p.price):[];
 o.ads=Array.isArray(b.ads)?b.ads.slice(0,12).map(a=>({slot:['top','side','article'].includes(a?.slot)?a.slot:'top',img:/^https:\/\/|^\/api\/img\/[\w-]+$/.test(a?.img||'')?a.img:'',link:/^https?:\/\//.test(a?.link||'')?S(a.link,500):'',alt:S(a?.alt,120)})).filter(a=>a.img):[];
 return o}
async function storeImg(env,data){const m=String(data||'').match(/^data:(image\/(?:webp|jpeg|png|gif));base64,([A-Za-z0-9+/=]+)$/);if(!m)return '';const bin=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));if(bin.length>2e6)return '';const id='ad-'+crypto.randomUUID().slice(0,12);await env.NEWS.put('img:'+id,bin,{metadata:{type:m[1],size:bin.length}});return '/api/img/'+id}

/* ---------- API router ---------- */
const story=async(env,request,id)=>(await loadNews(env,request)).find(x=>x&&x.id===id)||null;
export async function api(p,m,request,env){
 if(m==='POST'&&request.headers.get('ar-real-ip')&&!viaArvan(request)&&['/api/view','/api/comment','/api/vote'].includes(p)){try{await db(env).edgeSeen(request.headers.get('cf-connecting-ip')||'',request.cf?.asn)}catch{}}
 if(p==='/api/edge'&&m==='GET'){let un=[];try{un=await db(env).edges()}catch{}return json({edge:request.headers.get('cf-connecting-ip')||'',asn:request.cf?.asn||0,org:request.cf?.asOrganization||'',colo:request.cf?.colo||'',trusted:viaArvan(request),hasRealIp:!!request.headers.get('ar-real-ip'),hasXff:!!request.headers.get('x-forwarded-for'),untrustedEdges:un})}
 if(p==='/api/view'&&m==='POST'){let b;try{b=await readBody(request,2000)}catch{return json({},400)}const id=String(b.id||'');if(!/^[\w-]{1,80}$/.test(id)||!await story(env,request,id))return json({},400);
  await db(env).view(id,await sha(ipOf(request)+'|'+(request.headers.get('user-agent')||'')));return json({ok:true})}
 if(p==='/api/top'&&m==='GET'){const u=new URL(request.url),d=Math.min(30,Math.max(1,+u.searchParams.get('days')||1));return json(await db(env).top(d,8))}
 if(p==='/api/counts'&&m==='GET'){const ids=(new URL(request.url).searchParams.get('ids')||'').split(',').filter(x=>/^[\w-]{1,80}$/.test(x)).slice(0,60);const d=db(env);return json({views:await d.counts(ids),comments:await d.commentCounts(ids)})}
 if(p==='/api/comments'&&m==='GET'){const id=new URL(request.url).searchParams.get('id')||'';if(!/^[\w-]{1,80}$/.test(id))return json([]);return json(await db(env).comments(id))}
 if(p==='/api/comment'&&m==='POST'){let b;try{b=await readBody(request,8000)}catch{return json({error:'درخواست نامعتبر است.'},400)}
  if(b.website)return json({ok:true});// honeypot
  const id=String(b.id||''),name=ctl(b.name).trim().slice(0,40)||'ناشناس',text=ctl(b.text).trim();
  if(!/^[\w-]{1,80}$/.test(id)||text.length<3||text.length>1500)return json({error:'متن نظر باید بین ۳ تا ۱۵۰۰ حرف باشد.'},400);
  if(!await story(env,request,id))return json({error:'این خبر پیدا نشد.'},404);
  const r=await db(env).addComment(id,name,text,await sha(ipOf(request)));return json(r,r.error?429:200)}
 if(p==='/api/vote'&&m==='POST'){let b;try{b=await readBody(request,1000)}catch{return json({},400)}const id=String(b.id||''),opt=b.opt;if(!/^[\w-]{1,80}$/.test(id)||!Number.isInteger(opt)||opt<0)return json({},400);
  const st=await story(env,request,id);let po=null;try{po=JSON.parse(st?.poll||'null')}catch{}if(!po||!Array.isArray(po.opts)||opt>=po.opts.length)return json({error:'این نظرسنجی پیدا نشد.'},404);
  const ip=ipOf(request);const r=await db(env).vote(id,opt,await sha(ip+'|'+String(b.device||'').slice(0,40)),await sha('ip|'+ip));return json(r)}
 if(p==='/api/results'&&m==='GET'){const id=new URL(request.url).searchParams.get('id')||'';return json(/^[\w-]{1,80}$/.test(id)?await db(env).results(id):{})}
 if(p==='/api/weather'&&m==='GET'){const ck=new Request('https://cache.local/wx-jiroft2'),c=caches.default,hit=await c.match(ck);if(hit)return hit;
  const H={'content-type':'application/json; charset=utf-8'};let body=null;
  try{const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=28.678&longitude=57.74&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FTehran&forecast_days=1',{signal:AbortSignal.timeout(6000)});if(r.ok){const j=await r.json();if(j.current)body=JSON.stringify(j)}}catch{}
  if(!body){try{const r=await fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=28.678&lon=57.74',{headers:{'user-agent':'jiroftgozaresh.ir contact@jiroftgozaresh.ir'},signal:AbortSignal.timeout(6000)});if(r.ok){const j=await r.json(),ts=j.properties.timeseries||[],d=ts[0].data.instant.details,sym=(ts[0].data.next_1_hours||ts[0].data.next_6_hours||{}).summary?.symbol_code||'';const day=ts.slice(0,24).map(t=>t.data.instant.details.air_temperature);
    const code=/thunder/.test(sym)?95:/snow/.test(sym)?73:/rain|sleet/.test(sym)?(/heavy/.test(sym)?65:61):/fog/.test(sym)?45:/partly/.test(sym)?2:/cloudy/.test(sym)?3:/fair/.test(sym)?1:0;
    body=JSON.stringify({current:{temperature_2m:d.air_temperature,relative_humidity_2m:d.relative_humidity,weather_code:code,wind_speed_10m:Math.round(d.wind_speed*3.6)},daily:{temperature_2m_max:[Math.max(...day)],temperature_2m_min:[Math.min(...day)]},src:'met.no'})}}catch{}}
  if(body){await env.NEWS.put('wx',body);const out=new Response(body,{headers:{...H,'cache-control':'public, max-age=1800'}});await c.put(ck,out.clone());return out}
  const stale=await env.NEWS.get('wx');if(stale)return new Response(stale,{headers:{...H,'cache-control':'public, max-age=300'}});
  return json({error:'weather'},502)}
 if(p==='/api/adreq'&&m==='POST'){let b;try{b=await readBody(request,6000)}catch{return json({error:'درخواست نامعتبر است.'},400)}
  if(b.website)return json({ok:true});
  const r={name:ctl(b.name).trim().slice(0,60),phone:ctl(b.phone).replace(/[^\d۰-۹+ -]/g,'').trim().slice(0,20),biz:ctl(b.biz).trim().slice(0,80),slot:['top','side','article','any'].includes(b.slot)?b.slot:'any',msg:ctl(b.msg).trim().slice(0,1000)};
  if(r.name.length<2||r.phone.replace(/\D/g,'').length<7&&!/[۰-۹]{7}/.test(r.phone))return json({error:'نام و شماره تماس را درست وارد کنید.'},400);
  const out=await db(env).addAdreq(r,await sha(ipOf(request)));return json(out,out.error?429:200)}
 if(p==='/api/site'&&m==='GET'){return new Response(JSON.stringify(await loadSite(env)),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}})}
 // editor-only (password)
 if(['/api/site','/api/admin'].includes(p)&&m==='POST'){let b;try{b=await readBody(request,8e6)}catch{return json({error:'درخواست نامعتبر است.'},400)}
  const ok=await guardedPassword(env,request,b.password);if(ok==='setup')return json({error:'setup',setup:true},409);if(ok==='locked')return json({error:LOCKED},429);if(ok!==true)return json({error:'رمز تحریریه درست نیست.'},403)
  if(p==='/api/site'){const s=b.site||{};if(Array.isArray(s.ads))for(const a of s.ads)if(String(a?.img||'').startsWith('data:image/'))a.img=await storeImg(env,a.img);
   const before=await env.NEWS.get('site')||'',clean=cleanSite(s),txt=JSON.stringify(clean);await env.NEWS.put('site',txt);
   try{const news=await env.NEWS.get('news')||'';for(const x of new Set(before.match(/\/api\/img\/ad-[\w-]+/g)||[]))if(!txt.includes(x)&&!news.includes(x))await env.NEWS.delete('img:'+x.slice(9))}catch{}
   return json({ok:true,site:clean})}
  if(b.action==='check')return json({ok:true});
  const d=db(env);
  if(b.action==='stats')return json(await d.stats());
  if(b.action==='storage'){let n=0,bytes=0,unk=0,cursor;do{const r=await env.NEWS.list({prefix:'img:',cursor});for(const k of r.keys){n++;if(k.metadata&&k.metadata.size)bytes+=k.metadata.size;else unk++}cursor=r.list_complete?null:r.cursor}while(cursor);if(unk)bytes+=unk*150000;let videos=0;cursor=undefined;do{const r=await env.NEWS.list({prefix:'vid:',cursor});for(const k of r.keys){videos++;bytes+=k.metadata?.size||0}cursor=r.list_complete?null:r.cursor}while(cursor);return json({count:n,videos,bytes,limit:1073741824})}
  if(b.action==='export')return json({format:'jiroftgozaresh-data-1',at:new Date().toISOString(),db:await d.dump(),news:JSON.parse(await env.NEWS.get('news')||'[]'),site:await loadSite(env)});
  if(b.action==='import'&&b.db&&typeof b.db==='object')return json({ok:true,restored:await d.restore(b.db)});
  if(b.action==='pending')return json(await d.pending());
  if(b.action==='adreqs')return json(await d.adreqs());
  if(b.action==='adreq_del'&&Number.isInteger(b.rid))return json(await d.adreqDel(b.rid));
  if(b.action==='ogimg'){try{const u=new URL(String(b.url||''));if(!/^https?:$/.test(u.protocol))throw 0;const r=await fetch(u,{headers:{'user-agent':'Mozilla/5.0'},signal:AbortSignal.timeout(8000)});const h=(await r.text()).slice(0,200000);const m=h.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)||h.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image/i);return json({img:m?ent(m[1]).replace(/^http:/,'https:'):''})}catch{return json({img:''})}}
  if(b.action==='collect')return json(await collect(env,!!b.fresh));
  if(b.action==='moderate'&&Number.isInteger(b.cid))return json(await d.moderate(b.cid,b.do==='approve'?'approve':'delete'));
  return json({error:'دستور نامعتبر'},400)}
 return null}

// unknown API path or wrong method: JSON, never HTML/text
const API_METHODS={'/api/news':'GET','/api/publish':'POST','/api/setup':'GET, POST','/api/view':'POST','/api/top':'GET','/api/counts':'GET','/api/comments':'GET','/api/comment':'POST','/api/vote':'POST','/api/results':'GET','/api/weather':'GET','/api/adreq':'POST','/api/site':'GET, POST','/api/admin':'POST','/api/edge':'GET','/api/vid':'POST'};
export function apiMiss(p,m){const a=API_METHODS[p]||(p.startsWith('/api/img/')||/^\/api\/vid\/v[0-9a-f]{20}$/.test(p)?'GET, HEAD':null);if(a){const r=json({error:'method not allowed'},405);r.headers.set('allow',a);return r}return json({error:'not found'},404)}

/* ---------- SEO ---------- */
const ROUTES={special:'ویژه خبری',photos:'گزارش تصویری',multimedia:'چندرسانه‌ای',politics:'سیاسی',economy:'اقتصادی',social:'اجتماعی',accidents:'حوادث',health:'سلامت',education:'آموزش',sports:'ورزشی',agriculture:'کشاورزی',roads:'راه‌ها',culture:'فرهنگ',reports:'گزارش مردمی',about:'درباره ما',archive:'آرشیو خبرها'};
const isoOr=(a,b)=>a&&!isNaN(Date.parse(a))?a:b;
const xmlc=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'');
const abs=(origin,u)=>!u?'':/^https:\/\//.test(u)?u:origin+(u.startsWith('/')?u:'/'+u);
const firstPic=p=>{if(p.pic&&!p.pic.startsWith('data:'))return p.pic;try{const g=JSON.parse(p.gallery||'[]');return g.find(x=>!String(x).startsWith('data:'))||''}catch{return ''}};
export async function ssr(html,request,env){
 const u=new URL(request.url),origin=pubOrigin(request),id=u.searchParams.get('news'),page=u.searchParams.get('page')||u.searchParams.get('s')||(u.searchParams.get('author')?'archive':null);let robots='';
 let title=SITE+' | اخبار جیرفت و جنوب کرمان',desc='جیرفت گزارش؛ اخبار و گزارش‌های جیرفت، عنبرآباد و جنوب کرمان.',img=origin+'/assets/palms.webp',canon=origin+'/',type='website',ld=null,body='';
 if(id){const items=await loadNews(env,request),p=items.find(x=>x.id===id);
  if(p){title=p.title+' | '+SITE;desc=clip(p.lead||p.body,170);const pic=firstPic(p);if(pic)img=abs(origin,pic.replace(/^\/api\/img\/([\w-]+)$/,'/img/$1.jpg'));canon=origin+'/?news='+encodeURIComponent(p.id);type='article';
   ld={'@context':'https://schema.org','@type':'NewsArticle',headline:clip(p.title,110),description:desc,image:[img],datePublished:p.stamp,dateModified:isoOr(p.updated,p.stamp),inLanguage:'fa-IR',mainEntityOfPage:canon,articleSection:p.section||'',keywords:p.tags||'',author:{'@type':p.author?'Person':'Organization',name:p.author||SITE},publisher:{'@type':'NewsMediaOrganization',name:SITE,logo:{'@type':'ImageObject',url:origin+'/assets/icon-512.png'}}};
   if(/^\/api\/vid\/v[0-9a-f]{20}$/.test(p.vfile||''))ld.video={'@type':'VideoObject',name:clip(p.title,110),description:desc,thumbnailUrl:[img],uploadDate:p.stamp,contentUrl:origin+'/media/'+p.vfile.slice(9)+'.mp4'};
   body=`<article id="ssr"><h1>${esc(p.title)}</h1>${p.lead?`<p><strong>${esc(p.lead)}</strong></p>`:''}${String(p.body||'').split(/\n+/).map(x=>`<p>${esc(x)}</p>`).join('')}</article>`}else{title='خبر پیدا نشد | '+SITE;robots='<meta name="robots" content="noindex">'}}
 else if(page&&ROUTES[page]){title=(['about','archive','photos','multimedia'].includes(page)?ROUTES[page]:'اخبار '+ROUTES[page])+' | '+SITE;canon=origin+'/?page='+page}
 else if(u.searchParams.get('q')!==null||u.searchParams.get('tag')!==null){robots='<meta name="robots" content="noindex, follow">'}
 else if(!u.search){const items=(await loadNews(env,request)).slice(0,20);ld={'@context':'https://schema.org','@graph':[{'@type':'WebSite','@id':origin+'/#website',name:SITE,alternateName:['Jiroft Gozaresh','جیرفت‌گزارش','JiroftGozaresh'],url:origin+'/',inLanguage:'fa-IR',publisher:{'@id':origin+'/#org'},potentialAction:{'@type':'SearchAction',target:origin+'/?q={search_term_string}','query-input':'required name=search_term_string'}},{'@type':'NewsMediaOrganization','@id':origin+'/#org',name:SITE,alternateName:'Jiroft Gozaresh',url:origin+'/',logo:{'@type':'ImageObject',url:origin+'/assets/icon-512.png'}}]};
  if(items.length)body=`<nav id="ssr"><h1>${SITE}</h1><ul>${items.map(p=>`<li><a href="/?news=${encodeURIComponent(p.id)}">${esc(p.title)}</a></li>`).join('')}</ul></nav>`}
 const head=robots+`<link rel="canonical" href="${esc(canon)}"><link rel="alternate" type="application/rss+xml" title="${SITE}" href="${origin}/rss.xml"><meta property="og:type" content="${type}"><meta property="og:url" content="${esc(canon)}"><meta property="og:site_name" content="${SITE}"><meta property="og:image:alt" content="${esc(title)}"><meta name="twitter:card" content="summary_large_image">${ld?`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script>`:''}`;
 let out=html.replace(/<title>[^<]*<\/title>/,`<title>${esc(title)}</title>`)
  .replace(/<meta name="description" content="[^"]*">/,`<meta name="description" content="${esc(desc)}">`)
  .replace(/<meta property="og:title" content="[^"]*">/,`<meta property="og:title" content="${esc(title)}">`)
  .replace(/<meta property="og:description" content="[^"]*">/,`<meta property="og:description" content="${esc(desc)}">`)
  .replace(/<meta property="og:image" content="[^"]*">/,`<meta property="og:image" content="${esc(img)}">`)
  .replace('</head>',head+'</head>');
 if(body)out=out.replace('<main class="w" id="main" tabindex="-1">','<main class="w" id="main" tabindex="-1">'+body);
 return out}
export async function sitemap(request,env){const o=pubOrigin(request),items=await loadNews(env,request);
 const urls=[`<url><loc>${o}/</loc><changefreq>hourly</changefreq></url>`,...Object.keys(ROUTES).map(k=>`<url><loc>${o}/?page=${k}</loc><changefreq>daily</changefreq></url>`),
  ...items.filter(p=>p&&p.id&&!isNaN(Date.parse(p.stamp))).slice(0,5000).map(p=>`<url><loc>${o}/?news=${encodeURIComponent(p.id)}</loc><lastmod>${esc(new Date(isoOr(p.updated,p.stamp)).toISOString())}</lastmod></url>`)];
 return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${xmlc(urls.join('')).replace(/&(?!amp;|lt;|gt;|quot;|#39;)/g,'&amp;')}</urlset>`,{headers:{'content-type':'application/xml; charset=utf-8','cache-control':'public, max-age=900'}})}
export async function rss(request,env){const o=pubOrigin(request),items=(await loadNews(env,request)).slice(0,40);
 const it=items.filter(p=>p&&p.id&&!isNaN(Date.parse(p.stamp))).map(p=>`<item><title>${esc(p.title)}</title><link>${o}/?news=${encodeURIComponent(p.id)}</link><guid isPermaLink="false">${esc(p.id)}</guid><pubDate>${new Date(p.stamp).toUTCString()}</pubDate><category>${esc(p.section||'')}</category><description>${esc(clip(p.lead||p.body,400))}</description></item>`).join('');
 return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${SITE}</title><link>${o}/</link><description>اخبار جیرفت، عنبرآباد و جنوب کرمان</description><language>fa-IR</language>${items[0]?`<lastBuildDate>${new Date(isoOr(items[0].updated,items[0].stamp)).toUTCString()}</lastBuildDate>`:''}${xmlc(it)}</channel></rss>`,{headers:{'content-type':'application/rss+xml; charset=utf-8','cache-control':'public, max-age=600'}})}
export const robots=request=>new Response(`User-agent: *\nAllow: /\nDisallow: /?admin=1\nDisallow: /api/\nSitemap: ${pubOrigin(request)}/sitemap.xml\n`,{headers:{'content-type':'text/plain; charset=utf-8','cache-control':'public, max-age=86400'}});

/* ---------- news collector (editor drafts only) ---------- */
const FEEDS=[
 ['میراث هلیل','https://mirasehalil.ir/feed/'],['وارث جنوب','https://varesjonoub.ir/feed/'],['دوچار','https://douchar.ir/feed/'],
 ['تیتر کرمان','https://titrekerman.ir/feed/'],['جیرفت توسعه','https://www.jirofttoseeh.ir/feed/'],['آگاه','https://www.agaah.ir/rss?kw=%D8%AC%DB%8C%D8%B1%D9%81%D8%AA'],
 ['کرمان نو','https://kermaneno.ir/feed/'],['آگاه کرمان','https://www.agaah.ir/rss?kw=%DA%A9%D8%B1%D9%85%D8%A7%D9%86',1],['ایمنا','https://www.imna.ir/rss/tp/19',1],
 ['ایرنا کرمان','https://www.irna.ir/rss/tp/1027'],['ایسنا کرمان','https://www.isna.ir/rss/tp/278'],['تسنیم کرمان','https://www.tasnimnews.ir/fa/rss/feeds/67/0/13/1',1]];
const SOUTH=['جیرفت','کهنوج','عنبرآباد','منوجان','رودبار جنوب','قلعه گنج','قلعه‌گنج','فاریاب','جازموریان','ساردوئیه','دلفارد','جبالبارز','هلیل','جنوب کرمان','جنوب استان','نودژ','اسلام‌آباد','بلوک','درب بهشت','هنزا','مردهک','نرماشیر'];
const ent=t=>String(t||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&nbsp;/g,' ').replace(/&zwnj;/g,'\u200c').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#0?39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n));
const tag=(x,t)=>{const m=x.match(new RegExp('<'+t+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+t+'>','i'));return m?ent(m[1]):''};
const strip=h=>ent(h).replace(/<(script|style)[\s\S]*?<\/\1>/gi,'').replace(/<\/(p|div|h\d|li|br)>|<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n\n').trim();
const cleanText=t=>t.split('\n').filter(l=>!/^(به گزارش|منبع|The post|نوشته .* اولین بار|ادامه مطلب|بیشتر بخوانید)/.test(l.trim())).join('\n').replace(/^به گزارش[^،,]{0,80}[،,]\s*/,'').trim();
function parseFeed(xml,src){const out=[];for(const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)){const x=m[0];
 const title=strip(tag(x,'title')),link=strip(tag(x,'link'))||((x.match(/<guid[^>]*>([^<]+)/)||[])[1]||'');if(!title)continue;
 const html=tag(x,'content:encoded')||tag(x,'description');let pic=(x.match(/<enclosure[^>]+url="([^"]+)"[^>]*type="image/i)||x.match(/<media:(?:content|thumbnail)[^>]+url="([^"]+)"/i)||ent(html).match(/<img[^>]+src="(https?:[^"]+)"/i)||[])[1]||'';
 if(pic&&!/^https:/.test(pic))pic=pic.replace(/^http:/,'https:');if(!/^https:\/\//.test(pic))pic='';
 const safeLink=/^https?:\/\//i.test(link)?link:'';
 const body=cleanText(strip(html)).slice(0,8000),desc=cleanText(strip(tag(x,'description'))).slice(0,400);
 const d=Date.parse(strip(tag(x,'pubDate'))||strip(tag(x,'dc:date')))||0;
 const hay=title+' '+body.slice(0,1500);const hit=SOUTH.filter(k=>hay.includes(k));
 const rg=k=>title.includes(k)||(!SOUTH.some(z=>title.includes(z))&&body.slice(0,600).includes(k));const region=rg('عنبرآباد')?'عنبرآباد':rg('جیرفت')?'جیرفت':'جنوب کرمان';
 out.push({title,link:safeLink,pic,lead:desc&&desc!==body.slice(0,desc.length)?desc:body.split('\n')[0].slice(0,300),body,at:d,src,south:hit.length>0,score:hit.length,region})}return out}
async function collect(env,fresh){
 if(!fresh){const c=await env.NEWS.get('collect',{type:'json'});if(c&&Date.now()-c.t<15*6e4)return c}
 const res=await Promise.all(FEEDS.map(async([src,u,gen])=>{try{const r=await fetch(u,{headers:{'user-agent':'Mozilla/5.0 (compatible; JiroftGozareshBot/1.0)','accept':'application/rss+xml,application/xml,text/xml'},signal:AbortSignal.timeout(9000),cf:{cacheTtl:600}});if(!r.ok)return {src,err:r.status,items:[]};let its=parseFeed(await r.text(),src);if(gen)its=its.filter(i=>i.south||(i.title+i.body.slice(0,800)).includes('کرمان'));return {src,items:its}}catch(e){return {src,err:'timeout',items:[]}}}));
 const seen=new Set(),items=[];const cut=Date.now()-10*864e5;
 for(const it of res.flatMap(r=>r.items)){const k=it.title.replace(/[\s\u200c،:؛«»"'.!؟-]/g,'').slice(0,40);if(seen.has(k))continue;seen.add(k);if(it.at&&it.at<cut)continue;items.push(it)}
 items.sort((a,b)=>(b.south-a.south)||(b.at-a.at));
 const out={t:Date.now(),sources:res.map(r=>({src:r.src,n:r.items.length,err:r.err||''})),items:items.slice(0,80)};
 await env.NEWS.put('collect',JSON.stringify(out),{expirationTtl:86400});return out}

function pubOrigin(request){const u=new URL(request.url);return /(^|\.)jiroftgozaresh\.ir$|workers\.dev$/.test(u.hostname)?'https://jiroftgozaresh.ir':u.origin}
