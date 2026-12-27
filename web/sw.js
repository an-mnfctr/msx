// Cache only public application files in this web directory.
const cacheName='frame-web-shell-5'
const root=new URL('./',self.location.href).href
const urls=['','index.html','app.js?v=1.8.12','style.css?v=1.8.12','transfer-worker.js?v=1.8.12','export-worker.js?v=1.8.12','hls.min.js','web.css?v=1.8.12','web.js?v=1.8.12','fonts/files/onest-latin-wght-normal.woff2','fonts/files/onest-cyrillic-wght-normal.woff2'].map(x=>root+x)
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

// Serve only completed, device-local HLS copies. No network fallback.
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||!req.url.startsWith(root+'local-hls/'))return
 event.respondWith(localHls(req).catch(()=>new Response(null,{status:404})))
})
async function localHls(req){
 const [id,path]=req.url.slice((root+'local-hls/').length).split('/')
 const key=decodeURIComponent(id)
 if(!key.startsWith('hls/'))throw Error()
 const db=await new Promise((ok,no)=>{
  const q=indexedDB.open('frame.offline.v1',1)
  q.onupgradeneeded=()=>q.transaction.abort()
  q.onsuccess=()=>ok(q.result)
  q.onerror=no
 })
 const query=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=no})
 let blob
 try{
  const read=(table,k)=>query(db.transaction(table).objectStore(table).get(k))
  const r=await read('videos',key)
  if(!r?.hls||!r.done)throw Error()
  const i=path==='index.m3u8'?r.count-1:path==='video.m3u8'?r.count-3:path==='sound.m3u8'?r.count-2:Number(path)
  if(!Number.isInteger(i)||i<0||i>=r.count)throw Error()
  blob=await read('parts',[key,i])
 }finally{db.close()}
 const headers={'Content-Type':blob.type,'Cache-Control':'no-store','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'}
 const range=req.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/)
 if(range){
  const from=+range[1],to=Math.min(blob.size-1,range[2]?+range[2]:blob.size-1)
  if(from>to)return new Response(null,{status:416})
  headers['Content-Range']='bytes '+from+'-'+to+'/'+blob.size
  return new Response(blob.slice(from,to+1),{status:206,headers})
 }
 return new Response(blob,{headers})
}
