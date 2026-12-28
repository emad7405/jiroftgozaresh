import {json} from '../_lib.js';
export async function onRequestGet({env,request}){
  let v=await env.NEWS.get('news');
  if(v===null){const r=await env.ASSETS.fetch(new URL('/news.json',request.url));v=r.ok?await r.text():'[]'}
  return new Response(v,{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
}
