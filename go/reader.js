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
 const picker=document.querySelector('.ms-sheet[open]');
 if(picker){picker.close();return}
 const confirmation=document.getElementById('resv-viewer-host-t534')?.shadowRoot?.querySelector('.ov:not([hidden])');
 const close=confirmation?.querySelector('button[aria-label*=关闭],button')||['.pass-view[open] .pass-back','.v-zoom[open] .cx-close','.cx-screen[open] .cx-close','#voucher-inline-t559[data-open="1"] .vi-close','[data-detail-panel] .detail-back'].map(s=>document.querySelector(s)).find(Boolean);
 if(close)close.click();else send('hub')
}
function jump(e){
 document.querySelector('[data-detail-panel] .detail-back')?.click();
 document.querySelector('[data-dock203=schedule]').click();
 document.querySelector('.datebtn[data-index="'+e.day+'"]').click();
 setTimeout(()=>document.querySelector('#day-'+e.day+' .timeline .stop[data-stop="'+e.slot+'"]')?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}),370)
}
// Nested web views can report zero insets even when the top document is under a cutout.
function applyInsets(values){
 if(!Array.isArray(values)||values.length!==4||values.some(v=>!Number.isFinite(v)||v<0||v>320))return;
 const names=['top','right','bottom','left'];
 const root=document.documentElement;
 if(!values.some(Boolean)&&!root.style.getPropertyValue('--sx-top'))return;
 for(const [i,edge] of names.entries())root.style.setProperty('--sx-'+edge,values[i]+'px');
 for(const style of document.querySelectorAll('style')){
  const content=style.textContent;
  if(!content.includes('env(safe-area-inset-'))continue;
  const next=content.replace(/env\(safe-area-inset-(top|right|bottom|left)\s*(?:,\s*0(?:px)?)?\)/g,'var(--sx-$1,0px)');
  if(next!==content)style.textContent=next
 }
}

function bind(){
 const ticket=document.querySelector('.cx-top .v-actions button[data-guide]');
 if(!ticket)throw Error('票证按钮缺失');
 const css=document.createElement('style');
 css.textContent='#codex .atlas-livehint{color:var(--accent);background:none;margin:6px 0;font:520 14px/1.55 var(--ui);overflow-wrap:anywhere}#codex .timeline .time.atlas-retimed{color:var(--accent)}';
 document.head.append(css);
 // A normal tap stays with the existing ticket button. No extra controls in the trip.
 let press=0,x=0,y=0,held=false;
 const cancel=()=>{clearTimeout(press);press=0};
 ticket.addEventListener('pointerdown',e=>{
  if(!e.isTrusted||!e.isPrimary||e.button!==0)return;
  cancel();held=false;x=e.clientX;y=e.clientY;
  press=setTimeout(()=>{held=true;send('hub')},680)
 });
 ticket.addEventListener('pointermove',e=>{if(Math.hypot(x-e.clientX,y-e.clientY)>10)cancel()});
 for(const name of ['pointerup','pointerleave','pointercancel'])ticket.addEventListener(name,cancel);
 ticket.addEventListener('contextmenu',e=>e.preventDefault());
 document.addEventListener('click',e=>{
  if(held&&ticket.contains(e.target)){
   e.stopImmediatePropagation();e.preventDefault();held=false
  }
 },true);
 ticket.addEventListener('keydown',e=>{if(e.shiftKey&&e.key==='Enter'){e.preventDefault();send('hub')}});
 document.addEventListener('click',e=>{
  const a=e.composedPath().find(el=>el?.tagName==='A'&&typeof el.href==='string');
  if(!a)return;
  if(appMode&&a.download&&a.href.startsWith('blob:')){
   e.preventDefault();
   fetch(a.href).then(r=>r.blob()).then(file=>send('export',file)).catch(e=>send('error',e.message));return
  }
  if(!e.isTrusted||!/^(?:https:|iosamap:|baidumap:|tel:|mailto:)/.test(a.href))return;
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
   case 'insets':applyInsets(value);break;
   case 'back':back();break;
   case 'jump':jump(value);break;
   case 'edits':paintChanges(value);break;
   case 'warning':break;
   case 'status':if(!document.querySelector('dialog[open],#voucher-inline-t559,[data-detail-panel]'))send('toast',value);break;
   case 'photo':cacheRequests.get(value.id)?.(value);cacheRequests.delete(value.id);break;
   case 'shown':if(value===pending)document.documentElement.classList.remove('duo-shield');break;
   case 'load':load(value);break;
  }
 };
 send('connected')
}
const duoChanges=null;
// The installed Android client can update known older books without moving any document off the phone.
function edition(program,styles,extras){
 const z=duoZoom(duoBook(program,styles),styles);
 if(!duoChanges||z.includes('function duoDiningTip('))return z;
 const files={p:z,u:extras[2][1],t:extras[3][1],s:styles[10]};
 const change=duoChanges.find(({lengths:l})=>Object.keys(files).every(k=>files[k].length===l[k]));
 if(!change)throw Error('本机行程版本与更新包不匹配');
 // Only copy each retained span once. All offsets refer to the hash-pinned original.
 for(const key of Object.keys(files)){
  const base=files[key];
  files[key]=change.plan[key].map(v=>typeof v==='string'?v:base.slice(v[0],v[1])).join('')
 }
 styles[10]=files.s;extras[2][1]=files.u;extras[3][1]=files.t;
 return files.p
}
let pending=0,screenSent=null;
function trackSurface(){
 if(!appMode)return;
 const page=document.documentElement;
 const bar=()=>getComputedStyle(page).getPropertyValue('--bg').trim();
 const privatePage=()=>{
  const host=document.getElementById('resv-viewer-host-t534');
  return !!(document.querySelector('#voucher-inline-t559[data-open="1"],dialog.pass-view[open],.hub1225,.idcard1225,.insurance-summary,.insurance-head,[data-detail-panel] [data-id-no]')||host?.shadowRoot?.querySelector('.ov:not([hidden])'))
 };
 const sendScreen=secret=>{
  const color=bar();
  const next=String(secret)+color;
  if(next===screenSent)return;
  screenSent=next;
  if(secret)page.classList.add('duo-shield');
  send('surface',{secret,color,seq:++pending})
 };
 let root=null;
 const inspect=()=>{
  const extra=document.getElementById('resv-viewer-host-t534')?.shadowRoot;
  if(extra&&extra!==root){root=extra;monitor.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})}
  sendScreen(privatePage())
 };
 const monitor=new MutationObserver(changes=>{
  if(changes.some(c=>c.type==='attributes'||[...c.addedNodes,...c.removedNodes].some(n=>n.nodeType===1)))inspect()
 });
 monitor.observe(page,{childList:true,subtree:true,attributes:true,attributeFilter:['open','data-open','data-ui-theme']});
 addEventListener('pagehide',()=>sendScreen(true));
 addEventListener('pageshow',inspect);
 matchMedia('(prefers-color-scheme:dark)').addEventListener('change',inspect);
 inspect()
}
// Executed inside the already hash-checked handbook. No vault API or key
// enters the reader, and no meal preference is sent over the network.
function planBridge(program){
 if(!program.includes("const key='codex-meals-2027-v1'"))return program;
 function share(){
  const changes=[];
  for(const [day,slots] of [[1,[4,5,6,7]],[6,[6,7,8]]]){
   for(const slot of slots){
    const [at,kind,title]=days[day].events[slot];
    changes.push([day+'-'+slot,at,kind,title])
   }
  }
  const meals=groups.filter(g=>g.choice).map(g=>{
   const c=g.choice,name=local(c.id);
   const travel=(leg,time,from,to)=>leg.m?[time,leg.mode,from+' → '+to]:null;
   const skip=g.replaced.filter(i=>i!==g.index&&['walk','taxi'].includes(days[g.day].events[i][1])).map(i=>g.day+'-'+i);
   return {id:g.day+'-'+g.index,skip,seat:[c.at,'food',name],go:travel(c.go,c.depart,g.start,name),back:travel(c.back,c.leave,name,g.end)}
  });
  window.atlasStore.project({changes,meals})
 }
 const first="function cache(d){return daySlots",next='duoWarm(g.day)';
 for(const hook of [first,next])if(!program.includes(hook)||program.indexOf(hook)!==program.lastIndexOf(hook))throw Error('换餐时钟组件不匹配');
 return program.replace(first,()=>share.toString()+'\n window.atlasStore.publish=share;\n '+first)
   .replace(next,'share();'+next)
}
// Resolve the opening artwork in the first parser chunk. The phone sends
// live inset changes to the main UI later, but they must not move this film.
function stableOpening(head,edges){
 if(edges===undefined)return head;
 if(!Array.isArray(edges)||edges.length!==4||edges.some(x=>!Number.isFinite(x)||x<0||x>320))
  throw Error('设备安全区尺寸无效');
 return head.replace('--g-top:max(14px,env(safe-area-inset-top))','--g-top:'+Math.max(14,edges[0])+'px')
            .replace('--g-bottom:max(18px,env(safe-area-inset-bottom))','--g-bottom:'+Math.max(18,edges[2])+'px')
}
function load(value){
 try{
  appMode=value.native;
  const prefix='<meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\';style-src \'unsafe-inline\';img-src data: blob: https:;font-src data: blob:;connect-src https: blob: data:;media-src blob: data:;worker-src blob:;frame-src blob:;object-src \'none\';base-uri \'none\';form-action \'none\'"><meta name="referrer" content="no-referrer"><style>html.duo-shield{opacity:0!important}html,body{touch-action:pan-x pan-y}</style><script>const localStorage=window.atlasStore.preferences,sessionStorage=window.atlasStore.temporary,indexedDB=window.atlasStore.images;<\/script>';
  const bytes=new Uint8Array(value.bytes,value.offset,value.size),decoder=new TextDecoder('utf-16le',{fatal:true});
  const chunk=1024*1024;
  const hook='for(const [id,body] of extras){';
  const head=decoder.decode(bytes.subarray(0,chunk),{stream:true});
  if(!head.includes(hook)||!head.includes('script.textContent=program;')||!head.includes("if(!window.__bootOk)fail("))throw Error('手册加载器版本不匹配');
  const prepared=stableOpening(head,value.edges).replace(hook,'const localProgram=window.atlasStore.upgrade(program,styles,extras);'+hook)
    .replace('script.textContent=program;','script.textContent=localProgram;')
    .replace("if(!window.__bootOk)fail(","if(window.__bootOk)window.atlasStore.done();else fail(")
    .replace("function fail(message){","function fail(message){window.atlasStore.failed(message);")
    .replace("'sand','christmas','coast'].indexOf(saved)","'sand','christmas','rose','coast'].indexOf(saved)")
    .replace('initial-scale=1,viewport-fit=cover','initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover')
    .replace('<head>','<head>'+prefix);
  document.open();
  for(const n of ['gesturestart','gesturechange'])document.addEventListener(n,e=>e.preventDefault(),{passive:false,capture:true});
  window.atlasStore={preferences:memory(value.settings,true),temporary:memory({},false),images:photos(),packed:value.packed,preload:value.preload,media:duoMedia,
   done(){
    try{bind();trackSurface();window.atlasStore.publish?.();send('ready')}catch(e){send('fail',e.message)}
   },
   project(rows){send('plan',rows)},
   failed(message){send('fail',message)},
   upgrade(program,styles,extras){
    const next=planBridge(edition(program,styles,extras));
    if(!next.includes("if(durable){")||!next.includes("function atlasViewer("))throw Error("手册图片模块版本不匹配");
    return next.replace("if(durable){","const size=window.atlasStore.packed?.[slot];if(durable||size){")
     .replace("if(a!==w||b!==h)","if(a!==(size?.[0]??w)||b!==(size?.[1]??h))")
     .replace("if(a*b<=pic.naturalWidth*pic.naturalHeight)throw","if(size&&a*b<=pic.naturalWidth*pic.naturalHeight){show('本地高清',pic.naturalWidth+' × '+pic.naturalHeight);return}if(a*b<=pic.naturalWidth*pic.naturalHeight)throw")
     .replace("function atlasViewer(","window.atlasStore.media(atlasWide,atlasCached);\nfunction atlasViewer(")
   }};
  // Preserve parser ordering and keep the peak to one decoded chunk, not a second 48 MB string.
  document.write(prepared);
  for(let i=chunk;i<bytes.byteLength;i+=chunk)document.write(decoder.decode(bytes.subarray(i,i+chunk),{stream:true}));
  const end=decoder.decode();if(end)document.write(end);
  document.close()
 }catch(e){send('fail',e.message)}
}
window.addEventListener('message',boot);
})();
}
inBookSandbox();
