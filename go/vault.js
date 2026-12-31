(() => {
'use strict';
const S=AtlasSecure;
let db;
const handle=(tx,req)=>new Promise((resolve,reject)=>{
  tx.oncomplete=()=>resolve(req.result);
  tx.onabort=()=>reject(tx.error||req.error||new Error('本机存储操作中断'));
});
async function start(){
 if(!window.isSecureContext||!crypto.subtle)throw new Error('请从已安装的 App 或 HTTPS 安装页打开');
 db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('atlas-direct-handbook-2',1);
    req.onupgradeneeded=()=>{for(const name of ['state','files'])req.result.createObjectStore(name)};
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error('请先关闭其他同行页面'));
 });
 db.onversionchange=()=>db.close();
}
function read(key,store='state'){
 const tx=db.transaction(store,'readonly');return handle(tx,tx.objectStore(store).get(key));
}
async function install(book,salt,access){
 const tx=db.transaction('state','readwrite'),st=tx.objectStore('state');
 st.add(access,'access');st.add(salt,'device');
 await handle(tx,st.add(book,'book'))
}
// An additive revision. The original is never overwritten, and the access
// key, document salt, saved files, photos, preferences and feed are untouched.
const revisionSlot='local-handbook-revision-2';
async function activeBook(){
 const latest=await read(revisionSlot);
 if(latest!==undefined)return latest;
 const revision=await read('local-handbook-revision-1');
 return revision===undefined?read('book'):revision
}
async function acceptBook(packet){
 const tx=db.transaction('state','readwrite');
 await handle(tx,tx.objectStore('state').add(packet,revisionSlot))
}
async function setUpdate(next){
 const tx=db.transaction('state','readwrite'),st=tx.objectStore('state');
 return new Promise((resolve,reject)=>{
  const req=st.get('update');let accepted=false;
  req.onsuccess=()=>{if(!req.result||req.result.revision<next.revision){st.put(next,'update');accepted=true}};
  tx.oncomplete=()=>resolve(accepted);tx.onabort=()=>reject(tx.error||new Error('无法保存本次更新'));
 })
}
function files(){
 const tx=db.transaction('files','readonly');return handle(tx,tx.objectStore('files').getAllKeys());
}
async function list(key){
 return Promise.all((await files()).map(async id=>{
  const row=await read(id,'files');
  const info=JSON.parse(S.str(await S.open(key,row.label,S.text('label:'+id))));
  return {id,...info};
 }));
}
function drop(id){
 const tx=db.transaction('files','readwrite');return handle(tx,tx.objectStore('files').delete(id));
}
async function protect(f,name,key){
 S.check(name.trim().length>0&&name.length<=30,'请填写简短名称');
 S.check(f.size>0&&f.size<=16*1024*1024,'文件过大或为空，请选择 16 MB 以内的文件');
 const raw=new Uint8Array(await f.arrayBuffer()),magic=S.hex(raw.subarray(0,12));
 let type;
 if(magic.startsWith('ffd8ff'))type='image/jpeg';
 else if(magic.startsWith('89504e470d0a1a0a'))type='image/png';
 else if(magic.startsWith('52494646')&&magic.endsWith('57454250'))type='image/webp';
 else if(magic.startsWith('255044462d'))type='application/pdf';
 else throw Error('仅支持 JPEG、PNG、WebP 和 PDF。iPhone 照片可先导出为 JPEG。');
 try{
  if(type==='application/pdf'){
   const doc=await openPDF(raw.slice());await doc.loadingTask.destroy();
  }else{
   const bitmap=await createImageBitmap(new Blob([raw],{type}));
   const pixels=bitmap.width*bitmap.height;bitmap.close();
   S.check(pixels<=65000000,'照片分辨率过高，请导出小于 6500 万像素的副本');
  }
  const id=S.hex(S.random(16));
  const meta=S.text(JSON.stringify({name:name.trim(),type,added:Date.now()}));
  const label=await S.seal(key,meta,S.text('label:'+id));
  const packet=await S.seal(key,raw,S.text('file:'+id));
  const tx=db.transaction('files','readwrite');await handle(tx,tx.objectStore('files').add({label,packet},id));
 }finally{raw.fill(0)}
}
async function openPDF(data){
 if(window.atlasPDFKit)return window.atlasPDFKit(data);
 const pdf=await import('./pdf.mjs');
 pdf.GlobalWorkerOptions.workerSrc=new URL('./worker.mjs',location.href).href;
 const job=pdf.getDocument({data,isEvalSupported:false,disableAutoFetch:true,disableStream:true,
   useWasm:false,useWorkerFetch:false,useSystemFonts:true,stopAtErrors:true,maxImageSize:65000000});
 job.onPassword=resume=>resume(new Error('需要 PDF 密码'));
 try{
   const doc=await job.promise;
   S.check(doc.numPages>0&&doc.numPages<=150,'仅支持 1 至 150 页的 PDF');
   return doc;
 }catch(e){await job.destroy();throw new Error('无法读取 PDF，请选未加口令的文件。'+e.message.slice(0,72))}
}
async function getFile(id,key){
 const row=await read(id,'files');
 S.check(row,'该副本已移除');
 return S.open(key,row.packet,S.text('file:'+id));
}
function viewer(frame){
 let target=null;
 const lens=duoLens(frame,()=>target);
 const resize=new ResizeObserver(()=>lens.reset());resize.observe(frame);
 return el=>{
  lens.reset();target=el;
  if(el){el.draggable=false;el.style.width=el.style.height='100%'}
  frame.replaceChildren(...(el?[el]:[]))
 }
}
async function settings(key){
 const tx=db.transaction('state','readonly');
 const names=await handle(tx,tx.objectStore('state').getAllKeys());
 const dict=Object.create(null);
 for(const id of names.filter(x=>String(x).startsWith('pref:'))){
  const value=await read(id);
  dict[id.slice(5)]=S.str(await S.open(key,value,S.text(id)));
 }
 return dict;
}
const queue=new Map();
async function writeSetting(key,name,value){
 const id='pref:'+name,token={};queue.set(id,token);
 const packet=await S.seal(key,S.text(value),S.text(id));
 if(queue.get(id)!==token)return;
 const tx=db.transaction('state','readwrite');
 await handle(tx,tx.objectStore('state').put(packet,id));
 if(queue.get(id)===token)queue.delete(id);
}
async function picture(key,name,file){
 const id='photo:'+name;
 if(!file){
  const stored=await read(id);if(!stored)return undefined;
  const raw=await S.open(key,stored,S.text(id));
  return new Blob([raw],{type:'image/'+(S.hex(raw.slice(0,3))==='ffd8ff'?'jpeg':S.hex(raw.slice(0,4))==='89504e47'?'png':S.hex(raw.slice(4,8))==='66747970'?'avif':'webp')})
 }
 const packet=await S.seal(key,await file.arrayBuffer(),S.text(id));
 const tx=db.transaction('state','readwrite');
 await handle(tx,tx.objectStore('state').put(packet,id));
 return name;
}
globalThis.AtlasVault=Object.freeze({settings,writeSetting,picture,start,read,install,activeBook,acceptBook,setUpdate,list,drop,protect,getFile,openPDF,viewer});
})();
