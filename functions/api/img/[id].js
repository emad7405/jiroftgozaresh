export async function onRequestGet({env,params}){
  const id=String(params.id||'');if(!/^[\w-]{6,80}$/.test(id))return new Response('not found',{status:404});
  const {value,metadata}=await env.NEWS.getWithMetadata('img:'+id,{type:'arrayBuffer'});
  if(!value)return new Response('not found',{status:404});
  return new Response(value,{headers:{'content-type':metadata?.type||'image/webp','cache-control':'public, max-age=31536000, immutable'}});
}
