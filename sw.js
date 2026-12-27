'use strict';
const pinned={"index.html":"ed2b4a05bc810b313b71b871d43a8a35cabebe1439879b8467fa1daab62a7f50","base.css":"bcff7bdfee149afde3fb5cba4b037691b10e6deb188e0abf76d3da013ecf0835","app.webmanifest":"05f5fe16358ac883a69b36b223d525565758445a47b6fdcb74ea24f196d7ac24","via.svg":"4f11c7ef339a0c4031e85e5a1c60de7f95b66717be06f7ba9f730abf42cd7ae3","security.js":"f17e3af6e5079dccecfd90d0b55263bde2abcc15e85ef9b1a8c081ac5c4bc358","app.js":"b5da24bdc90bc90abda07cd0a1daeefccc14f14858a96ce0da10e2aca3439265","vault.js":"7858e13798a8d4a479f7bbcbccfed436b4a039ea474d61403a9d8861543e88d5","reader.html":"3b9a0ee7b4becfc5cb87d65e0bdc873b4fc82af8635b01629d36e4787f7d3a2e","reader.js":"713d5cc56eb9cb241e002febe9f0ff59853841c94df737b9f11075237c1091a9","seal-180.png":"a98d79f63ba8db89459c6a672020b0303744adb7078a41c2c4d6b22970cc6664","seal-192.png":"950e9f9bf49140463955fd952cd641543d78b8aa226296e4132fde3240820696","seal-512.png":"7658c756c90a8b93c2c877d2a123f8a94fc589e468c9f81890160ebeb88caa68","seal-mask.png":"f2e4cab5b1f963ce49de58b4f6e390b270c0259ff6cf777fca4e27df0fe546fa","pdf.mjs":"522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42","worker.mjs":"b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31"};
const prefix='atlas-web-shell:'+self.registration.scope+':';
const tag=prefix+'274889fbb0bf08747e87';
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
 if(!Object.hasOwn(pinned,key))return;
 event.respondWith((async()=>{
  const found=await (await caches.open(tag)).match(urlOf(key));
  if(!found)throw Error('Offline cache entry unavailable: '+key);
  return found
 })())
});
