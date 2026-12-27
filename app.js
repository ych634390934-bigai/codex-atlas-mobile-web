(() => {
'use strict';
const S=AtlasSecure,V=AtlasVault,$=id=>document.getElementById(id);
const duoFiles=null;
const UPDATE='https://ych634390934-bigai.github.io/codex-atlas-mobile-web/update.bin';
const android=location.origin==='https://appassets.androidplatform.net'&&/AtlasNativeAndroid/.test(navigator.userAgent);
const ios=Boolean(window.webkit?.messageHandlers?.atlas)&&/AtlasNativeIOS/.test(navigator.userAgent);
const inApp=android||ios;
const native=async(op,value='')=>{
 let r;
 if(ios) r=await window.webkit.messageHandlers.atlas.postMessage({op,value});
 else if(android){
  const out=window.prompt('AtlasNative1',JSON.stringify({op,value}));
  if(!out)throw Error('设备操作已取消');
  r=JSON.parse(out);
 }else throw Error('此操作仅在手机原生版中可用');
 if(!r?.ok)throw Error(r?.error||'系统未完成操作');
 return r.value;
};
const show=(id,on)=>{$(id).hidden=!on};
const label=(id,val)=>{$(id).textContent=val};
const setState=(id,msg,error=false)=>{label(id,msg);$(id).classList.toggle('error',error)};
const describe=err=>{
 if(err.name==='OperationError')return '配对码不正确或加密文件已损坏';
 if(err.name==='QuotaExceededError')return '可用存储空间不足，请先腾出空间';
 if(err.name==='AbortError')return '操作已取消';
 return String(err.message||err).slice(0,152)
};
const on=(id,fn)=>$(id).addEventListener('click',fn);
const report=(id,e)=>{setState(id,describe(e),true);show(id,true)};
const spin=(id,busy)=>{$(id).disabled=busy;$(id).setAttribute('aria-busy',String(busy))};
const dismiss=()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close()};
for(const b of document.querySelectorAll('[data-dismiss]'))b.onclick=()=>b.closest('dialog').close();
for(const d of document.querySelectorAll('.panel'))d.addEventListener('click',e=>{
 if(e.target!==d)return;
 const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()
});
// iOS file URLs do not support dynamic module imports. Keep PDFKit in-process.
if(ios) window.atlasPDFKit=async bytes=>{
 const input=await new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);
  reader.onerror=()=>reject(reader.error);reader.readAsDataURL(new Blob([bytes],{type:'application/pdf'}))
 });
 const {count,id}=await native('pdfOpen',input);
 return {numPages:count,localPage:n=>native('pdfImage',id+':'+n),loadingTask:{destroy:()=>native('pdfClose',id)}}
};
let session,selected=null,toastTimer,existing=false,device={},hiddenAt=0,lockTimer,idleTimer;
let readFrame=null,port=null,readDoc=null,generation=0,installEvent;
function toast(msg){
 clearTimeout(toastTimer);label('toast',msg);show('toast',true);
 toastTimer=setTimeout(()=>{show('toast',false);label('toast','')},2700)
}
async function offline(){
 if(inApp){
  label('offline','已内置离线阅读器');
  try{device=await native('state');show('quick',!!(device.bio&&existing))}catch(e){report('state',e)}
  return;
 }
 show('helpInstall',!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone);
 if(!('serviceWorker' in navigator)){setState('offline','此浏览器无法安装离线阅读器',true);return}
 try{
  const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
  if(!reg.active)label('offline','正在准备离线阅读器…');
  await navigator.serviceWorker.ready;
  label('offline','离线阅读器已就绪');
 }catch(err){setState('offline','离线准备失败 · '+describe(err),true)}
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;show('install',true)});
window.addEventListener('appinstalled',()=>{show('helpInstall',false);$('how').close()});
on('helpInstall',()=>$('how').showModal());
on('install',async()=>{
 if(!installEvent)return;
 try{await installEvent.prompt();await installEvent.userChoice}
 catch(e){report('offline',e)}
 finally{installEvent=null;show('install',false)}
});
function gate(){
 const has=existing||selected;
 show('gate',true);show('picker',!has);show('unlock',!!has);
 show('again',!!selected);show('quick',!!(existing&&device.bio));
 label('headline',existing?'欢迎回来':selected?'打开旅行包':'同行');
 label('lead',existing?'用配对码解锁本机手册和证件。':selected?'使用 Mac 上的私人配对码。本机保存加密副本，不上传原文件。':'从本机导入旅行包。行程可以离线查看，证件只保存在你的设备上。');
 label('enter',existing?'解锁':'导入并打开');
 $('password').type='password';$('password').value='';
 $('showCode').setAttribute('aria-label','显示配对码');
 setState('state','');
}
on('pick',()=>$('bookFile').click());
$('bookFile').onchange=()=>{
 const f=$('bookFile').files[0];if(!f)return;
 $('bookFile').value='';
 if(!/\.atlas$/i.test(f.name)||f.size>S.MAX||f.size<100){
  report('state',Error('请选择 .atlas 旅行包。证件请在解锁后添加。'));return
 }
 selected=f;gate();$('password').focus()
};
on('again',()=>{selected=null;gate()});
on('showCode',()=>{
 const hidden=$('password').type==='password';$('password').type=hidden?'text':'password';
 $('showCode').setAttribute('aria-label',hidden?'隐藏配对码':'显示配对码')
});
function detachReader(){
 readDoc=null;readFrame=null;$('reader').replaceChildren();
 port?.close();port=null
}
function idle(){
 if(!session)return;clearTimeout(idleTimer);idleTimer=setTimeout(()=>lock('长时间未操作，已锁定'),15*60000);
}
const stopViewing=V.viewer($('pages'));
let docBlob='',docPDF,docFocus,saveFile,docPage=0,viewID=0;
function clearPhoto(){
 ++viewID;stopViewing(null);docFocus=null;docPage=0;label('photoTitle','');
 if(docBlob)URL.revokeObjectURL(docBlob);docBlob='';
 if(docPDF){docPDF.loadingTask.destroy().catch(e=>report('docMessage',e));docPDF=null}
}
function lock(reason){
 ++generation;
 if(session){
  session.fetching?.abort();session.root.fill(0);session=null
 }
 selected=null;saveFile=null;clearTimeout(idleTimer);clearTimeout(lockTimer);spin('sync',false);
 clearPhoto();dismiss();detachReader();show('toast',false);
 $('files').replaceChildren();$('docFile').value='';$('docName').value='';
 for(const k of ['clockLabel','current','next','count','hubMessage','docMessage','saveMessage','toast','syncStatus'])label(k,'');
 gate();setState('state',reason);
}
function veil(on){
 show('veil',on);document.documentElement.classList.toggle('concealed',on)
}
function visibility(background){
 if(background){
  if(!hiddenAt)hiddenAt=Date.now();veil(true);
  if(session){clearTimeout(lockTimer);lockTimer=setTimeout(()=>lock('已安全锁定'),60000)}
 }else{
  if(session&&hiddenAt&&Date.now()-hiddenAt>=60000)lock('已安全锁定');
  hiddenAt=0;clearTimeout(lockTimer);veil(false);
  if(session){idle();paintNow();refresh(false);if(ios&&device.live)broadcast()}
 }
}
document.addEventListener('visibilitychange',()=>visibility(document.hidden));
window.addEventListener('pagehide',()=>{if(session)lock('已安全锁定')});
window.addEventListener('pageshow',e=>{if(e.persisted)visibility(false)});
window.addEventListener('online',()=>refresh(true));
window.addEventListener('offline',()=>{if(session)syncStatus('离线 · 使用本机版本')});
window.addEventListener('pointerdown',idle,{passive:true});
window.addEventListener('keydown',idle);
window.atlasOpenNow=()=>{if(session&&readDoc)openHub();else device.today=true};
window.atlasBackground=()=>visibility(true);
window.atlasForeground=()=>visibility(false);
window.atlasBack=()=>{
 const open=[...document.querySelectorAll('dialog[open]')].at(-1);
 if(open){open.close();return true}
 if(!session)return false;
 if(readDoc){send('back');return true}
 return false;
};
on('seal',()=>lock('已锁定'));
async function unlock(quick){
 if(session||$('enter').disabled)return;
 spin('enter',true);spin('quick',true);spin('again',true);
 const run=++generation;
 let root=null;
 try{
  setState('state',quick?'等待设备验证…':'正在本机解密…');
  const packet=existing?await V.read('book'):new Uint8Array(await selected.arrayBuffer());
  const pass=$('password').value;$('password').value='';$('password').type='password';
  root=quick?S.un64(await native('unwrap')):await S.master(pass,packet.slice(8,24));
  const {meta,book}=await S.unpack(packet,root);
  if(run!==generation)return;
  const salt=existing?await V.read('device'):S.random(16);
  const key=await S.fileKey(root,salt);
  let snap={revision:0,events:S.periods(meta.events),issued:0},damage;
  if(existing){
   const stored=await V.read('update');
   if(stored){
    try{
     snap=await S.readUpdate(stored.packet,meta);S.check(snap.revision===stored.revision,'缓存版本有误')
    }catch(e){damage='本机更新校验失败，保留初始行程。'+describe(e)}
   }
  }else{
   setState('state','正在保存离线副本…');
   await V.install(packet,salt);existing=true;selected=null;
   if(navigator.storage?.persist)navigator.storage.persist().catch(e=>setState('offline',describe(e),true));
  }
  if(run!==generation)return;
  session={meta,root,key,...snap,checked:0,status:'',fetching:null,damage};root=null;
  setState('state','正在打开行程…');
  await attachReader(book,run);
  if(run!==generation)return;
  show('gate',false);idle();paintChanges();paintNow();
  if(damage)toast(damage);
  if(device.live)await broadcast();
  if(device.today){device.today=false;openHub()}
  refresh(false);
 }catch(e){
  if(run===generation){if(session)lock('');else if(existing)gate();report('state',e)}
 }finally{
  root?.fill(0);spin('enter',false);spin('quick',false);spin('again',false)
 }
}
$('unlock').onsubmit=e=>{e.preventDefault();unlock(false)};
on('quick',()=>unlock(true));
const validPreference=k=>typeof k==='string'&&/^codex-(iberia-(book-v2|map-v2|locale-v1|ui-sound-v1|passenger-v2|open-transfers-v1)|trip-forecast-v2-.{1,32})$/.test(k);
function send(op,value){port?.postMessage({op,value})}
async function attachReader(book,run){
 detachReader();
 const reader=document.createElement('iframe');
 reader.title='离线旅行手册';reader.referrerPolicy='no-referrer';
 reader.setAttribute('allow','fullscreen; clipboard-write');
 readFrame=reader;
 const s=session;
 const settings=await V.settings(s.key);
 if(s!==session)return;
 s.settings=settings;
 const pipe=new MessageChannel();port=pipe.port1;
 await new Promise((resolve,reject)=>{
  let loaded=false;
  const timer=setTimeout(()=>reject(Error('手册启动超时，请重新解锁')),24000);
  function stop(e){clearTimeout(timer);reject(e)}
  port.onmessage=async({data:{op,value}})=>{
   if(generation!==run||s!==session)return;
   try{
    switch(op){
     case 'connected':{
      if(loaded)break;
      loaded=true;
      const buffer=book.slice().buffer;
      port.postMessage({op:'load',value:{native:inApp,settings,bytes:buffer,packed:!!duoFiles,preload:!!(navigator.standalone||matchMedia('(display-mode: standalone)').matches||location.protocol==='file:')}},[buffer]);break
     }
     case 'fail':stop(Error('阅读器 · '+String(value).slice(0,88)));break;
     case 'ready':readDoc=true;clearTimeout(timer);resolve();break;
     case 'hub':if(readDoc)openHub();break;
     case 'toast':if(!document.querySelector('dialog[open]'))toast(value);break;
     case 'active':idle();break;
     case 'preference':{
      S.check(validPreference(value.k)&&typeof value.v==='string'&&value.v.length<262144,'该设置不能保存');
      s.settings[value.k]=value.v;await V.writeSetting(s.key,value.k,value.v);break
     }
     case 'photo':{
      const {key,file,id}=value;
      try{
       S.check(typeof key==='string'&&/^[a-z0-9.-]{4,92}$/.test(key)&&(!file||file instanceof Blob&&file.size<=16000000),'高清图片缓存参数错误');
       let result;
       if(!file&&duoFiles&&Object.hasOwn(duoFiles,key)){
        const res=await fetch('./'+duoFiles[key],{credentials:'omit',redirect:'error',cache:'no-store'});
        S.check(res.ok,'本机高清图读取失败 · '+res.status);
        result=await res.blob();
        S.check(/^image\/(jpeg|webp|png)$/.test(result.type)&&result.size>0&&result.size<=16000000,'本机高清图格式不符')
       }else result=await V.picture(s.key,key,file);
       if(session===s)send('photo',{id,value:result})
      }catch(err){if(session===s)send('photo',{id,error:describe(err)})}
      break
     }
     case 'link':
      if(inApp&&typeof value==='string'&&trustedLink(value))await native('open',value);break;
     case 'export':{
      S.check(inApp&&value instanceof Blob&&['image/png','image/jpeg','application/pdf','image/webp'].includes(value.type)&&value.size<=10*1024*1024,'该文件请在电脑上保存');
      const data=await new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=()=>reject(f.error);f.readAsDataURL(value)});
      if(session===s)await native('export',data);
      break
     }
     case 'error':toast(String(value).slice(0,75));break;
    }
   }catch(e){if(readDoc)toast(describe(e));else stop(e)}
  };
  reader.addEventListener('load',()=>{if(run===generation)reader.contentWindow.postMessage('ATLAS_START','*',[pipe.port2])},{once:true});
  reader.src='./reader.html';$('reader').replaceChildren(reader)
 });
}
function paintChanges(){
 if(session&&readDoc)send('edits',session.events.map(({day,slot,time,note,original})=>({day,slot,time,note,original})))
}
function trustedLink(url){
 let u;try{u=new URL(url)}catch{return false}
 if(u.username||u.password||url.length>4096||/[\x00-\x1F]/.test(url))return false;
 return u.protocol==='https:'&&u.hostname||
   u.protocol==='iosamap:'&&u.hostname==='path'||
   u.protocol==='baidumap:'&&u.hostname==='map'&&u.pathname==='/direction'||
   u.protocol==='tel:'&&/^[+\d ().-]{3,32}$/.test(u.pathname)
}
function paintNow(){
 if(!session)return;
 const {current,next}=S.nowPair(session.events);
 const item=current||next;
 $('moment').disabled=!item;
 if(!item){
  label('clockLabel','行程结束');label('current','旅途回忆');label('next','手册和证件仍可离线查看');return
 }
 const day=e=>Number(e.date.slice(5,7))+' 月 '+Number(e.date.slice(8))+' 日';
 label('clockLabel',(current?'当前安排':'下一项')+' · '+day(item)+' · 当地时间');
 label('current',item.time+'  '+item.title);
 label('next',item.note||((current&&next)?'接下来 · '+(next.date===item.date?'':day(next)+' ')+next.time+'  '+next.title:'轻点查看当天行程'));
}
on('moment',()=>{
 const {current,next}=S.nowPair(session.events);const e=current||next;if(!e)return;
 $('hub').close();
 send('jump',{day:e.day,slot:e.slot})
});
function syncStatus(msg,bad=false){
 if(!session)return;
 session.status=msg;
 setState('syncStatus',msg,bad);
 send('warning',bad);
}
async function download(signal){
 const response=await fetch(UPDATE,{signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
 S.check(response.ok,'更新服务返回 '+response.status);
 S.check(Number(response.headers.get('Content-Length'))<=131072,'更新文件过大');
 const stream=response.body.getReader();const result=new Uint8Array(131072);let n=0;
 for(;;){
  const {done,value}=await stream.read();if(done)return result.slice(0,n);
  if(n+value.length>result.length){await stream.cancel();throw Error('更新文件过大')}
  result.set(value,n);n+=value.length
 }
}
async function refresh(force){
 const s=session;
 if(!s||s.fetching||!readDoc)return;
 if(!navigator.onLine){syncStatus('离线 · 使用本机版本');return}
 if(!force&&Date.now()-s.checked<30000)return;
 const ac=new AbortController();s.fetching=ac;
 const timer=setTimeout(()=>ac.abort(),14000);
 syncStatus('正在核对版本…');spin('sync',true);
 try{
  const packet=await download(ac.signal);
  const fresh=await S.readUpdate(packet,s.meta);
  if(session!==s)return;
  if(fresh.revision<s.revision)throw Error('收到旧版本，已拒绝');
  if(fresh.revision>s.revision){
   const accepted=await V.setUpdate({revision:fresh.revision,packet});
   if(session!==s)return;
   if(!accepted){
    const latest=await V.read('update');
    S.check(latest&&latest.revision>=fresh.revision,'本机更新记录异常');
    const other=await S.readUpdate(latest.packet,s.meta);S.check(other.revision===latest.revision,'本机版本验证失败');
    Object.assign(s,other)
   }else Object.assign(s,fresh);
   if(session!==s)return;
   s.damage=null;paintChanges();paintNow();
   if(s.revision>1)send('status','行程已更新');
   if(device.live)await broadcast()
  }
  if(session!==s)return;
  s.checked=Date.now();
  syncStatus('已是最新 · 第 '+s.revision+' 版 · '+new Date(s.checked).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}))
 }catch(e){
  if(session===s){
   const cause=ac.signal.aborted?'连接超时':describe(e);
   syncStatus('未更新 · '+cause+' · 保留本机日程',true)
  }
 }finally{
  clearTimeout(timer);if(session===s){s.fetching=null;spin('sync',false)}
 }
}
on('sync',()=>refresh(true));
async function broadcast(){
 if(!session||!inApp)return;
 try{
  const rows=session.events.map(({utc,end,kind})=>({start:utc,end,kind})).filter(e=>e.end>Date.now());
  const result=await native('live',JSON.stringify(rows));device.live=true;
  label('liveStatus',result||'只显示类型和时间');label('liveSwitch','已开')
 }catch(e){report('hubMessage',e);label('liveStatus','未能更新，请检查系统权限')}
}
async function openHub(){
 if(!session||$('hub').open)return;
 const s=session;
 show('hubMessage',false);show('activity',inApp);show('bio',inApp);
 paintNow();$('hub').showModal();
 try{
  const n=(await V.list(s.key)).length;if(session!==s)return;
  label('docStatus',n?n+' 份 · 仅本机':'仅本机加密保存');
  if(inApp){
   device=await native('state');
   label('liveStatus',device.note||'只显示类型和时间');label('liveSwitch',device.live?'已开':'开启');
   label('bioSwitch',device.bio?'已开':'开启')
  }
  if(s.damage)report('hubMessage',Error(s.damage))
 }catch(e){report('hubMessage',e)}
}
on('bio',async()=>{
 spin('bio',true);try{
  if(device.bio){await native('forget');device.bio=false}
  else{await native('wrap',S.b64(session.root));device.bio=true}
  label('bioSwitch',device.bio?'已开':'开启');
  show('hubMessage',false)
 }catch(e){report('hubMessage',e)}
 finally{spin('bio',false)}
});
on('activity',async()=>{
 spin('activity',true);show('hubMessage',false);
 try{
  if(device.live){
   await native('stop');device.live=false;label('liveSwitch','开启');label('liveStatus','已关闭')
  }else await broadcast()
 }catch(e){report('hubMessage',e)}
 finally{spin('activity',false)}
});
setInterval(()=>{if(!document.hidden&&session){paintNow();refresh(false)}},180000);
setInterval(()=>{if(!document.hidden&&session&&$('hub').open)paintNow()},10000);
async function paintFiles(){
 const s=session;if(!s)return;
 const list=await V.list(s.key);if(s!==session)return;
 label('docStatus',list.length?list.length+' 份 · 仅本机':'仅本机加密保存');
 $('files').replaceChildren();
 for(const item of list.sort((a,b)=>b.added-a.added)){
  const b=document.createElement('button');b.className='row';
  b.innerHTML='<svg><use href="#card"/></svg><span></span><svg><use href="#arrow"/></svg>';
  b.querySelector('span').textContent=item.name;
  b.onclick=()=>view(item);$('files').append(b)
 }
}
on('docs',()=>{
 setState('docMessage','');$('locker').showModal();paintFiles().catch(e=>report('docMessage',e))
});
on('addDoc',()=>$('docFile').click());
$('docFile').onchange=()=>{
 const f=$('docFile').files[0];$('docFile').value='';
 if(!f||!session)return;
 saveFile=f;$('docName').value='';setState('saveMessage','');
 $('save').showModal();$('docName').focus()
};
$('save').onclose=()=>{saveFile=null;$('docName').value=''};
$('saveForm').onsubmit=async e=>{
 e.preventDefault();const s=session;
 if(!s||!saveFile||$('protect').disabled)return;
 spin('protect',true);setState('saveMessage','正在本机加密…');
 try{
  await V.protect(saveFile,$('docName').value,s.key);
  if(session!==s)return;
  $('save').close();setState('docMessage','已加密保存');await paintFiles()
 }catch(err){if(session===s)report($('save').open?'saveMessage':'docMessage',err)}
 finally{spin('protect',false)}
};
async function changePage(n){
 const doc=docPDF,id=viewID;
 if(!doc||n<1||n>doc.numPages)return;
 spin('prev',true);spin('nextPage',true);
 let canvas;
 if(doc.localPage){
  canvas=new Image();canvas.draggable=false;canvas.alt='PDF';
  canvas.src='data:image/jpeg;base64,'+await doc.localPage(n);
  await canvas.decode()
 }else{
 const page=await doc.getPage(n);if(id!==viewID)return;
 const base=page.getViewport({scale:1}),scale=Math.min(3.2,3200/Math.max(base.width,base.height));
 const vp=page.getViewport({scale});canvas=document.createElement('canvas');
 canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
 await page.render({canvasContext:canvas.getContext('2d'),viewport:vp,annotationMode:0}).promise;
 }
 if(id!==viewID)return;
 stopViewing(canvas);docPage=n;label('count',n+' / '+doc.numPages);
 spin('prev',n===1);spin('nextPage',n===doc.numPages)
}
async function view(item){
 clearPhoto();const s=session,id=viewID;
 try{
  const raw=await V.getFile(item.id,s.key);if(session!==s||id!==viewID)return;
  docFocus=item;label('photoTitle',item.name);
  show('pagebar',false);$('photo').showModal();
  if(item.type==='application/pdf'){
   const doc=await V.openPDF(raw);
   if(session!==s||id!==viewID){await doc.loadingTask.destroy();return}
   docPDF=doc;show('pagebar',doc.numPages>1);await changePage(1)
  }else{
   docBlob=URL.createObjectURL(new Blob([raw],{type:item.type}));raw.fill(0);
   const img=new Image();img.src=docBlob;img.draggable=false;img.alt=item.name;
   await img.decode();if(id===viewID)stopViewing(img)
  }
 }catch(e){
  if(s===session&&id===viewID){$('photo').close();report('docMessage',e)}
 }
}
$('photo').onclose=clearPhoto;
for(const [k,n] of [['prev',-1],['nextPage',1]])on(k,()=>changePage(docPage+n).catch(e=>setState('count',describe(e),true)));
on('forget',()=>$('remove').showModal());
on('erase',async()=>{
 if(!docFocus)return;spin('erase',true);
 try{await V.drop(docFocus.id);$('remove').close();$('photo').close();setState('docMessage','已从本机移除');await paintFiles()}
 catch(e){$('remove').close();$('photo').close();report('docMessage',e)}
 finally{spin('erase',false)}
});
(async()=>{
 try{
  await V.start();existing=!!(await V.read('device'));gate();
  await offline();
 }catch(e){report('state',e)}
})();
})();
