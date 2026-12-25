// Newest version when online, saved copy when not
const C='hhh-app-1',HOME='/preview/half-hour-heist/';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll([HOME,'manifest.webmanifest','icon-180.png','icon-192.png'])))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('hhh-app-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const q=e.request,u=new URL(q.url);if(q.method!=='GET')return;
  if(q.mode==='navigate'){
    e.respondWith((async()=>{const c=await caches.open(C),saved=await c.match(HOME);
      const net=fetch(HOME,{cache:'no-cache'}).then(async r=>{if(r.ok)await c.put(HOME,r.clone());return r.ok||!saved?r:saved});
      e.waitUntil(net.catch(()=>{}));
      if(!saved)return net;
      return Promise.race([net.catch(()=>saved),new Promise(r=>setTimeout(()=>r(saved),4000))]).then(r=>r.clone())})());
  }else if(u.origin===location.origin||/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
    e.respondWith(caches.open(C).then(async c=>{const hit=await c.match(q);if(hit)return hit;const r=await fetch(q);if(r.ok||r.type==='opaque')c.put(q,r.clone());return r}));
  }
});
