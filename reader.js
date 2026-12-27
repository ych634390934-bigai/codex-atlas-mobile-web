// Offline host. Only a scoped MessagePort crosses into the opaque book frame.
function inBookSandbox(){
/* Runs in an opaque, script-only sandbox. This frame never receives the unlock code, vault keys or personal files. */
(() => {
'use strict';
let port,appMode=false,cacheId=0,dragAt=0;
const cacheRequests=new Map();
const send=(op,value)=>port.postMessage({op,value});
function memory(values,save){
 const data=new Map(Object.entries(values));
 return Object.freeze({
  getItem:k=>data.has(k)?data.get(k):null,
  setItem:(k,v)=>{data.set(k,String(v));if(save)send('preference',{k,v:String(v)})}
 })
}
function photos(){
 return {open(name){
  if(name!=='codex-atlas-viewed-pictures-v1')throw Error('未授权的存储请求');
  const open={result:{transaction(store){
   if(store!=='photos')throw Error('照片库名称不符');
   const tx={};
   const op=(key,file)=>{
    const req={},id=++cacheId;
    cacheRequests.set(id,({value,error})=>{
     if(error){tx.error=Error(error);tx.onabort()}else{req.result=value;tx.oncomplete()}
    });
    send('photo',{id,key,file});return req
   };
   tx.objectStore=()=>({add:(file,key)=>op(key,file),get:key=>op(key)});
   return tx
  }}};
  queueMicrotask(()=>open.onsuccess());return open
 }}
}
function back(){
 const close=document.querySelector('.pass-view[open] .pass-back,.v-zoom[open] .cx-close,.cx-screen[open] .cx-close,#voucher-inline-t559 .vi-close,[data-detail-panel] .detail-back');
 if(close)close.click();else send('hub')
}
function jump(e){
 document.querySelector('[data-detail-panel] .detail-back')?.click();
 document.querySelector('[data-dock203=schedule]').click();
 document.querySelector('.datebtn[data-index="'+e.day+'"]').click();
 setTimeout(()=>document.querySelector('#day-'+e.day+' .timeline .stop[data-stop="'+e.slot+'"]')?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}),370)
}
function bind(){
 const tools=document.querySelector('.cx-top .v-actions');
 if(!tools)throw Error('导航栏缺失');
 const style=document.createElement('style');
 style.textContent='#codex .cx-top.v-scrolled .atlas-keyring{display:none}#codex .atlas-keyring{position:relative}#codex .atlas-keyring.has-new:after{content:"";position:absolute;right:6px;top:7px;width:6px;height:6px;border-radius:50%;background:#ffa65e}#codex .atlas-livehint{color:var(--accent);background:none;margin:6px 0;font:520 14px/1.55 var(--ui);overflow-wrap:anywhere}#codex .timeline .time.atlas-retimed{color:var(--accent)}#codex .atlas-keyring svg{width:20px;height:20px}';
 document.head.append(style);
 const b=document.createElement('button');
 b.type='button';b.className='atlas-keyring';b.setAttribute('aria-label','我的证件与实时日程');b.title='我的证件与实时日程';
 b.innerHTML='<svg class="cx-i" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg>';
 b.onclick=e=>{if(e.isTrusted)send('hub')};tools.append(b);
 for(const type of ['pointerdown','keydown','scroll'])window.addEventListener(type,e=>{
  if(e.isTrusted&&Date.now()-dragAt>1000){dragAt=Date.now();send('active')}
 },{passive:true,capture:true});
 document.addEventListener('click',e=>{
  const a=e.composedPath().find(el=>el?.tagName==='A'&&typeof el.href==='string');
  if(!a)return;
  if(appMode&&a.download&&a.href.startsWith('blob:')){
   e.preventDefault();
   fetch(a.href).then(r=>r.blob()).then(file=>send('export',file)).catch(e=>send('error',e.message));return
  }
  if(!e.isTrusted||!/^(?:https:|iosamap:|baidumap:|tel:)/.test(a.href))return;
  if(appMode){e.preventDefault();send('link',a.href)}
 },true)
}
function paintChanges(events){
 const en=document.documentElement.lang.startsWith('en');
 for(const e of events){
  const row=document.querySelector('#day-'+e.day+' .timeline .stop[data-stop="'+e.slot+'"]');
  if(!row)continue;
  const changed=e.original&&e.time!==e.original;
  let old=row.querySelector('.atlas-livehint');
  const t=row.querySelector('.time');
  if(t&&(changed||t.classList.contains('atlas-retimed'))){
    const number=[...t.childNodes].find(n=>n.nodeType===3&&/\d{2}:\d\d/.test(n.data));
    if(number)number.data=number.data.replace(/\d{2}:\d\d/,e.time);
    t.classList.toggle('atlas-retimed',Boolean(changed))
  }
  if(changed||e.note){
    if(!old){
     old=document.createElement('div');old.className='atlas-livehint';old.setAttribute('translate','no');
     const content=row.querySelector('.event-content203');
     if(content)content.prepend(old);
     else row.querySelector('.event').append(old)
    }
    old.textContent=[changed?(en?'Updated from ':'原定 ')+e.original:'',e.note].filter(Boolean).join(' · ')
  }else old?.remove()
 }
}

async function boot(event){
 if(event.source!==parent||!event.ports.length||event.data!=='ATLAS_START')return;
 window.removeEventListener('message',boot);
 port=event.ports[0];
 port.onmessage=({data:{op,value}})=>{
  switch(op){
   case 'back':back();break;
   case 'jump':jump(value);break;
   case 'edits':paintChanges(value);break;
   case 'warning':document.querySelector('.atlas-keyring')?.classList.toggle('has-new',value);break;
   case 'status':if(!document.querySelector('dialog[open],#voucher-inline-t559,[data-detail-panel]'))send('toast',value);break;
   case 'photo':cacheRequests.get(value.id)?.(value);cacheRequests.delete(value.id);break;
   case 'load':load(value);break;
  }
 };
 send('connected')
}
function load(value){
 try{
  let content=new TextDecoder('utf-16le',{fatal:true}).decode(value.bytes);
  appMode=value.native;
  const prefix='<meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\';style-src \'unsafe-inline\';img-src data: blob: https:;font-src data: blob:;connect-src https: blob: data:;media-src blob: data:;worker-src blob:;frame-src blob:;object-src \'none\';base-uri \'none\';form-action \'none\'"><meta name="referrer" content="no-referrer"><script>const localStorage=window.atlasStore.preferences,sessionStorage=window.atlasStore.temporary,indexedDB=window.atlasStore.images;<\/script>';
  // Only authenticated, hash-pinned HTML reaches this point. Keep the stored book unchanged.
  const hook='for(const sheet of sheets)sheet.textContent=';
  if(!content.includes(hook)||!content.includes('script.textContent=program;'))throw Error('手册加载器版本不匹配');
  content=content.replace(hook,'const localProgram=window.atlasStore.upgrade(program,styles);'+hook)
    .replace('script.textContent=program;','script.textContent=localProgram;');
  document.open();
  window.atlasStore={preferences:memory(value.settings,true),temporary:memory({},false),images:photos(),packed:value.packed,preload:value.preload,media:duoMedia,upgrade(program,styles){
    const next=duoBook(program,styles);
    if(!next.includes("if(durable){")||!next.includes("function atlasViewer("))throw Error("手册图片模块版本不匹配");
    return next.replace("if(durable){","if(durable||window.atlasStore.packed){")
     .replace("function atlasViewer(","window.atlasStore.media(atlasWide,atlasCached);\nfunction atlasViewer(")
  }};
  document.write(content.replace('<head>','<head>'+prefix));
  document.close();
  let n=0;
  function ready(){
   if(window.__bootOk){
    try{bind();send('ready')}catch(e){send('fail',e.message)}
   }else if(++n>260||document.getElementById('boot-error'))send('fail','手册未能完成初始化');
   else setTimeout(ready,60)
  }
  ready()
 }catch(e){send('fail',e.message)}
}
window.addEventListener('message',boot);
})();
}
window.addEventListener('message',async function start(event){
 if(event.source!==parent||event.data!=='ATLAS_START'||event.ports.length!==1)return;
 window.removeEventListener('message',start);
 const channel=event.ports[0];
 const body='<meta charset="utf-8"><script>'+duoBook.toString()+'\n'+duoMedia.toString()+'\n('+inBookSandbox.toString()+')();<\/script>';
 const url=URL.createObjectURL(new Blob([body],{type:'text/html;charset=utf-8'}));
 const frame=document.createElement('iframe');
 frame.title='旅行手册';frame.setAttribute('allow','clipboard-write *');frame.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals');
 frame.style='position:fixed;inset:0;width:100%;height:100%;border:0';
 frame.addEventListener('load',()=>{
  frame.contentWindow.postMessage('ATLAS_START','*',[channel])
 },{once:true});
 window.addEventListener('pagehide',()=>URL.revokeObjectURL(url),{once:true});
 frame.src=url;document.body.replaceChildren(frame)
});
