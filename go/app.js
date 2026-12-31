(() => {
'use strict';
const S=AtlasSecure,V=AtlasVault,$=id=>document.getElementById(id);
const duoFiles=null;
const UPDATE='https://ych634390934-bigai.github.io/codex-atlas-mobile-web/update.bin';
const show=(id,on)=>{$(id).hidden=!on};
const label=(id,val)=>{$(id).textContent=val};
const setState=(id,msg,error=false)=>{label(id,msg);$(id).classList.toggle('error',error)};
const describe=err=>{
 if(err.name==='NotAllowedError')return '设备未完成验证，请重试';
 if(err.name==='OperationError')return '加密资料校验失败，请检查设备授权';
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
let session,toastTimer,existing=false;
let readFrame=null,port=null,readDoc=null,generation=0,installEvent;
function toast(msg){
 clearTimeout(toastTimer);label('toast',msg);show('toast',true);
 toastTimer=setTimeout(()=>{show('toast',false);label('toast','')},2700)
}
/* Phone-only install and resume. The HTML and updater are identical to the existing trip. */
const A=AtlasArrival;
let opening=false,cameraJob=0,liveStream=null,localAccess,offlineReady;
const launchPage=new URL('./',location.href);
const isDroid=/Android/.test(navigator.userAgent);
let renewing=false;
// The QR update is available only on an already-enrolled home screen app.
// No new pairing link, document picker or reset of device credentials.
const renew=document.createElement('button');
renew.id='renew';renew.className='row';renew.type='button';
renew.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4M3 12h18M8 8h2v1H8zM14 15h2v1h-2z"/></svg><span>扫码更新<small>扫描 Mac 上新版「装同行」的二维码</small></span><svg><use href="#arrow"/></svg>';
$('sync').after(renew);
const backToBook=document.createElement('button');
backToBook.type='button';backToBook.className='quiet';backToBook.hidden=true;
backToBook.textContent='返回原行程';$('nextAction').after(backToBook);
function leaveRenewal(){
 if(joining)return;
 endCamera();renewing=false;backToBook.hidden=true;
 show('gate',false);show('reader',true);applyViewport()
}
backToBook.onclick=leaveRenewal;
renew.onclick=()=>{
 if(!session||!existing||joining||renewing)return;
 renewing=true;$('hub').close();show('reader',false);
 scan()
};
async function receiveRenewal(packet,incomingKey){
 present('busy','正在核对行程和票证','原来的证件和设置会保留。');
 const before=session;
 const {book,meta,current}=await S.unpack(packet,incomingKey);
 S.check(current,'安装码对应较早的手册，请打开 Mac 上最新版「装同行」。');
 const old=before.meta;
 S.check(old.group===meta.group&&old.readKey===meta.readKey&&old.sign.x===meta.sign.x&&old.sign.y===meta.sign.y&&
  old.events.length===meta.events.length&&old.events.every((e,i)=>e.id===meta.events[i].id&&e.date===meta.events[i].date),
  '这是另一份行程的安装码。原行程未更改。');
 S.check(session===before&&renewing,'本次传输已结束');
 // Re-envelope the validated book with the original device secret. Never move the
 // session key or the new sender's one-time key across the sandbox boundary.
 const root=await AtlasAccess.open(localAccess);
 let keep=false;
 try{
  const header=packet.subarray(0,24);
  const aes=await crypto.subtle.importKey('raw',root,'AES-GCM',false,['encrypt']);
  const sealed=await S.seal(aes,new Uint8Array(book.buffer),header);
  const next=new Uint8Array(24+sealed.length);next.set(header);next.set(sealed,24);
  const checked=await S.unpack(next,root);
  S.check(checked.current&&checked.meta.group===old.group&&session===before,'本机校验未通过');
  await V.acceptBook(next);
  const stored=await V.activeBook();
  S.check(stored?.length===next.length&&await S.digest(stored)===await S.digest(next),'本机未能确认接收结果，请重新打开同行');
  keep=true;
  return {root,book:checked.book,meta:checked.meta,current:true}
 }finally{
  new Uint8Array(book.buffer).fill(0);
  if(!keep)root.fill(0)
 }
}
function present(look,title,hint='',foot=''){
 backToBook.hidden=!(renewing&&look==='code');
 $('gate').dataset.look=look;
 show('gate',true);label('headline',title);label('lead',hint);label('foot',foot);
 show('foot',!!foot);
 for(const field of ['directions','state','meter','nextAction','install','scanBox'])show(field,false);
 $('nextAction').onclick=null;
}
function action(name,job){
 label('nextAction',name);$('nextAction').onclick=job;show('nextAction',true)
}
function installScreen(){
 present('steps','把同行放到桌面','以后点一下图标，没网也能看行程。','安装时请让手机和 Mac 保持在同一 Wi-Fi。');
 show('directions',true);show('appleSteps',!isDroid);show('androidSteps',isDroid);
 show('install',!!(isDroid&&installEvent));
 if(A.issue)report('state',Error(A.issue));
}
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault();installEvent=e;
 if(isDroid&&$('gate').dataset.look==='steps')show('install',true)
});
window.addEventListener('appinstalled',()=>{
 if(!A.app)present('done','现在打开「同行」','回到手机桌面，点黑金图标。')
});
on('install',async()=>{
 if(!installEvent)return;
 try{
  await installEvent.prompt();
  const answer=await installEvent.userChoice;
  if(answer.outcome==='accepted')present('done','在桌面点「同行」','行程和票证会自动装好。')
 }catch(e){report('state',e)}
 finally{installEvent=null;show('install',false)}
});
function browserHint(){
 if(!A.app){
  if(/MicroMessenger|FBAN|Weibo/i.test(navigator.userAgent)){
   present('steps','请用手机相机扫码','打开系统相机，对准 Mac 上的安装码。')
  }else installScreen()
 }
}
function endCamera(){
 ++cameraJob;
 if(liveStream)for(const track of liveStream.getTracks())track.stop();
 liveStream=null;$('camera').srcObject=null
}
function needCode(msg){
 present('code','扫描 Mac 上的安装码','在 Mac 打开安装器，把手机对准二维码。');
 if(msg)report('state',Error(msg));
 action('重新扫码',scan);
}
async function scan(){
 endCamera();
 const attempt=cameraJob;
 present('scan','对准安装码','只在这台手机上识别，不保存画面。');show('scanBox',true);
 try{
  S.check(navigator.mediaDevices?.getUserMedia,'请在系统设置中允许使用相机');
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:960},height:{ideal:720}}});
  if(attempt!==cameraJob){stream.getTracks().forEach(t=>t.stop());return}
  liveStream=stream;const video=$('camera');video.srcObject=stream;await video.play();
  if(!window.jsQR){
   await new Promise((resolve,reject)=>{
    const node=document.createElement('script');node.src='./scan.js';node.onload=resolve;
    node.onerror=()=>reject(Error('扫码组件无法打开，请重新联网'));document.head.append(node)
   })
  }
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true});
  const side=640;
  canvas.width=canvas.height=side;
  while(cameraJob===attempt){
   const w=video.videoWidth,h=video.videoHeight,s=Math.min(w,h);
   if(s>0){
    context.drawImage(video,(w-s)/2,(h-s)/2,s,s,0,0,side,side);
    const read=window.jsQR(context.getImageData(0,0,side,side).data,side,side,{inversionAttempts:'dontInvert'});
    if(read){
     const prefix=launchPage.href+'#';
     S.check(read.data.startsWith(prefix)&&AtlasLink.valid(read.data.slice(prefix.length)),'这张二维码不属于同行');
     endCamera();await join(read.data.slice(prefix.length));return;
    }
   }
   await new Promise(r=>setTimeout(r,140));
  }
 }catch(e){
  if(attempt!==cameraJob)return;
  endCamera();needCode(e.name==='NotAllowedError'?'相机权限未打开，请到系统设置里允许扫码。':describe(e))
 }
}
on('cancelScan',()=>{if(renewing)leaveRenewal();else{endCamera();needCode('')}});
window.addEventListener('pagehide',endCamera);
function waitForShell(){
 if(!navigator.serviceWorker)throw Error('此浏览器不支持离线安装');
 const expected=launchPage.href;
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('下载离线页面超时，请检查网络')),100000);
  const finish=(ok,value)=>{clearTimeout(timer);ok?resolve(value):reject(value)};
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
   if(reg.scope!==expected){finish(false,Error('安装范围异常，请重新扫码'));return}
   if(reg.active?.state==='activated'){finish(true,reg);return}
   const worker=reg.installing||reg.waiting||reg.active;
   if(!worker){finish(false,Error('没有找到离线组件'));return}
   function status(){
    if(worker.state==='activated')finish(true,reg);
    else if(worker.state==='redundant')finish(false,Error('下载或校验离线页面失败，请重新连接网络'))
   }
   worker.addEventListener('statechange',status);status()
  }).catch(e=>finish(false,e))
 })
}
function shell(){
 if(!offlineReady)offlineReady=waitForShell().catch(e=>{offlineReady=null;throw e});
 return offlineReady;
}
function failedInstall(e){
 present('error','离线准备中断','请保持联网后再试一次。');
 report('state',e);action('重试',startInstall)
}
async function openAutomatic(){if(!session&&!opening)await unlock()}
function gate(){present('error','打开行程时遇到问题');action('重新打开',()=>location.reload())}
function openingScreen(){present('resume','同行')}
async function unlock(prepared){
 if(session||opening)return;
 opening=true;
 const run=++generation;let root=null;
 try{
  const authorization=prepared?null:AtlasAccess.open(localAccess);
  openingScreen();
  let book,meta,current;
  if(prepared){root=prepared.root;book=prepared.book;meta=prepared.meta;current=prepared.current}
  else {
   root=await authorization;
   const encrypted=await V.activeBook();
   S.check(encrypted,'本机手册缺失，请重新安装');
   ({book,meta,current}=await S.unpack(encrypted,root))
  }
  if(run!==generation)return;
  const salt=await V.read('device');
  S.check(salt instanceof Uint8Array&&salt.length===16,'设备加密记录缺失');
  const key=await S.fileKey(root,salt);
  let snap={revision:0,events:S.periods(meta.events),issued:0},damage;
  const stored=await V.read('update');
  if(stored){
   try{snap=await S.readUpdate(stored.packet,meta);S.check(snap.revision===stored.revision,'缓存版本有误')}
   catch(e){damage='未能验证本机更新，现显示原行程。'+describe(e)}
  }
  if(run!==generation)return;
  session={meta,key,...snap,current,checked:0,status:'',fetching:null,damage};root.fill(0);root=null;
  if($('renew'))$('renew').hidden=!!current;
  await attachReader(book,run);
  if(run!==generation)return;
  show('gate',false);paintChanges();paintNow();
  if(damage)toast(damage);
  refresh(false)
 }catch(e){
  if(run===generation){if(session)releaseBook();gate();report('state',e)}
 }finally{root?.fill(0);opening=false}
}
async function receivePacket(packet,key){
 if(renewing)return receiveRenewal(packet,key);
 present('busy','正在保存离线行程','请先别关掉同行。');
 const {book,meta,current}=await S.unpack(packet,key);
 const salt=S.random(16),access=await AtlasAccess.protect(key);
 await V.install(packet,salt,access);
 existing=true;localAccess=await V.read('access');
 const verified=await AtlasAccess.open(localAccess);
 S.check(verified.length===key.length&&verified.every((n,i)=>n===key[i]),'未能验证本机保护密钥');
 return {book,meta,current,root:verified}
}
let joining=false;
async function join(secret){
 if(joining||(existing&&!renewing))return;
 if(!AtlasLink.valid(secret)){needCode(A.issue||'系统没有带来安装码，请在这里直接重扫。');return}
 joining=true;
 present('busy','正在连接 Mac','请让两台设备使用同一 Wi-Fi。','如果系统询问本地网络权限，请点「允许」。');
 let prepared;
 function fail(e){
  const saved=!!prepared;
  joining=false;prepared?.root.fill(0);prepared=null;
  if(renewing&&saved){gate();report('state',e)}
  else if(renewing)needCode(e.message||'更新未完成，请重新扫码。');
  else if(existing){gate();report('state',e)}
  else needCode(e.message||'连接未完成，请在 Mac 上重新生成二维码。')
 }
 try{
  await AtlasLink.start({secret,host:false,onError:fail,
   onPhase:()=>present('busy','已找到 Mac','正在建立本地直连。','如果系统询问本地网络权限，请点「允许」。'),
   onChannel:async(channel,finish)=>{
    present('busy',renewing?'正在接收行程和票证':'正在接收行程','保持屏幕亮着，完成后自动打开。');
    let last=-1;
    await AtlasTransfer.receive(channel,async(packet,key)=>{prepared=await receivePacket(packet,key)},fraction=>{
     const n=Math.floor(fraction*100);
     if(n===last)return;
     if(last<0){present('send',renewing?'正在同步行程和票证':'正在装入行程','放在 Mac 旁，保持屏幕亮着。','完成后会自动进入日程。');show('meter',true)}
     last=n;$('bar').value=fraction;label('amount',n+'%');
    });
    finish();joining=false;
    S.check(prepared,'本机行程没有保存完整');
    const ready=prepared;prepared=null;
    const renewed=renewing;
    if(renewed){releaseBook();renewing=false;show('reader',true)}
    if(navigator.storage?.persist)navigator.storage.persist().catch(e=>toast('存储保护申请失败 · '+describe(e)));
    await unlock(ready);
    if(renewed&&session)toast('票证已同步 · 可离线查看')
   }})
 }catch(e){fail(e)}
}
async function startInstall(){
 present('busy','正在准备同行','首次打开请保持联网。');
 try{
  await shell();
  await join(await A.take())
 }catch(e){failedInstall(e)}
}
async function launch(){
 if(!A.app){
  browserHint();
  if(isDroid)shell().catch(e=>report('state',e));
  return
 }
 try{
  openingScreen();await V.start();localAccess=await V.read('access');existing=!!(await V.read('device'));
  S.check(Boolean(localAccess)===existing,'本机保护记录不完整，请检查手机储存空间');
  if(existing){
   await openAutomatic();
   if(navigator.onLine)shell().catch(e=>{if(session)toast('离线资源状态异常 · '+describe(e));else report('state',e)})
  }else await startInstall()
 }catch(e){present('error','无法打开本机资料','请检查可用存储及系统权限。');report('state',e);action('重试',()=>location.reload())}
}
function detachReader(){
 readDoc=null;readFrame=null;$('reader').replaceChildren();
 port?.close();port=null
}
const stopViewing=V.viewer($('pages'));
let docBlob='',docPDF,docFocus,saveFile,docPage=0,viewID=0;
function clearPhoto(){
 ++viewID;stopViewing(null);docFocus=null;docPage=0;label('photoTitle','');
 if(docBlob)URL.revokeObjectURL(docBlob);docBlob='';
 if(docPDF){docPDF.loadingTask.destroy().catch(e=>report('docMessage',e));docPDF=null}
}
function releaseBook(){
 ++generation;
 if(session){session.fetching?.abort();session=null}
 saveFile=null;spin('sync',false);clearPhoto();dismiss();detachReader();show('toast',false);
 $('files').replaceChildren();$('docFile').value='';$('docName').value='';
 for(const k of ['clockLabel','current','next','count','hubMessage','docMessage','saveMessage','toast','syncStatus'])label(k,'')
}
function visibility(hidden){
 show('veil',hidden);document.documentElement.classList.toggle('concealed',hidden);
 if(!hidden&&session){paintNow();refresh(false)}
}
document.addEventListener('visibilitychange',()=>visibility(document.hidden));
window.addEventListener('pagehide',()=>visibility(true));
window.addEventListener('pageshow',()=>visibility(false));
window.addEventListener('online',()=>refresh(true));
window.addEventListener('offline',()=>{if(session)syncStatus('离线 · 使用本机版本')});
function readInsets(){
 const css=getComputedStyle(document.documentElement);
 return ['top','right','bottom','left'].map(d=>parseFloat(css.getPropertyValue('--sx-pad-'+d)))
}
function applyViewport(){if(readDoc)send('insets',readInsets())}
window.atlasInsets=values=>{
 if(!Array.isArray(values)||values.length!==4||values.some(v=>!Number.isFinite(v)||v<0||v>320))throw Error('屏幕边距无效');
 for(const [i,d] of ['top','right','bottom','left'].entries())document.documentElement.style.setProperty('--sx-pad-'+d,values[i]+'px');
 applyViewport()
};
window.addEventListener('resize',applyViewport,{passive:true});
window.addEventListener('orientationchange',applyViewport,{passive:true});
for(const n of ['gesturestart','gesturechange'])document.addEventListener(n,e=>e.preventDefault(),{passive:false,capture:true});
// Projection for the local clock. The signed feed keeps its original identifiers
// and times for validation. Only the enrolled handbook supplies substitutions.
function localClock(s){
 if(!s.plan)return s.events;
 const byId=new Map(s.events.map(e=>[e.id,e])),rows=new Map(byId);
 const asMinutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
 const set=(id,ref,time,kind,title,choice=false)=>{
  const base=byId.get(ref);
  S.check(base&&typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&
    typeof title==='string'&&title.length<=300&&S.kinds.includes(kind),'本机日程无效');
  const utc=base.utc+(asMinutes(time)-asMinutes(base.time))*60000;
  rows.set(id,{...base,id,utc,time,kind,title,choice,original:time,note:id===ref?base.note:''})
 };
 const {changes,meals}=s.plan;
 S.check(Array.isArray(changes)&&changes.length<=12&&Array.isArray(meals)&&meals.length<=8,'本机变动范围有误');
 for(const [id,at,kind,title] of changes){
  S.check(/^1-[4-7]$|^6-[6-8]$/.test(id),'日程编号无效');
  const base=byId.get(id);
  if(base&&(base.original||base.time)===at){rows.set(id,{...base,kind,title});continue}
  set(id,id,at,kind,title)
 }
 for(const {id,skip,go,seat,back} of meals){
  S.check(byId.get(id)?.kind==='food'&&Array.isArray(skip)&&skip.length<=2,'换餐地点无效');
  for(const ref of skip){
   S.check(byId.get(ref)?.day===byId.get(id).day&&['taxi','walk'].includes(byId.get(ref).kind),'换餐路段无效');
   rows.delete(ref)
  }
  set(id,id,...seat,true);
  if(go)set(id+'-go',id,...go,true);
  if(back)set(id+'-back',id,...back,true)
 }
 const sorted=[...rows.values()].sort((a,b)=>a.utc-b.utc);
 S.check(sorted.every((e,i)=>!i||e.utc>sorted[i-1].utc),'实时日程时间冲突');
 return S.periods(sorted)
}
function publishPlan(plan){
 const s=session;
 const projected=localClock({...s,plan});
 s.plan=plan;
 if(readDoc){paintChanges();paintNow();refreshNotification()}
 return projected
}
function refreshNotification(){}
const validPreference=k=>typeof k==='string'&&/^codex-(meals-2027-v1|iberia-(book-v2|map-v2|locale-v1|ui-sound-v1|passenger-v2|open-transfers-v1)|trip-forecast-v2-.{1,32})$/.test(k);
function send(op,value){port?.postMessage({op,value})}
async function attachReader(book,run){
 detachReader();
 const reader=document.createElement('iframe');
 reader.title='离线旅行手册';reader.referrerPolicy='no-referrer';
 reader.setAttribute('allow','fullscreen; clipboard-write *');
 S.check(navigator.serviceWorker?.controller,'请等待离线组件安装完成后重新打开');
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
      const buffer=book.buffer;
      new Uint8Array(buffer,0,book.byteOffset).fill(0);
      port.postMessage({op:'load',value:{native:false,settings,edges:readInsets(),bytes:buffer,offset:book.byteOffset,size:book.byteLength,packed:duoFiles?Object.fromEntries(Object.entries(duoFiles).map(([k,v])=>[k,v.slice(1)])):null,preload:!!(navigator.standalone||matchMedia('(display-mode: standalone)').matches||location.protocol==='file:')}},[buffer]);break
     }
     case 'fail':stop(Error('阅读器 · '+String(value).slice(0,88)));break;
     case 'ready':readDoc=true;applyViewport();clearTimeout(timer);resolve();break;
     case 'hub':if(readDoc)openHub();break;
     case 'toast':if(!document.querySelector('dialog[open]'))toast(value);break;

     case 'plan':publishPlan(value);break;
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
        const res=await fetch('./'+duoFiles[key][0],{credentials:'omit',redirect:'error',cache:'no-store'});
        S.check(res.ok,'本机高清图读取失败 · '+res.status);
        result=await res.blob();
        S.check(/^image\/(jpeg|webp|png)$/.test(result.type)&&result.size>0&&result.size<=16000000,'本机高清图格式不符')
       }else result=await V.picture(s.key,key,file);
       if(session===s)send('photo',{id,value:result})
      }catch(err){if(session===s)send('photo',{id,error:describe(err)})}
      break
     }
     case 'error':toast(String(value).slice(0,75));break;
    }
   }catch(e){if(readDoc)toast(describe(e));else stop(e)}
  };
  reader.addEventListener('load',()=>{if(run!==generation)return;if(reader.contentDocument){stop(Error('手册未隔离，已停止打开'));return}reader.contentWindow.postMessage('ATLAS_START','*',[pipe.port2])},{once:true});
  reader.src='./offline-book-v1/';$('reader').replaceChildren(reader)
 });
}
function paintChanges(){
 if(session&&readDoc)send('edits',localClock(session).filter(e=>!e.choice).map(({day,slot,time,note,original})=>({day,slot,time,note,original})))
}
function paintNow(){
 if(!session)return;
 const {current,next}=S.nowPair(localClock(session));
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
 const {current,next}=S.nowPair(localClock(session));const e=current||next;if(!e)return;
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
async function openHub(){
 if(!session||$('hub').open)return;
 const s=session;
 show('hubMessage',false);
 paintNow();$('hub').showModal();
 try{
  const n=(await V.list(s.key)).length;if(session!==s)return;
  label('docStatus',n?n+' 份 · 仅本机':'仅本机加密保存');
  if(s.damage)report('hubMessage',Error(s.damage))
 }catch(e){report('hubMessage',e)}
}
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
$('save').onclose=()=>{if($('save').open)return;saveFile=null;$('docName').value=''};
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
launch();
})();
