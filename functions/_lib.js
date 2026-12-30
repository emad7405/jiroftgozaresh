const enc=new TextEncoder();
export const json=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
async function derive(password,salt){const k=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);return b64(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Uint8Array.from(atob(salt),c=>c.charCodeAt(0)),iterations:100000},k,256))}
export async function makeHash(password){const s=b64(crypto.getRandomValues(new Uint8Array(16)));return {salt:s,hash:await derive(password,s)}}
export async function checkPassword(env,password){const a=await env.NEWS.get('admin',{type:'json'});if(!a)return 'setup';if(typeof password!=='string'||!password)return false;const h=await derive(password,a.salt);let d=h.length^a.hash.length;for(let i=0;i<Math.min(h.length,a.hash.length);i++)d|=h.charCodeAt(i)^a.hash.charCodeAt(i);return d===0}
export const slow=()=>new Promise(r=>setTimeout(r,900));
// JSON object bodies only; refuse oversized bodies before reading them
export async function readBody(request,max=12e6){const cl=+(request.headers.get('content-length')||0);if(cl>max*1.1)throw Error('too large');const t=await request.text();if(t.length>max)throw Error('too large');const o=JSON.parse(t);if(!o||typeof o!=='object'||Array.isArray(o))throw Error('not an object');return o}
// visitor IP: Arvan's ar-real-ip is trusted only when the request really came through Arvan (its edge IPs / ASN)
const ARVAN=['185.143.232.0/22','188.229.116.16/30','94.101.182.0/27','2.144.3.128/28','37.32.16.0/27','37.32.17.0/27','37.32.18.0/27','37.32.19.0/27','185.215.232.0/22','178.131.120.48/28','94.101.183.0/28','78.157.36.112/28','95.38.61.80/28','193.24.119.0/29'];
const ip4=s=>{const m=String(s).match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);return m?((+m[1]<<24)>>>0)+(+m[2]<<16)+(+m[3]<<8)+(+m[4]):null};
export const viaArvan=r=>{const n=ip4(r.headers.get('cf-connecting-ip')||'');if(n!==null&&ARVAN.some(c=>{const [b,l]=c.split('/'),m=l==='0'?0:(~0<<(32-l))>>>0;return ((n&m)>>>0)===((ip4(b)&m)>>>0)}))return true;return [202468,205585].includes(r.cf?.asn)};
export const ipOf=r=>(viaArvan(r)&&(r.headers.get('ar-real-ip')||(r.headers.get('x-forwarded-for')||'').split(',')[0].trim()))||r.headers.get('cf-connecting-ip')||'0';
export async function sha(t){const b=await crypto.subtle.digest('SHA-256',enc.encode(t));return [...new Uint8Array(b)].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('')}
// password check with per-visitor lockout: 8 wrong tries in 15 minutes locks that visitor out for the rest of the window
export async function guardedPassword(env,request,password){const d=env.SITEDB?env.SITEDB.get(env.SITEDB.idFromName('main')):null,k=await sha('pw|'+ipOf(request));
  if(d&&await d.failsLocked(k))return 'locked';const ok=await checkPassword(env,password);if(ok===false){if(d)await d.failAdd(k);await slow()}return ok}
export const LOCKED='تلاش‌های ناموفق زیاد بود؛ ۱۵ دقیقه بعد دوباره امتحان کنید.';
