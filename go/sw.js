'use strict';
const pinned={"index.html":"3c7d240082a57773c54f97718c30a8fc9435a3a1e18a323764d896b058fd2a29","base.css":"5dbd5a2e0752ee1b62e1b162646da3a021d43dfbb0268336d0005300e3c8a5fa","app.js":"6bb2c1451dc15d7c477dec4118dbea73925af04ecf8ffe8726b57adb9d356c1c","vault.js":"761b5bdbefbb606fbef5b49eb0c02eb1b7e697197a9f5170bd6c8839b978da3a","link.js":"59d09086ff12f13c055ed30163b57c9dfab6db4cfe31ec6a20d151ac4220e45f","transfer.js":"9741412ee8070abe97b026861d4d8e13797777a5d23679a4d12ce3efd6979b72","arrival.js":"320fd830b6f817e9930ee83b3f349661af8e9474bd67df6d0926b4a6c5786340","access.js":"5c66946b2ec913c402f7c7656bb3aab779461e55b13f89ca82d0c9d47eb3e14b","reader.js":"8262eaaede3981750c8aa2ea153195006fe3f9013a5a990ddec34ba7d05ee6af","reader.html":"fe8b5c35491e78e1d710fd2698eb46af5725d9b7585cf1f10869513f87c48c62","duo.js":"f98cb7316bd5f145458333c11fa12890c33a71e432665b1d4a7b2d9581af077e","security.js":"1df91d9d462935f93791f1642549356c7f1b21d7889de103eb001bd1cdd06c86","duo.svg":"9c25949da710384f4749ca76aa7a5d182100f9d7205e4e128fe46b1f544bc62d","duo-180.png":"61c6956b5c16aeaccdc97b0560b717ce1318be4746be62990ba13a7205e2339c","duo-192.png":"a9069869703af522cb7518d9b966b772fd1b6fe2cb7237c00065953d87947c1c","duo-512.png":"b39113cd6d2e580dc52b647090c8fc5d9c4c57dd27a2235b88ff6c555baf6109","duo-mask-192.png":"782cbb2ecd3e41b9fb203ff8f94ba343f24cad692ac76e3c1a2d57249b2cc931","duo-mask-512.png":"9c809d70db89e381cd9e6c8936ad88e75067d7f30de9a1703cee155349d07b1b","duo-1024.png":"9d56ad123fde66af7e8e49cc1c9258b2fa7a7acf09f777d82d56e5c65458c785","manifest.json":"a81ba56aa88abaa588ed2cf330ee96541d847404bfbcd53c54a6784245cc6f18","app.webmanifest":"a81ba56aa88abaa588ed2cf330ee96541d847404bfbcd53c54a6784245cc6f18","pdf.mjs":"522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42","worker.mjs":"b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31","scan.js":"bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859"};
const prefix='atlas-web-shell:'+self.registration.scope+':';
const tag=prefix+'b57e7948ac2524515b78';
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
