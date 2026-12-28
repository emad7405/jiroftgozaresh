import {json,checkPassword,slow,readBody} from '../_lib.js';
async function storeImg(env,pid,data){const m=data.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);if(!m)return {error:'تصویر نامعتبر است.'};
  const bin=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));if(bin.length>3e6)return {error:'حجم تصویر زیاد است.'};
  const id=(pid.replace(/[^\w-]/g,'').slice(0,40)||'img')+'-'+crypto.randomUUID().slice(0,8);await env.NEWS.put('img:'+id,bin,{metadata:{type:m[1]}});return {url:'/api/img/'+id}}
const S=(v,n)=>typeof v==='string'&&v.length<=n;
function valid(p){return p&&S(p.id,80)&&S(p.title,300)&&p.title.trim()&&S(p.body,60000)&&p.body.trim()&&S(p.stamp,40)&&!isNaN(Date.parse(p.stamp))
  &&['lead','author','region','section','urgent','video','updated','source','srcurl','tags'].every(k=>p[k]==null||S(p[k],k==='lead'?2000:500))&&(p.pic==null||S(p.pic,9e6))&&(p.gallery==null||S(p.gallery,4e7))&&(p.audio==null||S(p.audio,1.3e7))}
export async function onRequestPost({env,request}){
  let b;try{b=await readBody(request,4e7)}catch{return json({error:'درخواست نامعتبر است.'},400)}
  const ok=await checkPassword(env,b.password);
  if(ok==='setup')return json({error:'setup',setup:true},409);
  if(ok!==true){await slow();return json({error:'رمز تحریریه درست نیست.'},403)}
  if(!Array.isArray(b.items)||b.items.length>3000||!b.items.every(valid))return json({error:'فهرست خبرها معتبر نیست.'},400);
  // concurrency: the list the editor started from must still be current
  let cur=await env.NEWS.get('news');if(cur===null){const r=await env.ASSETS.fetch(new URL('/news.json',request.url));cur=r.ok?await r.text():'[]'}
  if(JSON.stringify(JSON.parse(cur))!==JSON.stringify(b.base))return json({error:'فهرست خبرها در این فاصله تغییر کرده است. صفحه را تازه کنید.'},409);
  const items=[];
  for(const p of b.items){const q={...p};
    if(typeof q.pic==='string'&&q.pic.startsWith('data:image/')){
      const m=q.pic.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);if(!m)return json({error:'تصویر نامعتبر است.'},400);
      const bin=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));if(bin.length>3e6)return json({error:'حجم تصویر زیاد است.'},400);
      const id=(q.id.replace(/[^\w-]/g,'').slice(0,40)||'img')+'-'+crypto.randomUUID().slice(0,8);
      await env.NEWS.put('img:'+id,bin,{metadata:{type:m[1]}});q.pic='/api/img/'+id}
    else if(q.pic&&!/^https:\/\//.test(q.pic)&&!/^\/api\/img\/[\w-]+$/.test(q.pic))q.pic='';
    if(q.gallery){let g;try{g=JSON.parse(q.gallery)}catch{return json({error:'گالری نامعتبر است.'},400)}
      if(!Array.isArray(g)||g.length>12)return json({error:'حداکثر ۱۲ عکس برای هر خبر.'},400);
      const out=[];for(const u of g){if(typeof u!=='string')continue;
        if(u.startsWith('data:image/')){const r=await storeImg(env,q.id,u);if(r.error)return json(r,400);out.push(r.url)}
        else if(/^https:\/\//.test(u)||/^\/api\/img\/[\w-]+$/.test(u))out.push(u)}
      q.gallery=out.length?JSON.stringify(out):''}
    if(typeof q.audio==='string'&&q.audio.startsWith('data:audio/')){
      const m=q.audio.match(/^data:(audio\/(?:mpeg|mp3|wav|x-wav|webm|ogg|mp4|aac|x-m4a))(?:;[^;,]*)*;base64,([A-Za-z0-9+/=]+)$/);if(!m)return json({error:'فایل صوتی نامعتبر است.'},400);
      const bin=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));if(bin.length>9e6)return json({error:'حجم فایل صوتی زیاد است.'},400);
      const id=(q.id.replace(/[^\w-]/g,'').slice(0,40)||'aud')+'-'+crypto.randomUUID().slice(0,8);
      await env.NEWS.put('aud:'+id,bin,{metadata:{type:m[1]==='audio/mp3'?'audio/mpeg':m[1]}});q.audio='/api/aud/'+id}
    else if(q.audio&&!/^\/api\/aud\/[\w-]+$/.test(q.audio))q.audio='';
    items.push(q)}
  await env.NEWS.put('news',JSON.stringify(items));
  return json({ok:true,items});
}
