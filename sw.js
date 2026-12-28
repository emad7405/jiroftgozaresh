const CACHE='jg-v10';
const SHELL=['./','index.html','manifest.webmanifest','assets/logo.webp','assets/palms.webp','assets/scenes.webp','assets/vazirmatn-arabic.woff2','assets/vazirmatn-latin.woff2','assets/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.includes('/api/')&&!u.pathname.includes('/api/img/')&&!u.pathname.endsWith('/api/news'))return;
  // pages and news: network first so new stories and designs show at once
  if(e.request.mode==='navigate'||u.pathname.endsWith('/news.json')||u.pathname.endsWith('/api/news')||u.pathname.endsWith('/index.html')){
    e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('./'))));
    return}
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))
});
