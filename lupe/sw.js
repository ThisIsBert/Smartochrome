const cacheName='geheimlupe-v1'
self.oninstall=e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(['./','index.html','app.js','filter.js','app.webmanifest','icon.svg','192.png','512.png'])).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('geheimlupe-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{
  if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))
    e.respondWith(caches.open(cacheName).then(async c=>await c.match(e.request)||fetch(e.request)))
}
