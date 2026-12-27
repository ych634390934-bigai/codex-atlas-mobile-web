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
 let target=null,scale=1,start=0,px=0,py=0,ox=0,oy=0,firstTap=0;
 const points=new Map();
 function draw(factor,x=frame.clientWidth/2,y=frame.clientHeight/2){
  if(!target)return;
  const [w,h]=target.tagName==='IMG'?[target.naturalWidth,target.naturalHeight]:[target.width,target.height];
  if(!w||!h||!frame.clientWidth)return;
  const ratio=Math.min(frame.clientWidth/w,frame.clientHeight/h),left=frame.scrollLeft,top=frame.scrollTop;
  const u=(left+x-Math.max(0,(frame.clientWidth-w*ratio*scale)/2))/scale;
  const v=(top+y-Math.max(0,(frame.clientHeight-h*ratio*scale)/2))/scale;
  scale=Math.min(6,Math.max(1,factor));
  target.style.width=Math.floor(w*ratio*scale)+'px';target.style.height=Math.floor(h*ratio*scale)+'px';
  frame.scrollLeft=u*scale-x;frame.scrollTop=v*scale-y;
 }
 const distance=()=>{const [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y)};
 const local=e=>{const r=frame.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
 const focus=p=>{px=p.x;py=p.y;ox=frame.scrollLeft;oy=frame.scrollTop};
 frame.onpointerdown=e=>{
  frame.setPointerCapture(e.pointerId);const p=local(e);points.set(e.pointerId,p);
  if(points.size===1)focus(p);
  if(points.size===2){firstTap=0;start=distance()/scale}
 };
 frame.onpointermove=e=>{
  if(!points.has(e.pointerId))return;
  const p=local(e);points.set(e.pointerId,p);
  if(points.size===2&&start>0){
   const [a,b]=points.values();draw(distance()/start,(a.x+b.x)/2,(a.y+b.y)/2)
  }else if(points.size===1){frame.scrollLeft=ox+px-p.x;frame.scrollTop=oy+py-p.y}
 };
 frame.onpointerup=e=>{
  const p=local(e);
  if(points.size===1&&start===0&&Math.hypot(px-p.x,py-p.y)<8){
   const t=performance.now();if(firstTap>0&&t-firstTap<310){draw(scale>1?1:2.6,p.x,p.y);firstTap=0}else firstTap=t
  }
  points.delete(e.pointerId);if(!points.size)start=0;else if(points.size===1)focus([...points.values()][0])
 };
 frame.onpointercancel=()=>{points.clear();start=0;firstTap=0};
 new ResizeObserver(()=>draw(scale)).observe(frame);
 return el=>{target=el;scale=1;start=0;firstTap=0;points.clear();frame.replaceChildren(...(el?[el]:[]));draw(1)}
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
globalThis.AtlasVault=Object.freeze({settings,writeSetting,picture,start,read,install,setUpdate,list,drop,protect,getFile,openPDF,viewer});
})();
