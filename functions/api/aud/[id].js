export async function onRequestGet({env,params,request}){
  const id=String(params.id||'');if(!/^[\w-]{6,80}$/.test(id))return new Response('not found',{status:404});
  const {value,metadata}=await env.NEWS.getWithMetadata('aud:'+id,{type:'arrayBuffer'});
  if(!value)return new Response('not found',{status:404});
  const type=metadata?.type||'audio/mpeg',size=value.byteLength,h={'content-type':type,'accept-ranges':'bytes','cache-control':'public, max-age=31536000, immutable'};
  const r=/^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range')||'');
  if(r&&(r[1]||r[2])){let a=r[1]?+r[1]:Math.max(0,size-+r[2]),b=r[1]&&r[2]?Math.min(+r[2],size-1):size-1;
    if(a>=size||a>b)return new Response(null,{status:416,headers:{'content-range':'bytes */'+size}});
    return new Response(value.slice(a,b+1),{status:206,headers:{...h,'content-range':`bytes ${a}-${b}/${size}`,'content-length':String(b-a+1)}})}
  return new Response(value,{headers:{...h,'content-length':String(size)}});
}
