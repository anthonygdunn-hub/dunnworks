/* The Pub Club: keeps the app shell on the phone. Pub data and reviews are never cached here. Bump V on release, and ?v= in index.html to match. */
const V='pb-v9';
const SHELL=['./','styles.css','app.js','tally.js','more.js','fonts/lilita-one.woff2','fonts/onest.woff2','icons.js','manifest.webmanifest','vendor/leaflet.js','vendor/leaflet.css','icons/icon-192.png','/assets/js/vendor/supabase.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('pb-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(!u.pathname.startsWith('/pubs/')&&u.pathname!=='/assets/js/vendor/supabase.js')return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));}return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(h=>h||(e.request.mode==='navigate'?caches.match('./'):Response.error()))));
});
