// Nahrung offline: Die App startet sofort aus dem Zwischenspeicher und holt im Hintergrund die neueste Version.
// Hier liegen nur die Dateien der App. Deine Daten speichert die App selbst (daten.js).
const LAGER='nahrung-dateien',START=new URL('./',self.location).href;
const links=(t,re)=>[...t.matchAll(re)].map(m=>m[1]).filter(u=>!/^(https?:|data:|#)/.test(u)&&!/\.ics$/.test(u));
// Lädt index.html und alles, worauf es verweist. Erst wenn alles da ist, wird die neue Version übernommen.
async function hole(){const lager=await caches.open(LAGER),r=await fetch(START+'?frisch='+Date.now(),{cache:'no-store'});if(!r.ok||!/html/.test(r.headers.get('content-type')||''))throw new Error('keine Startseite');
 const html=await r.text();if(!html.includes('ansichten.js'))throw new Error('unvollständige Startseite'); // z. B. Anmeldeseite eines WLANs
 const alt=await lager.match(START),vorher=alt?await alt.text():'';if(vorher===html)return false;
 const da=async u=>{const url=new URL(u,START).href,c=await lager.match(url);if(c)return c;const a=await fetch(url,{cache:'reload'});if(!a.ok)throw new Error(url);await lager.put(url,a.clone());return a};
 const dateien=links(html,/(?:src|href)="([^"]+)"/g);for(const u of dateien){const a=await da(u);if(/\.css/.test(u))for(const f of links(await a.text(),/url\(["']?([^"')]+)["']?\)/g))await da(f)}
 await lager.put(START,new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}));
 // Alte Dateien aufräumen, die weder die neue noch die gerade offene Version braucht
 const behalten=new Set([START,...[...dateien,...links(vorher,/(?:src|href)="([^"]+)"/g)].map(u=>new URL(u,START).href)]);for(const q of await lager.keys())if(!behalten.has(q.url)&&!/schrift\//.test(q.url))await lager.delete(q);
 return!!vorher}
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(hole())});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const n of await caches.keys())if(n!==LAGER&&n.startsWith('nahrung'))await caches.delete(n);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(START))return;
 if(e.request.mode==='navigate'){const pfad=u.origin+u.pathname;if(pfad!==START&&pfad!==START+'index.html')return;
  const neu=hole().catch(()=>false);e.waitUntil(neu.then(async n=>{if(n)for(const c of await self.clients.matchAll({type:'window'}))c.postMessage('neue-version')}));
  e.respondWith(caches.match(START).then(c=>c||fetch(e.request)));return}
 if(u.searchParams.has('frisch')||/\.ics$/.test(u.pathname))return;
 e.respondWith((async()=>{const c=await caches.match(e.request);if(c)return c;try{return await fetch(e.request)}catch(f){const x=await caches.match(e.request,{ignoreSearch:true});if(x)return x;throw f}})())});
