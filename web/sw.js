// Cache only public application files in this web directory.
const cacheName='frame-web-shell-5'
const root=new URL('./',self.location.href).href
const urls=['','index.html','app.js?v=1.1.0','style.css?v=1.1.0','transfer-worker.js?v=1.1.0','hls.min.js'].map(x=>root+x)
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 const r=e.request
 if(r.method!=='GET'||!urls.includes(r.url))return
 e.respondWith((async()=>{
  const cache=await caches.open(cacheName)
  try{
   const res=await fetch(r)
   if(res.ok&&!res.redirected){try{await cache.put(r,res.clone())}catch{};return res}
   return (await cache.match(r))||res
  }catch{return (await cache.match(r))||Response.error()}
 })())
})
