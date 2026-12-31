const CACHE='jg-v41';
const SHELL=['./','index.html','manifest.webmanifest','assets/logo.webp','assets/palms.webp','assets/scenes.webp','assets/vazirmatn-arabic.woff2','assets/vazirmatn-latin.woff2','assets/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  // videos and any byte-range request go straight to the network (never cached here; Arvan caches them)
  if(e.request.headers.has('range')||u.pathname.includes('/api/vid/')||u.pathname.includes('/media/'))return;
  if(u.pathname.includes('/api/')&&!u.pathname.includes('/api/img/')&&!u.pathname.endsWith('/api/news'))return;
  // pages and news: network first so new stories and designs show at once
  if(e.request.mode==='navigate'||u.pathname.endsWith('/news.json')||u.pathname.endsWith('/api/news')||u.pathname.endsWith('/index.html')){
    const nav=e.request.mode==='navigate';
    e.respondWith(fetch(e.request).then(r=>{if(r.ok&&r.type==='basic'){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{})}return r}).catch(()=>caches.match(e.request).then(r=>r||(nav?caches.match('./'):Response.error()))));
    return}
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))
});
