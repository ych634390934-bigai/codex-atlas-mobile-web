'use strict';
const pinned={"index.html":"88f28a3932b032ec851972fd60b4bfd29836677dfda45b2092ae003bb8d9b742","base.css":"7b215010c6f61e9f496689ee912db455d8e1bf00ec121f3da8c865154b3015d2","app.webmanifest":"a81ba56aa88abaa588ed2cf330ee96541d847404bfbcd53c54a6784245cc6f18","security.js":"1df91d9d462935f93791f1642549356c7f1b21d7889de103eb001bd1cdd06c86","app.js":"daf7a8bb7ff32948b1e5334df45133e3bf31b82dac3e274856d28c44f6585c6f","vault.js":"8742b39a72faa6b7880ef023c8fad6c4a40708f6cc716ad4fec92d5e792aa112","reader.html":"fe8b5c35491e78e1d710fd2698eb46af5725d9b7585cf1f10869513f87c48c62","duo.js":"f98cb7316bd5f145458333c11fa12890c33a71e432665b1d4a7b2d9581af077e","reader.js":"bd4af7b2787f1d27963933377373a3511de3cec4806cda98a4ce80fc840e212c","duo.svg":"9c25949da710384f4749ca76aa7a5d182100f9d7205e4e128fe46b1f544bc62d","duo-180.png":"61c6956b5c16aeaccdc97b0560b717ce1318be4746be62990ba13a7205e2339c","duo-192.png":"a9069869703af522cb7518d9b966b772fd1b6fe2cb7237c00065953d87947c1c","duo-512.png":"b39113cd6d2e580dc52b647090c8fc5d9c4c57dd27a2235b88ff6c555baf6109","duo-mask-192.png":"782cbb2ecd3e41b9fb203ff8f94ba343f24cad692ac76e3c1a2d57249b2cc931","duo-mask-512.png":"9c809d70db89e381cd9e6c8936ad88e75067d7f30de9a1703cee155349d07b1b","duo-1024.png":"9d56ad123fde66af7e8e49cc1c9258b2fa7a7acf09f777d82d56e5c65458c785","manifest.json":"a81ba56aa88abaa588ed2cf330ee96541d847404bfbcd53c54a6784245cc6f18","pdf.mjs":"522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42","worker.mjs":"b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31"};
const prefix='atlas-web-shell:'+self.registration.scope+':';
const tag=prefix+'60ba6750c9967408fff2';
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
