'use strict';
const pinned={"go/pdf.mjs":"522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42","go/worker.mjs":"b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31","index.html":"b5400320f504a03e5682d4efe38ec3ac81191eab476313965b79b4276db5c8bc","base.css":"e316c1ffe2a992ee09d7c5b6d2f00cebdcc616b05eb7313e4cd824cac1a12d97","app.webmanifest":"a81ba56aa88abaa588ed2cf330ee96541d847404bfbcd53c54a6784245cc6f18","security.js":"c48c2b3208c36e1521d901891eaa496ef9702097780780600a2172c944e6286d","app.js":"66cbc91393922fa0809c235fb8e64faebfc7ef37e31cdf7a9dc9d0aa8acb5293","vault.js":"33b62d76c8fa620ff409c069c38a2527a994d0bd8f95c0615117e04b7d1b8be4","reader.html":"06d52624ffdf75a7959259acab8e4c5cf56d942beccff6b1d505d2ae778a2971","duo.js":"487c428d2384e7d017297576510a428e96804e9bc12e484f90e2f9d3fd6947ba","reader.js":"f04c49ee39471bd251b91f4380b857b2487eaa26a3e8f7e3e8aebb2f7b550ade","duo.svg":"9c25949da710384f4749ca76aa7a5d182100f9d7205e4e128fe46b1f544bc62d","duo-180.png":"61c6956b5c16aeaccdc97b0560b717ce1318be4746be62990ba13a7205e2339c","duo-192.png":"a9069869703af522cb7518d9b966b772fd1b6fe2cb7237c00065953d87947c1c","duo-512.png":"b39113cd6d2e580dc52b647090c8fc5d9c4c57dd27a2235b88ff6c555baf6109","duo-mask-192.png":"782cbb2ecd3e41b9fb203ff8f94ba343f24cad692ac76e3c1a2d57249b2cc931","duo-mask-512.png":"9c809d70db89e381cd9e6c8936ad88e75067d7f30de9a1703cee155349d07b1b","duo-1024.png":"9d56ad123fde66af7e8e49cc1c9258b2fa7a7acf09f777d82d56e5c65458c785","manifest.json":"a81ba56aa88abaa588ed2cf330ee96541d847404bfbcd53c54a6784245cc6f18","pdf.mjs":"dd1999ee5cf84c6bbf3777d430a1a6de7b414c76d1d83370f15ca412ea92c256","worker.mjs":"f25f30abda625a6a99478bf05ea6f0a0ad13a906e1a3e576a330d4830859defe"};
const prefix='atlas-web-shell:'+self.registration.scope+':';
const tag=prefix+'5f55f5c6e6ad9a916c65';
const urlOf=name=>new URL(name,self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(tag);
 for(const [name,expected] of Object.entries(pinned)){
  const href=urlOf(name),res=await fetch(href,{cache:'no-store',credentials:'omit',redirect:'error'});
  if(!res.ok)throw Error('Offline asset unavailable: '+name);
  const hash=await crypto.subtle.digest('SHA-256',await res.clone().arrayBuffer());
  const actual=[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(actual!==expected)throw Error('Integrity mismatch: '+name);
  await cache.put(href,res)
 }
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==tag)await caches.delete(name);
 await clients.claim()
})()));
self.addEventListener('fetch',event=>{
 const r=event.request;
 if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return;
 const path=new URL(r.url),base=new URL(self.registration.scope);
 if(path.origin!==base.origin)return;
 const key=path.pathname.slice(base.pathname.length)||'index.html';
 if(key==='offline-book-v1/'&&r.mode==='navigate'&&r.destination==='iframe'){
  event.respondWith((async()=>{
   const cache=await caches.open(tag);
   const [layout,shared,book]=await Promise.all(['reader.html','duo.js','reader.js'].map(async name=>{
    const item=await cache.match(urlOf(name));
    if(!item)throw Error('Missing isolated reader asset '+name);
    return item.text()
   }));
   const body=layout.replace('<script src="./duo.js"></script>',()=>'<script>'+shared+'</script>')
    .replace('<script src="./reader.js"></script>',()=>'<script>'+book+'</script>');
   return new Response(body,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store',
    'Content-Security-Policy':"sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals; frame-ancestors 'self'",
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
  })());return
 }
 if(!Object.hasOwn(pinned,key))return;
 event.respondWith((async()=>{
  const found=await (await caches.open(tag)).match(urlOf(key));
  if(!found)throw Error('Offline cache entry unavailable: '+key);
  return found
 })())
});
