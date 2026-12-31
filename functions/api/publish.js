import {json,guardedPassword,LOCKED,readBody,gcVideos} from '../_lib.js';
async function storeImg(env,pid,data){const m=data.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);if(!m)return {error:'تصویر نامعتبر است.'};
  const bin=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));if(bin.length>3e6)return {error:'حجم تصویر زیاد است.'};
  const id=(pid.replace(/[^\w-]/g,'').slice(0,40)||'img')+'-'+crypto.randomUUID().slice(0,8);await env.NEWS.put('img:'+id,bin,{metadata:{type:m[1],size:bin.length}});return {url:'/api/img/'+id}}
const S=(v,n)=>typeof v==='string'&&v.length<=n;
function valid(p){return p&&typeof p==='object'&&typeof p.id==='string'&&/^[\w-]{1,80}$/.test(p.id)&&S(p.title,300)&&p.title.trim()&&S(p.body,60000)&&p.body.trim()&&S(p.stamp,40)&&!isNaN(Date.parse(p.stamp))
  &&['lead','author','region','section','urgent','video','vfile','updated','source','srcurl','tags','poll'].every(k=>p[k]==null||S(p[k],k==='lead'?2000:k==='poll'?1200:500))&&(p.pic==null||S(p.pic,9e6))&&(p.gallery==null||S(p.gallery,4e7))}
export async function onRequestPost({env,request}){
  let b;try{b=await readBody(request,4e7)}catch{return json({error:'درخواست نامعتبر است.'},400)}
  const ok=await guardedPassword(env,request,b.password);
  if(ok==='setup')return json({error:'setup',setup:true},409);
  if(ok==='locked')return json({error:LOCKED},429);
  if(ok!==true)return json({error:'رمز تحریریه درست نیست.'},403);
  if(!Array.isArray(b.items)||b.items.length>3000||!b.items.every(valid)||new Set(b.items.map(p=>p.id)).size!==b.items.length)return json({error:'فهرست خبرها معتبر نیست.'},400);
  // one publish at a time (two editors pressing publish together must not overwrite each other)
  const lock=env.SITEDB?env.SITEDB.get(env.SITEDB.idFromName('main')):null,lockId=crypto.randomUUID();
  if(lock&&!await lock.lockTake('publish',lockId,90000))return json({error:'انتشار دیگری در حال انجام است؛ چند ثانیه بعد دوباره بزنید.'},409);
  try{return await doPublish(env,request,b)}finally{if(lock)await lock.lockFree('publish',lockId)}
}
async function doPublish(env,request,b){
  // concurrency: the list the editor started from must still be current
  let cur=await env.NEWS.get('news');if(cur===null){const r=await env.ASSETS.fetch(new URL('/news.json',request.url));cur=r.ok?await r.text():'[]'}
  if(JSON.stringify(JSON.parse(cur))!==JSON.stringify(b.base))return json({error:'فهرست خبرها در این فاصله تغییر کرده است. صفحه را تازه کنید.'},409);
  const items=[];
  for(const p of b.items){const q={...p};
    if(typeof q.pic==='string'&&q.pic.startsWith('data:image/')){
      const m=q.pic.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);if(!m)return json({error:'تصویر نامعتبر است.'},400);
      const bin=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));if(bin.length>3e6)return json({error:'حجم تصویر زیاد است.'},400);
      const id=(q.id.replace(/[^\w-]/g,'').slice(0,40)||'img')+'-'+crypto.randomUUID().slice(0,8);
      await env.NEWS.put('img:'+id,bin,{metadata:{type:m[1],size:bin.length}});q.pic='/api/img/'+id}
    else if(q.pic&&!/^https:\/\//.test(q.pic)&&!/^\/api\/img\/[\w-]+$/.test(q.pic))q.pic='';
    if(typeof q.thumb==='string'&&q.thumb.startsWith('data:image/')){const r=await storeImg(env,q.id+'-t',q.thumb);q.thumb=r.error?'':r.url}
    else if(q.thumb&&!/^\/api\/img\/[\w-]+$/.test(q.thumb))delete q.thumb;
    if(!q.pic||/^https:\/\//.test(q.pic))delete q.thumb;
    // photo / thumbnail pixel widths (for srcset); only small integers
    for(const k of ['tw','pw'])if(!(Number.isInteger(q[k])&&q[k]>0&&q[k]<=8000)||(k==='tw'&&!q.thumb)||!/^\/api\/img\//.test(q.pic||''))delete q[k];
    // uploaded video: only our own /api/vid/<id>, and a newly attached one must be fully uploaded
    if(q.vfile){if(!/^\/api\/vid\/v[0-9a-f]{20}$/.test(q.vfile))delete q.vfile;
      else if(!cur.includes(q.vfile)){const man=await env.NEWS.get('vid:'+q.vfile.slice(9),{type:'json'});if(!man)return json({error:'ویدیوی خبر «'+String(q.title).slice(0,40)+'» کامل بارگذاری نشده است؛ آن را دوباره بارگذاری کنید.'},400)}}
    else delete q.vfile;
    if(q.gallery){let g;try{g=JSON.parse(q.gallery)}catch{return json({error:'گالری نامعتبر است.'},400)}
      if(!Array.isArray(g)||g.length>12)return json({error:'حداکثر ۱۲ عکس برای هر خبر.'},400);
      const out=[];for(const u of g){if(typeof u!=='string')continue;
        if(u.startsWith('data:image/')){const r=await storeImg(env,q.id,u);if(r.error)return json(r,400);out.push(r.url)}
        else if(/^https:\/\//.test(u)||/^\/api\/img\/[\w-]+$/.test(u))out.push(u)}
      q.gallery=out.length?JSON.stringify(out):''}
    items.push(q)}
  await env.NEWS.put('news',JSON.stringify(items));
  // remove photos no longer used by any story (keeps storage from filling up)
  try{const used=new Set(JSON.stringify(items).match(/\/api\/img\/[\w-]+/g)||[]);const site=await env.NEWS.get('site')||'';(site.match(/\/api\/img\/[\w-]+/g)||[]).forEach(x=>used.add(x));
    const gone=[...new Set(cur.match(/\/api\/img\/[\w-]+/g)||[])].filter(x=>!used.has(x));for(const x of gone.slice(0,200))await env.NEWS.delete('img:'+x.slice(9))}catch{}
  try{await gcVideos(env,cur,JSON.stringify(items))}catch{}
  return json({ok:true,items});
}
