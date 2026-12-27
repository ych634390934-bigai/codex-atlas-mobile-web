'use strict';
const pinned={"index.html":"6bad89dad00986aa624b3e90bfd3e70a532e3bf338d2273e29d8a60152e36924","base.css":"18148b19853effc308a1f5ad8713c57f802f6197dbe530bbe7a4421359ff296a","app.js":"f05c417513e67fd0b06b3f112a65907caea6df9de4f75cfa11157d27351b6e98","vault.js":"9db1d2adfa852c0ad57e2dc28e534639cdafde52749daa27cfad035b556e0b1d","link.js":"59d09086ff12f13c055ed30163b57c9dfab6db4cfe31ec6a20d151ac4220e45f","transfer.js":"338d9739eb49710132b9a5452a33e4b7c5ad6681bfa407acfb80a0de29cb3bfc","arrival.js":"3a14edc6d6536e9b600b252cf87321ab0917e61c1b4275e10561b2bed0b0a14b","access.js":"5c66946b2ec913c402f7c7656bb3aab779461e55b13f89ca82d0c9d47eb3e14b","reader.js":"93b808a8d7189744f75c050e07aa375d4973e3c8457b03f9f43ac7229f8008e3","reader.html":"3b9a0ee7b4becfc5cb87d65e0bdc873b4fc82af8635b01629d36e4787f7d3a2e","security.js":"f17e3af6e5079dccecfd90d0b55263bde2abcc15e85ef9b1a8c081ac5c4bc358","seal-180.png":"a98d79f63ba8db89459c6a672020b0303744adb7078a41c2c4d6b22970cc6664","seal-192.png":"950e9f9bf49140463955fd952cd641543d78b8aa226296e4132fde3240820696","seal-512.png":"7658c756c90a8b93c2c877d2a123f8a94fc589e468c9f81890160ebeb88caa68","seal-mask.png":"f2e4cab5b1f963ce49de58b4f6e390b270c0259ff6cf777fca4e27df0fe546fa","app.webmanifest":"87cbd368b2990c7749f7c0783a0aa15ae2dfe87f6d6af8759b8261d479380a3e","pdf.mjs":"522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42","worker.mjs":"b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31","scan.js":"bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859"};
const prefix='atlas-web-shell:'+self.registration.scope+':';
const tag=prefix+'c557c8ada5b21feb8791';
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
 if(!Object.hasOwn(pinned,key))return;
 event.respondWith((async()=>{
  const found=await (await caches.open(tag)).match(urlOf(key));
  if(!found)throw Error('Offline cache entry unavailable: '+key);
  return found
 })())
});
