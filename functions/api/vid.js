// Uploaded story videos, stored in KV within the free limits:
//  vidt:<id>         upload session {type,size,chunk,count,at,tok} while uploading (removed when complete)
//  vid:<id>          manifest JSON {type,size,chunk,count,at,done}, written once when the upload completes (metadata {size,done,at})
//                    (never read before it exists, so KV edge caching can't serve a stale "not finished" copy)
//  vidc:<id>:<n>     raw bytes, 8 MB per chunk (KV value max 25 MB; Worker request body max 100 MB)
// Upload: POST /api/vid {password,action:'init',type,size}  ->  PUT /api/vid/<id>/<n> (x-vid-token)  ->  POST /api/vid/<id>/done
// Serve:  GET/HEAD /api/vid/<id> with Range (206) support, immutable cache so Arvan keeps it at the edge.
import {json,guardedPassword,LOCKED,readBody,sha,delVid,VID_RE} from '../_lib.js';
export const VMAX=60*1024*1024,VCH=8*1024*1024;
const TYPES={'video/mp4':'video/mp4','video/x-m4v':'video/mp4','video/quicktime':'video/mp4','video/webm':'video/webm'};
const usedIds=async env=>new Set(((await env.NEWS.get('news'))||'').match(/\/api\/vid\/v[0-9a-f]{20}/g)||[]);
// first bytes must look like a video container: ISO-BMFF/QuickTime box or EBML (WebM)
function sniff(u8){if(u8.length<12)return false;if(u8[0]===0x1a&&u8[1]===0x45&&u8[2]===0xdf&&u8[3]===0xa3)return true;
  const box=String.fromCharCode(u8[4],u8[5],u8[6],u8[7]);return ['ftyp','moov','mdat','wide','free','skip','pnot'].includes(box)}

async function serve(env,request,id,head){
  const man=await env.NEWS.get('vid:'+id,{type:'json'});
  if(!man)return new Response('not found',{status:404,headers:{'cache-control':'no-store'}});
  const size=man.size,etag='"'+id+'"',base={'content-type':man.type,'accept-ranges':'bytes','cache-control':'public, max-age=31536000, immutable','etag':etag,'x-content-type-options':'nosniff'};
  if((request.headers.get('if-none-match')||'').includes(etag))return new Response(null,{status:304,headers:base});
  let start=0,end=size-1,partial=false;const rg=request.headers.get('range'),ifr=request.headers.get('if-range');
  if(rg&&(!ifr||ifr===etag)){const r=rg.trim().match(/^bytes=(\d*)-(\d*)$/);
    if(r&&(r[1]!==''||r[2]!=='')){
      if(r[1]===''){const n=+r[2];start=Math.max(0,size-n);if(!n)start=size}else{start=+r[1];if(r[2]!=='')end=Math.min(+r[2],size-1)}
      if(start>=size||start>end)return new Response(null,{status:416,headers:{'content-range':'bytes */'+size,'cache-control':'no-store'}});
      partial=true}}
  const len=end-start+1,h={...base,'content-length':String(len)};if(partial)h['content-range']=`bytes ${start}-${end}/${size}`;
  if(head)return new Response(null,{status:partial?206:200,headers:h});
  const C=man.chunk,first=Math.floor(start/C),last=Math.floor(end/C);
  const get=n=>env.NEWS.get('vidc:'+id+':'+n,{type:'arrayBuffer',cacheTtl:86400});
  let buf=await get(first);if(!buf)return new Response('video data missing',{status:502,headers:{'cache-control':'no-store'}});
  let i=first;const {readable,writable}=new FixedLengthStream(len);
  (async()=>{const w=writable.getWriter();try{for(;i<=last;i++){if(i!==first)buf=await get(i);if(!buf)throw Error('chunk '+i);
      const s=i===first?start-i*C:0,e=i===last?end-i*C+1:buf.byteLength;await w.write(new Uint8Array(buf,s,e-s));buf=null}
    await w.close()}catch(e){try{await w.abort(e)}catch{}}})();
  return new Response(readable,{status:partial?206:200,headers:h})}

export async function handle(p,m,request,env,ctx){
  if(p==='/api/vid'){if(m!=='POST')return null;
    let b;try{b=await readBody(request,4000)}catch{return json({error:'درخواست نامعتبر است.'},400)}
    const ok=await guardedPassword(env,request,b.password);
    if(ok==='setup')return json({error:'setup',setup:true},409);if(ok==='locked')return json({error:LOCKED},429);if(ok!==true)return json({error:'رمز تحریریه درست نیست.'},403);
    if(b.action==='init'){const type=TYPES[String(b.type||'').toLowerCase()],size=b.size;
      if(!type)return json({error:'فقط ویدیوی MP4، WebM یا MOV پذیرفته می‌شود.'},400);
      if(!Number.isInteger(size)||size<1024)return json({error:'فایل ویدیو خالی یا نامعتبر است.'},400);
      if(size>VMAX)return json({error:'حجم ویدیو بیش از ۶۰ مگابایت است.'},413);
      const id='v'+crypto.randomUUID().replace(/-/g,'').slice(0,20),token=crypto.randomUUID()+crypto.randomUUID(),count=Math.ceil(size/VCH),at=Date.now();
      await env.NEWS.put('vidt:'+id,JSON.stringify({type,size,chunk:VCH,count,at,tok:await sha('vt|'+token)}),{metadata:{size,at}});
      return json({ok:true,id,token,chunk:VCH,count,url:'/api/vid/'+id})}
    if(b.action==='del'){const id=String(b.id||'');if(!VID_RE.test(id))return json({error:'شناسه نامعتبر است.'},400);
      if((await usedIds(env)).has('/api/vid/'+id))return json({error:'این ویدیو در یک خبر منتشرشده استفاده می‌شود.'},409);
      await delVid(env,id);return json({ok:true})}
    return json({error:'دستور نامعتبر'},400)}
  const mm=p.match(/^\/api\/vid\/(v[0-9a-f]{20})(?:\/(\d{1,2}|done))?$/);if(!mm)return null;
  const id=mm[1],sub=mm[2];
  if(sub===undefined){if(m==='GET'||m==='HEAD')return serve(env,request,id,m==='HEAD');return null}
  // upload steps: authorised by the one-time token issued at init (the password is checked once, at init)
  const tok=request.headers.get('x-vid-token')||'',man=tok?await env.NEWS.get('vidt:'+id,{type:'json'}):null;
  if(!man||!man.tok||man.tok!==await sha('vt|'+tok))return json({error:'نشست بارگذاری نامعتبر است؛ دوباره بارگذاری کنید.'},403);
  if(Date.now()-man.at>6*36e5)return json({error:'نشست بارگذاری منقضی شده است؛ دوباره بارگذاری کنید.'},403);
  if(sub==='done'){if(m!=='POST')return null;const {tok:_,...rest}=man;await env.NEWS.put('vid:'+id,JSON.stringify({...rest,done:true}),{metadata:{size:man.size,done:true,at:man.at}});await env.NEWS.delete('vidt:'+id);return json({ok:true,url:'/api/vid/'+id})}
  if(m!=='PUT')return null;
  const n=+sub;if(n>=man.count)return json({error:'شمارهٔ بخش نادرست است.'},400);
  const want=n<man.count-1?man.chunk:man.size-man.chunk*(man.count-1),cl=+(request.headers.get('content-length')||0);
  if(cl&&cl!==want)return json({error:'اندازهٔ بخش نادرست است.'},400);
  const buf=await request.arrayBuffer();if(buf.byteLength!==want)return json({error:'اندازهٔ بخش نادرست است.'},400);
  if(n===0&&!sniff(new Uint8Array(buf,0,Math.min(16,buf.byteLength))))return json({error:'این فایل ویدیوی معتبر نیست.'},400);
  await env.NEWS.put('vidc:'+id+':'+n,buf);return json({ok:true,n})}
