export async function onRequestGet({env,params,request}){
  const id=String(params.id||'');if(!/^[\w-]{6,80}$/.test(id))return new Response('not found',{status:404});
  const cache=globalThis.caches?.default,key=new Request(new URL('/api/img/'+id,request.url));
  if(cache){const hit=await cache.match(key);if(hit)return hit}
  const {value,metadata}=await env.NEWS.getWithMetadata('img:'+id,{type:'arrayBuffer'});
  if(!value)return new Response('not found',{status:404});
  const res=new Response(value,{headers:{'content-type':metadata?.type||'image/webp','cache-control':'public, max-age=31536000, immutable'}});
  if(cache)await cache.put(key,res.clone());return res;
}
