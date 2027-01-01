// App shell and version.json: network first. Versioned card data and card images: cache first.
// names start with cl-: other sites on the same github.io address share this storage
const SHELL='cl-shell-2',DATA='cl-data-2',IMG='cl-img-2',OLD=['shell-1','data-1','img-1'],MAXIMG=1500;
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(SHELL).then(c=>c.addAll(['./','style.css','app.js','manifest.webmanifest','fonts/figtree-latin-wght-normal.woff2','fonts/grenze-latin-600-normal.woff2','fonts/grenze-latin-700-normal.woff2'])))});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(OLD.includes(k)||k.startsWith('cl-')&&![SHELL,DATA,IMG].includes(k))await caches.delete(k);await clients.claim()})()));
// once the new card list is stored, older data versions can go
self.addEventListener('message',e=>{if(e.data?.v)e.waitUntil(caches.open(DATA).then(async c=>{for(const r of await c.keys())if(!r.url.includes('/data/'+e.data.v+'/'))await c.delete(r)}))});
const first=async(req,name,max)=>{const c=await caches.open(name),hit=await c.match(req);if(hit)return hit;const r=await fetch(req);if(r.ok){await c.put(req,r.clone()).catch(()=>{});if(max&&Math.random()<.03){const k=await c.keys();for(const x of k.slice(0,Math.max(0,k.length-max)))await c.delete(x)}}return r};
const fresh=async req=>{const c=await caches.open(SHELL);try{const r=await fetch(req,{cache:'no-cache',signal:AbortSignal.timeout(5000)});if(r.ok)await c.put(req,r.clone());return r}catch(x){const hit=await c.match(req,{ignoreSearch:true});if(hit)return hit;throw x}};
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
if(u.host==='cards.scryfall.io'){if(r.mode==='cors')e.respondWith(first(r,IMG,MAXIMG));return}
if(u.origin!==location.origin)return;
if(/\/data\/[\d-]+\//.test(u.pathname))e.respondWith(first(r,DATA));
else e.respondWith(fresh(r.mode==='navigate'?new Request('./'):r))});
