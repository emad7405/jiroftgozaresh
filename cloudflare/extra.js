// Jiroft Gozaresh — server features: views, comments, polls, site settings, SEO (SSR meta, sitemap, RSS, robots), short links.
import {DurableObject} from 'cloudflare:workers';
import {json,checkPassword,slow,readBody} from './lib.js';

const SITE='جیرفت گزارش';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clip=(s,n)=>{s=String(s||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1)+'…':s};
async function sha(t){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(b)].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('')}
const ipOf=r=>r.headers.get('cf-connecting-ip')||'0';
const day=()=>new Date().toISOString().slice(0,10);

/* ---------- Durable Object with SQLite ---------- */
export class SiteDB extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.sql=ctx.storage.sql;
  for(const q of ['CREATE TABLE IF NOT EXISTS views(id TEXT,day TEXT,n INTEGER,PRIMARY KEY(id,day))','CREATE TABLE IF NOT EXISTS seen(k TEXT PRIMARY KEY,day TEXT)','CREATE TABLE IF NOT EXISTS comments(cid INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT,name TEXT,text TEXT,at TEXT,ok INTEGER DEFAULT 0,ip TEXT)','CREATE TABLE IF NOT EXISTS votes(id TEXT,opt INTEGER,voter TEXT,PRIMARY KEY(id,voter))'])this.sql.exec(q)}
 view(id,voter){const d=day(),k=voter+'|'+id;const s=[...this.sql.exec('SELECT day FROM seen WHERE k=?',k)][0];if(s&&s.day===d)return false;
  this.sql.exec('INSERT INTO seen(k,day) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET day=excluded.day',k,d);
  this.sql.exec('INSERT INTO views(id,day,n) VALUES(?,?,1) ON CONFLICT(id,day) DO UPDATE SET n=n+1',id,d);
  if(Math.random()<.01){const old=new Date(Date.now()-2*864e5).toISOString().slice(0,10);this.sql.exec('DELETE FROM seen WHERE day<?',old)}return true}
 top(days,limit=8){const from=new Date(Date.now()-(days-1)*864e5).toISOString().slice(0,10);return [...this.sql.exec('SELECT id,SUM(n) AS n FROM views WHERE day>=? GROUP BY id ORDER BY n DESC LIMIT ?',from,limit)]}
 counts(ids){if(!ids.length)return {};const out={};for(const r of this.sql.exec(`SELECT id,SUM(n) AS n FROM views WHERE id IN (${ids.map(()=>'?').join(',')}) GROUP BY id`,...ids))out[r.id]=r.n;return out}
 stats(){const total=[...this.sql.exec('SELECT COALESCE(SUM(n),0) AS n FROM views')][0].n,today=[...this.sql.exec('SELECT COALESCE(SUM(n),0) AS n FROM views WHERE day=?',day())][0].n;
  const week=[...this.sql.exec('SELECT day,SUM(n) AS n FROM views WHERE day>=? GROUP BY day ORDER BY day',new Date(Date.now()-6*864e5).toISOString().slice(0,10))];
  return {total,today,week,top:this.top(30,20),pending:[...this.sql.exec('SELECT COUNT(*) AS n FROM comments WHERE ok=0')][0].n}}
 addComment(id,name,text,ip){const recent=[...this.sql.exec("SELECT COUNT(*) AS n FROM comments WHERE ip=? AND at>?",ip,new Date(Date.now()-6e5).toISOString())][0].n;if(recent>=4)return {error:'تعداد نظرهای شما زیاد است؛ کمی بعد دوباره بفرستید.'};
  this.sql.exec('INSERT INTO comments(id,name,text,at,ip) VALUES(?,?,?,?,?)',id,name,text,new Date().toISOString(),ip);return {ok:true}}
 comments(id){return [...this.sql.exec('SELECT cid,name,text,at FROM comments WHERE id=? AND ok=1 ORDER BY cid',id)]}
 commentCounts(ids){if(!ids.length)return {};const out={};for(const r of this.sql.exec(`SELECT id,COUNT(*) AS n FROM comments WHERE ok=1 AND id IN (${ids.map(()=>'?').join(',')}) GROUP BY id`,...ids))out[r.id]=r.n;return out}
 pending(){return [...this.sql.exec('SELECT cid,id,name,text,at FROM comments WHERE ok=0 ORDER BY cid DESC LIMIT 200')]}
 moderate(cid,action){if(action==='approve')this.sql.exec('UPDATE comments SET ok=1 WHERE cid=?',cid);else this.sql.exec('DELETE FROM comments WHERE cid=?',cid);return {ok:true}}
 vote(id,opt,voter){try{this.sql.exec('INSERT INTO votes(id,opt,voter) VALUES(?,?,?)',id,opt,voter)}catch{return {error:'شما قبلاً رأی داده‌اید.',results:this.results(id)}}return {ok:true,results:this.results(id)}}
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
async function storeImg(env,data){const m=String(data||'').match(/^data:(image\/(?:webp|jpeg|png|gif));base64,([A-Za-z0-9+/=]+)$/);if(!m)return '';const bin=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));if(bin.length>2e6)return '';const id='ad-'+crypto.randomUUID().slice(0,12);await env.NEWS.put('img:'+id,bin,{metadata:{type:m[1]}});return '/api/img/'+id}

/* ---------- API router ---------- */
export async function api(p,m,request,env){
 if(p==='/api/view'&&m==='POST'){let b;try{b=await readBody(request,2000)}catch{return json({},400)}const id=String(b.id||'');if(!/^[\w-]{1,80}$/.test(id))return json({},400);
  await db(env).view(id,await sha(ipOf(request)+'|'+(request.headers.get('user-agent')||'')));return json({ok:true})}
 if(p==='/api/top'&&m==='GET'){const u=new URL(request.url),d=Math.min(30,Math.max(1,+u.searchParams.get('days')||1));return json(await db(env).top(d,8))}
 if(p==='/api/counts'&&m==='GET'){const ids=(new URL(request.url).searchParams.get('ids')||'').split(',').filter(x=>/^[\w-]{1,80}$/.test(x)).slice(0,60);const d=db(env);return json({views:await d.counts(ids),comments:await d.commentCounts(ids)})}
 if(p==='/api/comments'&&m==='GET'){const id=new URL(request.url).searchParams.get('id')||'';if(!/^[\w-]{1,80}$/.test(id))return json([]);return json(await db(env).comments(id))}
 if(p==='/api/comment'&&m==='POST'){let b;try{b=await readBody(request,8000)}catch{return json({error:'درخواست نامعتبر است.'},400)}
  if(b.website)return json({ok:true});// honeypot
  const id=String(b.id||''),name=String(b.name||'').trim().slice(0,40)||'ناشناس',text=String(b.text||'').trim();
  if(!/^[\w-]{1,80}$/.test(id)||text.length<3||text.length>1500)return json({error:'متن نظر باید بین ۳ تا ۱۵۰۰ حرف باشد.'},400);
  const r=await db(env).addComment(id,name,text,await sha(ipOf(request)));return json(r,r.error?429:200)}
 if(p==='/api/vote'&&m==='POST'){let b;try{b=await readBody(request,1000)}catch{return json({},400)}const id=String(b.id||''),opt=+b.opt;if(!/^[\w-]{1,80}$/.test(id)||!(opt>=0&&opt<8))return json({},400);
  const r=await db(env).vote(id,opt,await sha(ipOf(request)+'|'+String(b.device||'').slice(0,40)));return json(r)}
 if(p==='/api/results'&&m==='GET'){const id=new URL(request.url).searchParams.get('id')||'';return json(/^[\w-]{1,80}$/.test(id)?await db(env).results(id):{})}
 if(p==='/api/weather'&&m==='GET'){const ck=new Request('https://cache.local/wx-jiroft'),c=caches.default,hit=await c.match(ck);if(hit)return hit;
  const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=28.678&longitude=57.74&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FTehran&forecast_days=1');if(!r.ok)return json({error:'weather'},502);
  const out=new Response(await r.text(),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=1800'}});await c.put(ck,out.clone());return out}
 if(p==='/api/site'&&m==='GET'){return new Response(JSON.stringify(await loadSite(env)),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}})}
 // editor-only (password)
 if(['/api/site','/api/admin'].includes(p)&&m==='POST'){let b;try{b=await readBody(request,8e6)}catch{return json({error:'درخواست نامعتبر است.'},400)}
  const ok=await checkPassword(env,b.password);if(ok==='setup')return json({error:'setup',setup:true},409);if(ok!==true){await slow();return json({error:'رمز تحریریه درست نیست.'},403)}
  if(p==='/api/site'){const s=b.site||{};if(Array.isArray(s.ads))for(const a of s.ads)if(String(a?.img||'').startsWith('data:image/'))a.img=await storeImg(env,a.img);
   const clean=cleanSite(s);await env.NEWS.put('site',JSON.stringify(clean));return json({ok:true,site:clean})}
  if(b.action==='check')return json({ok:true});
  const d=db(env);
  if(b.action==='stats')return json(await d.stats());
  if(b.action==='pending')return json(await d.pending());
  if(b.action==='moderate'&&Number.isInteger(b.cid))return json(await d.moderate(b.cid,b.do==='approve'?'approve':'delete'));
  return json({error:'دستور نامعتبر'},400)}
 return null}

/* ---------- SEO ---------- */
const ROUTES={special:'ویژه خبری',photos:'گزارش تصویری','south-kerman':'جنوب کرمان',jiroft:'جیرفت',anbarabad:'عنبرآباد',politics:'سیاسی',economy:'اقتصادی',social:'اجتماعی',accidents:'حوادث',health:'سلامت',education:'آموزش',sports:'ورزشی',agriculture:'کشاورزی',roads:'راه‌ها',culture:'فرهنگ',reports:'گزارش مردمی',about:'درباره ما',archive:'آرشیو خبرها'};
const abs=(origin,u)=>!u?'':/^https:\/\//.test(u)?u:origin+(u.startsWith('/')?u:'/'+u);
const firstPic=p=>{if(p.pic&&!p.pic.startsWith('data:'))return p.pic;try{const g=JSON.parse(p.gallery||'[]');return g.find(x=>!String(x).startsWith('data:'))||''}catch{return ''}};
export async function ssr(html,request,env){
 const u=new URL(request.url),origin=u.origin,id=u.searchParams.get('news'),page=u.searchParams.get('page');
 let title=SITE+' | اخبار جیرفت و جنوب کرمان',desc='جیرفت گزارش؛ اخبار و گزارش‌های جیرفت، عنبرآباد و جنوب کرمان.',img=origin+'/assets/palms.webp',canon=origin+'/',type='website',ld=null,body='';
 if(id){const items=await loadNews(env,request),p=items.find(x=>x.id===id);
  if(p){title=p.title+' | '+SITE;desc=clip(p.lead||p.body,170);const pic=firstPic(p);if(pic)img=abs(origin,pic);canon=origin+'/?news='+encodeURIComponent(p.id);type='article';
   ld={'@context':'https://schema.org','@type':'NewsArticle',headline:clip(p.title,110),description:desc,image:[img],datePublished:p.stamp,dateModified:p.stamp,inLanguage:'fa-IR',mainEntityOfPage:canon,articleSection:p.section||'',keywords:p.tags||'',author:{'@type':p.author?'Person':'Organization',name:p.author||SITE},publisher:{'@type':'NewsMediaOrganization',name:SITE,logo:{'@type':'ImageObject',url:origin+'/assets/icon-512.png'}}};
   body=`<article id="ssr"><h1>${esc(p.title)}</h1>${p.lead?`<p><strong>${esc(p.lead)}</strong></p>`:''}${String(p.body||'').split(/\n+/).map(x=>`<p>${esc(x)}</p>`).join('')}</article>`}}
 else if(page&&ROUTES[page]){title=(page==='about'||page==='archive'||page==='photos'?ROUTES[page]:'اخبار '+ROUTES[page])+' | '+SITE;canon=origin+'/?page='+page}
 else if(!u.search){const items=(await loadNews(env,request)).slice(0,20);ld={'@context':'https://schema.org','@type':'NewsMediaOrganization',name:SITE,url:origin+'/',logo:origin+'/assets/icon-512.png'};
  if(items.length)body=`<nav id="ssr"><h1>${SITE}</h1><ul>${items.map(p=>`<li><a href="/?news=${encodeURIComponent(p.id)}">${esc(p.title)}</a></li>`).join('')}</ul></nav>`}
 const head=`<link rel="canonical" href="${esc(canon)}"><link rel="alternate" type="application/rss+xml" title="${SITE}" href="${origin}/rss.xml"><meta property="og:type" content="${type}"><meta property="og:url" content="${esc(canon)}"><meta property="og:site_name" content="${SITE}"><meta name="twitter:card" content="summary_large_image">${ld?`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script>`:''}`;
 let out=html.replace(/<title>[^<]*<\/title>/,`<title>${esc(title)}</title>`)
  .replace(/<meta name="description" content="[^"]*">/,`<meta name="description" content="${esc(desc)}">`)
  .replace(/<meta property="og:title" content="[^"]*">/,`<meta property="og:title" content="${esc(title)}">`)
  .replace(/<meta property="og:description" content="[^"]*">/,`<meta property="og:description" content="${esc(desc)}">`)
  .replace(/<meta property="og:image" content="[^"]*">/,`<meta property="og:image" content="${esc(img)}">`)
  .replace('</head>',head+'</head>');
 if(body)out=out.replace('<main class="w" id="main" tabindex="-1">','<main class="w" id="main" tabindex="-1">'+body);
 return out}
export async function sitemap(request,env){const o=new URL(request.url).origin,items=await loadNews(env,request);
 const urls=[`<url><loc>${o}/</loc><changefreq>hourly</changefreq></url>`,...Object.keys(ROUTES).map(k=>`<url><loc>${o}/?page=${k}</loc><changefreq>daily</changefreq></url>`),
  ...items.slice(0,5000).map(p=>`<url><loc>${o}/?news=${encodeURIComponent(p.id)}</loc><lastmod>${esc(p.stamp)}</lastmod></url>`)];
 return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('').replace(/&(?!amp;|lt;|gt;|quot;|#39;)/g,'&amp;')}</urlset>`,{headers:{'content-type':'application/xml; charset=utf-8','cache-control':'public, max-age=900'}})}
export async function rss(request,env){const o=new URL(request.url).origin,items=(await loadNews(env,request)).slice(0,40);
 const it=items.map(p=>`<item><title>${esc(p.title)}</title><link>${o}/?news=${encodeURIComponent(p.id)}</link><guid isPermaLink="false">${esc(p.id)}</guid><pubDate>${new Date(p.stamp).toUTCString()}</pubDate><category>${esc(p.section||'')}</category><description>${esc(clip(p.lead||p.body,400))}</description></item>`).join('');
 return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${SITE}</title><link>${o}/</link><description>اخبار جیرفت، عنبرآباد و جنوب کرمان</description><language>fa-IR</language>${it}</channel></rss>`,{headers:{'content-type':'application/rss+xml; charset=utf-8','cache-control':'public, max-age=600'}})}
export const robots=request=>new Response(`User-agent: *\nAllow: /\nDisallow: /?admin=1\nDisallow: /api/\nSitemap: ${new URL(request.url).origin}/sitemap.xml\n`,{headers:{'content-type':'text/plain; charset=utf-8'}});
