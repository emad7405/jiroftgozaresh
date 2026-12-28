const enc=new TextEncoder();
export const json=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
async function derive(password,salt){const k=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);return b64(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Uint8Array.from(atob(salt),c=>c.charCodeAt(0)),iterations:100000},k,256))}
export async function makeHash(password){const s=b64(crypto.getRandomValues(new Uint8Array(16)));return {salt:s,hash:await derive(password,s)}}
export async function checkPassword(env,password){const a=await env.NEWS.get('admin',{type:'json'});if(!a)return 'setup';if(typeof password!=='string'||!password)return false;const h=await derive(password,a.salt);let d=h.length^a.hash.length;for(let i=0;i<Math.min(h.length,a.hash.length);i++)d|=h.charCodeAt(i)^a.hash.charCodeAt(i);return d===0}
export const slow=()=>new Promise(r=>setTimeout(r,900));
export async function readBody(request,max=12e6){const t=await request.text();if(t.length>max)throw Error('too large');return JSON.parse(t)}
