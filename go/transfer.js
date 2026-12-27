// The data plane uses only the live local RTCDataChannel. Signalling has already closed.
(() => {
'use strict';
const chunkSize=16384;
const maximum=64*1024*1024;
const must=(ok,why)=>{if(!ok)throw Error(why)};
function handles(c,resolve,reject){
 let ended=false,timer;
 const pulse=(seconds=75)=>{
  clearTimeout(timer);
  timer=setTimeout(()=>fail(Error('等待超时，请让两台设备保持亮屏并重新扫码')),seconds*1000)
 };
 function cleanup(){
  ended=true;clearTimeout(timer);c.onclose=c.onmessage=c.onerror=null
 }
 function fail(e){if(!ended){cleanup();reject(e)}}
 function finish(){if(!ended){cleanup();resolve()}}
 c.onclose=()=>fail(Error('传送中断，本次连接已关闭'));
 c.onerror=()=>fail(Error('连接异常，请检查两台设备的 Wi-Fi'));
 pulse(110);
 return {pulse,fail,finish,active:()=>!ended}
}
function transmit(c,source,onProgress){
 return new Promise((resolve,reject)=>{
  const h=handles(c,resolve,reject);let step=0;
  async function drain(){
   if(c.bufferedAmount<=512*1024)return;
   await new Promise((ok,bad)=>{
    const clear=()=>{clearTimeout(timer);c.removeEventListener('bufferedamountlow',ready);c.removeEventListener('close',gone)};
    const ready=()=>{clear();ok()};
    const gone=()=>{clear();bad(Error('手机已断开连接'))};
    const timer=setTimeout(()=>{clear();bad(Error('手机接收暂停时间过长'))},30000);
    c.addEventListener('bufferedamountlow',ready);c.addEventListener('close',gone);
    if(c.bufferedAmount<=c.bufferedAmountLowThreshold)ready();
   })
  }
  async function run(){
   const header=await source.begin();
   must(h.active()&&c.readyState==='open','手机已断开连接');
   must(Number.isSafeInteger(header.size)&&header.size>100&&header.size<=maximum&&AtlasLink.valid(header.unlock)&&/^[a-f\d]{64}$/.test(header.hash),'本地资料封装错误');
   c.send(JSON.stringify({v:1,unlock:header.unlock,size:header.size,hash:header.hash}));
   c.bufferedAmountLowThreshold=192*1024;
   for(let offset=0;offset<header.size;){
    const count=Math.min(384*1024,header.size-offset);
    const data=await source.read(offset,count);
    must(data.length===count,'读取本机旅行资料失败');
    for(let pos=0;pos<count;pos+=chunkSize){
     await drain();
     must(h.active()&&c.readyState==='open','直传已中断');
     c.send(data.subarray(pos,pos+chunkSize))
    }
    offset+=count;data.fill(0);h.pulse();onProgress(offset/header.size)
   }
   step=2;c.send('sent');h.pulse(100)
  }
  c.onmessage=e=>{
   if(step===0&&e.data==='ready'){
    step=1;run().catch(err=>{
     if(c.readyState==='open')c.send('stopped');h.fail(err)
    })
   }else if(step===2&&e.data==='stored'){
    c.send('complete');h.finish()
   }else h.fail(Error('手机没有确认安装，请在手机查看提示'))
  }
 })
}
function receive(c,store,onProgress){
 return new Promise((resolve,reject)=>{
  const h=handles(c,resolve,reject);
  let header,buf,n=0,step=0;
  async function accept(){
   step=2;h.pulse(90);
   const digest=await crypto.subtle.digest('SHA-256',buf);
   const hash=[...new Uint8Array(digest)].map(i=>i.toString(16).padStart(2,'0')).join('');
   must(hash===header.hash,'传送内容校验失败，请重新安装');
   const key=AtlasLink.raw(header.unlock);
   try{await store(buf,key)}finally{key.fill(0);buf=null;header=null}
   step=3;
   if(c.readyState==='open')c.send('stored');
   else h.fail(Error('资料已保存在手机，但未能通知 Mac。请重新打开同行。'))
  }
  c.onmessage=e=>{
   try{
    h.pulse();
    if(step===0){
     must(e.data!=='stopped','Mac 未授权本次安装，请在 Mac 上重新开始');
     must(typeof e.data==='string'&&e.data.length<300,'传送信息不完整');
     header=JSON.parse(e.data);
     must(header.v===1&&Number.isSafeInteger(header.size)&&header.size>100&&header.size<=maximum&&AtlasLink.valid(header.unlock)&&/^[a-f\d]{64}$/.test(header.hash),'请确认正在使用本机的安装二维码');
     buf=new Uint8Array(header.size);step=1;onProgress(0)
    }else if(step===1&&e.data instanceof ArrayBuffer){
     const block=new Uint8Array(e.data);
     must(block.length&&block.length<=chunkSize&&n+block.length<=buf.length,'接收的数据长度有误');
     buf.set(block,n);n+=block.length;onProgress(n/buf.length)
    }else if(step===1&&e.data==='sent'&&buf.length===n){
     accept().catch(h.fail)
    }else if(step===3&&e.data==='complete'){
     h.finish()
    }else throw Error('资料接收中断，请在 Mac 上重新安装')
   }catch(e){h.fail(e)}
  };
  c.send('ready');
 })
}
globalThis.AtlasTransfer=Object.freeze({transmit,receive});
})();
