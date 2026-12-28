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
import * as aud from './aud.js';
const Y='public, max-age=31536000, immutable', D='public, max-age=86400';
const FILES={
 '/':[index,'text/html; charset=utf-8','no-cache'],'/index.html':[index,'text/html; charset=utf-8','no-cache'],
 '/news.json':[newsJson,'application/json; charset=utf-8','no-cache'],
 '/manifest.webmanifest':[manifest,'application/manifest+json','no-cache'],'/sw.js':[sw,'text/javascript','no-cache'],
 '/assets/logo.webp':[logo,'image/webp',D],'/assets/palms.webp':[palms,'image/webp',D],'/assets/scenes.webp':[scenes,'image/webp',D],
 '/assets/vazirmatn-arabic.woff2':[fa,'font/woff2',Y],'/assets/vazirmatn-latin.woff2':[la,'font/woff2',Y],
 '/assets/icon-192.png':[i192,'image/png',D],'/assets/icon-512.png':[i512,'image/png',D]};
const ASSETS={fetch:async u=>{const f=FILES[new URL(u).pathname];return f?new Response(f[0],{headers:{'content-type':f[1]}}):new Response('',{status:404})}};

const TT={mjs:'text/javascript; charset=utf-8',js:'text/javascript; charset=utf-8',wasm:'application/wasm',json:'application/json; charset=utf-8',onnx:'application/octet-stream',data:'application/octet-stream'};
async function tts(p,env,request){
 const name=p.split('/').pop();if(!/^[\w.-]{3,80}$/.test(name))return new Response('not found',{status:404});
 const ext=name.split('.').pop(),type=TT[ext];if(!type)return new Response('not found',{status:404});
 const cache=caches.default,ck=new Request(new URL('/tts/'+name,request.url));
 const hit=await cache.match(ck);if(hit)return hit;
 const idx=await env.NEWS.get('ttsidx:'+name,{type:'json'});if(!idx)return new Response('not found',{status:404});
 const h={'content-type':type,'cache-control':'public, max-age=31536000, immutable','content-length':String(idx.size),'access-control-allow-origin':'*'};
 if(request.method==='HEAD')return new Response(null,{headers:h});
 if(idx.parts===1){const v=await env.NEWS.get('tts:'+name+'#0',{type:'arrayBuffer'});const r=new Response(v,{headers:h});if(idx.size<5e6)await cache.put(ck,r.clone());return r}
 const {readable,writable}=new FixedLengthStream(idx.size);
 (async()=>{const w=writable.getWriter();try{for(let i=0;i<idx.parts;i++){const v=await env.NEWS.get('tts:'+name+'#'+i,{type:'arrayBuffer'});await w.write(new Uint8Array(v))}await w.close()}catch(e){await w.abort(e)}})();
 return new Response(readable,{headers:h});
}
export default{async fetch(request,env){
 const url=new URL(request.url),p=url.pathname,m=request.method,ctx={request,env:{...env,ASSETS},params:{}};
 try{
  if(p==='/api/news'&&m==='GET')return await news.onRequestGet(ctx);
  if(p==='/api/publish'&&m==='POST')return await publish.onRequestPost(ctx);
  if(p==='/api/setup')return m==='POST'?await setup.onRequestPost(ctx):await setup.onRequestGet(ctx);
  if(p.startsWith('/api/img/')&&m==='GET'){ctx.params.id=p.slice(9);return await img.onRequestGet(ctx)}
  if(p.startsWith('/tts/')&&(m==='GET'||m==='HEAD'))return await tts(p,env,request);
  if(p.startsWith('/api/aud/')&&m==='GET'){ctx.params.id=p.slice(9);return await aud.onRequestGet(ctx)}
  if(p.startsWith('/api/'))return new Response('not found',{status:404});
 }catch(e){return new Response(JSON.stringify({error:'خطای سرور'}),{status:500,headers:{'content-type':'application/json; charset=utf-8'}})}
 const f=FILES[p];if(!f||(m!=='GET'&&m!=='HEAD'))return new Response('یافت نشد',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}});
 return new Response(m==='HEAD'?null:f[0],{headers:{'content-type':f[1],'cache-control':f[2],'x-content-type-options':'nosniff'}});
}};
