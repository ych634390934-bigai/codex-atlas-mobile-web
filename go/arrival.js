/* A camera passes the invitation only in a URL fragment. Safari copies a temporary
   first-party cookie to a Home Screen app. Its path is served solely by our active worker. */
(() => {
'use strict';
const base=new URL('./',location.href);
const sandbox=new URL('local-handoff/',base);
const name='__Secure-sxJoin2=';
const app=!!navigator.standalone||matchMedia('(display-mode: standalone)').matches;
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const now=()=>Math.floor(Date.now()/1000);
let initial='',issue='';
function save(ticket,seconds){
 document.cookie=name+ticket+'; Secure; SameSite=Strict; Path='+sandbox.pathname+'; Max-Age='+seconds
}
function readCookie(doc){
 const value=doc.cookie.split(/;\s*/).find(word=>word.startsWith(name))?.slice(name.length);
 if(!value)return '';
 const [until,code]=value.split('.');
 return Number(until)>now()&&AtlasLink.valid(code)?code:''
}
async function take(){
 if(initial){const code=initial;initial='';return code}
 const sw=navigator.serviceWorker;
 const expected=new URL('sw.js',base).href;
 const limit=Date.now()+5000;
 while(sw.controller?.scriptURL!==expected&&Date.now()<limit)await new Promise(r=>setTimeout(r,80));
 if(sw.controller?.scriptURL!==expected||sw.controller?.state!=='activated')throw Error('离线页面尚未接管安装，请重新打开随行');
 const frame=document.createElement('iframe');
 frame.hidden=true;frame.referrerPolicy='no-referrer';frame.tabIndex=-1;
 try{
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('读取临时安装码超时')),6800);
   frame.onload=()=>{clearTimeout(timeout);resolve()};
   frame.onerror=()=>{clearTimeout(timeout);reject(Error('安装码保护页面无法打开'))};
   frame.src=sandbox.href;document.body.append(frame)
  });
  if(frame.contentDocument?.title!=='local-install-v2')throw Error('无法核对本机安装页');
  const code=readCookie(frame.contentDocument);save('',0);return code;
 }finally{frame.remove()}
}
try{
 const hash=location.hash.slice(1);
 if(location.hash)history.replaceState(null,'',base.pathname);
 if(hash){
  if(!AtlasLink.valid(hash))throw Error('安装码不完整，请使用 Mac 上的新码。');
  if(app)initial=hash;
  else{
   if(!navigator.cookieEnabled)throw Error('浏览器没有开启 Cookie。添加到主屏幕后，请在随行里直接重扫。');
   save((now()+480)+'.'+hash,480);
  }
 }
}catch(e){issue=e.message}
window.AtlasArrival=Object.freeze({app,apple,issue,take});
})();
