'use strict';
const pinned={"index.html":"f87c0b466208d534ff85dfac81822c534e0511957c3a19d0f101334695de72d7","base.css":"164602582f56454a6c40e15ff563c7a7bbcf633afe54a514b1f963c103161f19","app.js":"083ba459e17cbac03322cf90fea2cd16a3961a27ea9c963c063d34df231f316c","vault.js":"520a73b7aef6c985d8f6180ec82c980117664aff523fa4384c4f8cbd618b49b3","link.js":"59d09086ff12f13c055ed30163b57c9dfab6db4cfe31ec6a20d151ac4220e45f","transfer.js":"9741412ee8070abe97b026861d4d8e13797777a5d23679a4d12ce3efd6979b72","arrival.js":"320fd830b6f817e9930ee83b3f349661af8e9474bd67df6d0926b4a6c5786340","access.js":"5c66946b2ec913c402f7c7656bb3aab779461e55b13f89ca82d0c9d47eb3e14b","reader.js":"a42a14c76a5f20a4f085905acdceff1da88bf9c502dffa15a7df1e97200c5eed","duo.js":"0b04832c92330e946048933418d79ac9fba35d75e27c86d284a7efea5dd41954","reader.html":"06d52624ffdf75a7959259acab8e4c5cf56d942beccff6b1d505d2ae778a2971","security.js":"fbdf5e176256e44d7a706aef616b8bf473054424c85559cac16b77441a5d0572","duo.svg":"9c25949da710384f4749ca76aa7a5d182100f9d7205e4e128fe46b1f544bc62d","duo-180.png":"61c6956b5c16aeaccdc97b0560b717ce1318be4746be62990ba13a7205e2339c","duo-192.png":"a9069869703af522cb7518d9b966b772fd1b6fe2cb7237c00065953d87947c1c","duo-512.png":"b39113cd6d2e580dc52b647090c8fc5d9c4c57dd27a2235b88ff6c555baf6109","duo-mask-192.png":"782cbb2ecd3e41b9fb203ff8f94ba343f24cad692ac76e3c1a2d57249b2cc931","duo-mask-512.png":"9c809d70db89e381cd9e6c8936ad88e75067d7f30de9a1703cee155349d07b1b","duo-1024.png":"9d56ad123fde66af7e8e49cc1c9258b2fa7a7acf09f777d82d56e5c65458c785","manifest.json":"a81ba56aa88abaa588ed2cf330ee96541d847404bfbcd53c54a6784245cc6f18","app.webmanifest":"a81ba56aa88abaa588ed2cf330ee96541d847404bfbcd53c54a6784245cc6f18","pdf.mjs":"522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42","worker.mjs":"b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31","scan.js":"bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859"};
const prefix='atlas-web-shell:'+self.registration.scope+':';
const tag=prefix+'e3fa1c8d63faa5ee66c4';
const urlOf=name=>new URL(name,self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(tag);
 const queue=Object.entries(pinned);
 await Promise.all(Array.from({length:4},async()=>{
  while(queue.length){
   const [name,expected]=queue.shift();
  const href=urlOf(name),res=await fetch(href,{cache:'no-store',credentials:'omit',redirect:'error'});
  if(!res.ok)throw Error('Offline asset unavailable: '+name);
  const hash=await crypto.subtle.digest('SHA-256',await res.clone().arrayBuffer());
  const actual=[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(actual!==expected)throw Error('Integrity mismatch: '+name);
  await cache.put(href,res)
  }
 }));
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
 if(key==='local-handoff/'){
  event.respondWith(Promise.resolve(new Response('<!doctype html><title>local-install-v2</title>',{headers:{
   'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store',
   'Content-Security-Policy':"default-src 'none';base-uri 'none';frame-ancestors 'self'"
  }})));return
 }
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
