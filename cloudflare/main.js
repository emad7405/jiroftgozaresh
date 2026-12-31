import index from './static/index.html';
import newsJson from './static/news.json.txt';
import manifest from './static/manifest.webmanifest.txt';
import sw from './static/sw.js.txt';
import logo from './static/assets/logo.webp';
import palms from './static/assets/palms.webp';
import scenes from './static/assets/scenes.webp';
import fa from './static/assets/vazirmatn-arabic.woff2';
import la from './static/assets/vazirmatn-latin.woff2';
import i192 from './static/assets/icon-192.png';
import i512 from './static/assets/icon-512.png';
import * as news from './news.js';
import * as publish from './publish.js';
import * as setup from './setup.js';
import * as img from './img.js';
import * as vid from './vid.js';
import * as X from './extra.js';
export {SiteDB} from './extra.js';
const Y='public, max-age=31536000, immutable', D='public, max-age=86400';
const FILES={
 '/':[index,'text/html; charset=utf-8','no-cache'],'/index.html':[index,'text/html; charset=utf-8','no-cache'],
 '/news.json':[newsJson,'application/json; charset=utf-8','no-cache'],
 '/manifest.webmanifest':[manifest,'application/manifest+json','no-cache'],'/sw.js':[sw,'text/javascript','no-cache'],
 '/assets/logo.webp':[logo,'image/webp',D],'/assets/palms.webp':[palms,'image/webp',D],'/assets/scenes.webp':[scenes,'image/webp',D],
 '/assets/vazirmatn-arabic.woff2':[fa,'font/woff2',Y],'/assets/vazirmatn-latin.woff2':[la,'font/woff2',Y],
 '/assets/icon-192.png':[i192,'image/png',D],'/assets/icon-512.png':[i512,'image/png',D]};
const ASSETS={fetch:async u=>{const f=FILES[new URL(u).pathname];return f?new Response(f[0],{headers:{'content-type':f[1]}}):new Response('',{status:404})}};

const APP={async fetch(request,env){
 const url=new URL(request.url),p=url.pathname,m=request.method,ctx={request,env:{...env,ASSETS},params:{}};
 try{
  // www → apex (one canonical host for Google); removed place sections → home
  if(url.hostname==='www.jiroftgozaresh.ir'&&(m==='GET'||m==='HEAD'))return Response.redirect('https://jiroftgozaresh.ir'+p+url.search,301);
  if((p==='/'||p==='/index.html')&&['jiroft','anbarabad','south-kerman'].includes(url.searchParams.get('page')||url.searchParams.get('s'))&&!url.searchParams.get('news'))return Response.redirect((/(^|\.)jiroftgozaresh\.ir$/.test(url.hostname)?'https://jiroftgozaresh.ir':url.origin)+'/',301);
  if(p==='/api/news'&&m==='GET')return await news.onRequestGet(ctx);
  if(p==='/api/publish'&&m==='POST')return await publish.onRequestPost(ctx);
  if(p==='/api/setup'&&(m==='POST'||m==='GET'))return m==='POST'?await setup.onRequestPost(ctx):await setup.onRequestGet(ctx);
  if(p.startsWith('/api/img/')&&(m==='GET'||m==='HEAD')){ctx.params.id=p.slice(9);return await img.onRequestGet(ctx)}
  // public photo address with a file extension so Arvan's CDN caches it in Iran (it bypasses /api/* paths)
  if(/^\/img\/[\w-]{6,80}\.(jpg|webp|png)$/.test(p)&&(m==='GET'||m==='HEAD')){ctx.params.id=p.slice(5,p.lastIndexOf('.'));return await img.onRequestGet(ctx)}
  // public video address with a file extension so Arvan's CDN caches it in Iran (it bypasses /api/* paths)
  if(/^\/media\/v[0-9a-f]{20}\.(mp4|webm)$/.test(p)&&(m==='GET'||m==='HEAD'))return await vid.handle('/api/vid/'+p.slice(7,28),m,request,ctx.env);
  if(p==='/api/vid'||p.startsWith('/api/vid/')){const r=await vid.handle(p,m,request,ctx.env);if(r)return r;return X.apiMiss(p,m)}
  if(p.startsWith('/api/')){const r=await X.api(p,m,request,ctx.env);if(r)return r;return X.apiMiss(p,m)}
  if(p==='/sitemap.xml')return await X.sitemap(request,ctx.env);
  if(p==='/rss.xml'||p==='/feed')return await X.rss(request,ctx.env);
  if(p==='/robots.txt')return X.robots(request);
  if(/^\/n\/[\w-]{1,80}$/.test(p))return Response.redirect(url.origin+'/?news='+encodeURIComponent(p.slice(3)),301);
  if((p==='/'||p==='/index.html')&&m==='GET')return new Response(await X.ssr(index,request,ctx.env),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-cache','x-content-type-options':'nosniff'}});
 }catch(e){return new Response(JSON.stringify({error:'خطای سرور'}),{status:500,headers:{'content-type':'application/json; charset=utf-8'}})}
 const f=FILES[p];if(!f||(m!=='GET'&&m!=='HEAD'))return new Response('یافت نشد',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}});
 return new Response(m==='HEAD'?null:f[0],{headers:{'content-type':f[1],'cache-control':f[2],'x-content-type-options':'nosniff'}});
}};

// Security headers on every response. The page is one file with inline script/style, so CSP allows inline but locks
// everything else down: own origin, https images, YouTube/Aparat frames, the e-Rasaneh trust seal.
const CSP="default-src 'self'; script-src 'self' 'unsafe-inline' https://trustseal.e-rasaneh.ir; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; media-src 'self' blob: https:; connect-src 'self' data: blob: https://trustseal.e-rasaneh.ir; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://www.aparat.com https://trustseal.e-rasaneh.ir; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
// no-transform: stop Cloudflare from pre-compressing (Arvan then compresses per visitor's browser)
export default{async fetch(request,env,ctx){const res=await APP.fetch(request,env,ctx);try{if(res.status===101||res.webSocket)return res;const h=new Headers(res.headers);
 // errors must never be cached by Arvan or browsers
 if(res.status>=400&&!h.get('cache-control'))h.set('cache-control','no-store');
 if(!h.get('cache-control'))h.set('cache-control','no-cache');
 const cc=h.get('cache-control');if(!/no-transform/.test(cc))h.set('cache-control',cc+', no-transform');
 h.set('x-content-type-options','nosniff');h.set('referrer-policy','strict-origin-when-cross-origin');
 if(new URL(request.url).protocol==='https:')h.set('strict-transport-security','max-age=31536000');
 const ct=h.get('content-type')||'';if(ct.startsWith('text/html')){h.set('content-security-policy',CSP);h.set('x-frame-options','SAMEORIGIN');h.set('permissions-policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()')}
 if(new URL(request.url).pathname.startsWith('/api/')&&!new URL(request.url).pathname.startsWith('/api/img/'))h.set('x-robots-tag','noindex');
 // the workers.dev address must not compete with jiroftgozaresh.ir in Google
 if(/workers\.dev$/.test(new URL(request.url).hostname))h.set('x-robots-tag','noindex, nofollow');
 return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h})}catch{return res}}};
