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
  if(p==='/api/news'&&m==='GET')return await news.onRequestGet(ctx);
  if(p==='/api/publish'&&m==='POST')return await publish.onRequestPost(ctx);
  if(p==='/api/setup')return m==='POST'?await setup.onRequestPost(ctx):await setup.onRequestGet(ctx);
  if(p.startsWith('/api/img/')&&m==='GET'){ctx.params.id=p.slice(9);return await img.onRequestGet(ctx)}
  if(p.startsWith('/api/')){const r=await X.api(p,m,request,ctx.env);if(r)return r;return new Response('not found',{status:404})}
  if(p==='/sitemap.xml')return await X.sitemap(request,ctx.env);
  if(p==='/rss.xml'||p==='/feed')return await X.rss(request,ctx.env);
  if(p==='/robots.txt')return X.robots(request);
  if(/^\/n\/[\w-]{1,80}$/.test(p))return Response.redirect(url.origin+'/?news='+encodeURIComponent(p.slice(3)),301);
  if((p==='/'||p==='/index.html')&&m==='GET')return new Response(await X.ssr(index,request,ctx.env),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-cache','x-content-type-options':'nosniff'}});
 }catch(e){return new Response(JSON.stringify({error:'خطای سرور'}),{status:500,headers:{'content-type':'application/json; charset=utf-8'}})}
 const f=FILES[p];if(!f||(m!=='GET'&&m!=='HEAD'))return new Response('یافت نشد',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}});
 return new Response(m==='HEAD'?null:f[0],{headers:{'content-type':f[1],'cache-control':f[2],'x-content-type-options':'nosniff'}});
}};

// no-transform: stop Cloudflare from pre-compressing (Arvan then compresses per visitor's browser)
export default{async fetch(request,env,ctx){const res=await APP.fetch(request,env,ctx);try{if(res.status===101||res.webSocket)return res;const h=new Headers(res.headers);const cc=h.get('cache-control')||'';if(!/no-transform/.test(cc))h.set('cache-control',cc?cc+', no-transform':'no-transform');return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h})}catch{return res}}};
