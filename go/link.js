/* Session rendezvous. Only authenticated WebRTC descriptions are sent to the public broker.
 * No file, document key, URL or itinerary is accepted by the signalling interface. */
(() => {
'use strict';
const endpoint='wss://broker.emqx.io:8084/mqtt';
const utf=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const bytes=x=>new Uint8Array(x);
const cat=(...parts)=>{
 const all=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
 let i=0;for(const p of parts){all.set(p,i);i+=p.length}return all
};
function requireOK(ok,error){if(!ok)throw Error(error)}
const nonce=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const raw=s=>bytes(Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0)));
const token=()=>b64(nonce(32));
const valid=value=>typeof value==='string'&&/^[0-9A-Za-z_-]{43}$/.test(value)&&b64(raw(value))===value;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// MQTT 3.1.1, clean session, QoS 0, no retained publications.
function field(str){
 const b=utf.encode(str);return cat(bytes([b.length>>8,b.length&255]),b)
}
function frame(h,...fields){
 const body=cat(...fields);let length=body.length;
 const n=[h];
 do{const digit=length&127;length>>>=7;n.push(digit|(length?128:0))}while(length);
 return cat(bytes(n),body)
}
function connect(inbox,outbox,receive,fail){
 let ws,closed=false,connected=false,pulse,expiry,resolveStart,rejectStart,reset;
 const ready=new Promise((ok,bad)=>{resolveStart=ok;rejectStart=bad});
 function close(){
  if(closed)return;
  closed=true;clearInterval(pulse);clearTimeout(expiry);clearTimeout(reset);
  if(ws.readyState===1)ws.send(frame(224));
  if(ws.readyState<2)ws.close()
 }
 function error(reason){
  if(closed)return;
  close();if(connected)fail(reason);else rejectStart(reason)
 }
 function onpacket(h,b){
  if(h===32){
   requireOK(b.length===2&&b[0]===0&&b[1]===0,'配对服务拒绝连接');
   ws.send(frame(130,bytes([0,1]),field(inbox),bytes([0])));
  }else if(h===144){
   requireOK(!connected&&b.length===3&&b[0]===0&&b[1]===1&&b[2]===0,'无法创建临时配对');
   connected=true;clearTimeout(expiry);
   pulse=setInterval(()=>{
    if(ws.readyState!==1)return error(Error('配对服务已断开'));
    ws.send(frame(192));reset=setTimeout(()=>error(Error('配对服务未回应，请重新连接')),12000)
   },24000);
   resolveStart();
  }else if(h===208)clearTimeout(reset);
  else if(h===48&&connected){
   const n=b[0]*256+b[1];
   if(n===inbox.length&&dec.decode(b.slice(2,2+n))===inbox)receive(b.subarray(2+n))
  }
 }
 ws=new WebSocket(endpoint,'mqtt');
 ws.binaryType='arraybuffer';
 expiry=setTimeout(()=>error(Error('暂时连不上配对服务，请确认能联网')),22000);
 ws.onopen=()=>ws.send(frame(16,field('MQTT'),bytes([4,2,0,60]),field('sa'+b64(nonce(14)))));
 ws.onerror=()=>error(Error('配对服务未连接，请检查 Wi-Fi 或网络限制'));
 ws.onclose=()=>error(Error('网络中断，请重新连接'));
 let backlog=new Uint8Array();
 ws.onmessage=e=>{
  if(closed)return;
  try{
   const data=cat(backlog,bytes(e.data));let i=0;
   requireOK(data.length<131072,'配对消息超出长度');
   while(i<data.length){
    const start=i,head=data[i++];let n=0,m=1,v;
    do{
     if(i===data.length){backlog=data.slice(start);return}
     v=data[i++];n+=(v&127)*m;m*=128;
     requireOK(m<=268435456&&n<=24576,'配对消息格式异常')
    }while(v&128);
    if(i+n>data.length){backlog=data.slice(start);return}
    onpacket(head,data.subarray(i,i+n));i+=n;
   }
   backlog=bytes(0)
  }catch(e){error(e)}
 };
 return {ready,close,publish:b=>{
  requireOK(!closed&&ws.readyState===1&&connected,'配对已关闭，请重新扫码');
  requireOK(b.length<=18000,'配对消息过大');
  ws.send(frame(48,field(outbox),b))
 }};
}
const privateHost=value=>{
 if(/^[a-zA-Z\d-]{1,63}\.local\.?$/i.test(value))return true;
 if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(value))return false;
 const n=value.split('.').map(Number);
 return n.every(x=>x<=255)&&(n[0]===10||n[0]===192&&n[1]===168||n[0]===172&&n[1]>=16&&n[1]<=31||n[0]===169&&n[1]===254);
};
function localSDP(sdp){
 requireOK(typeof sdp==='string'&&sdp.length<30000&&sdp.startsWith('v=0'),'连接说明无效');
 const all=sdp.trimEnd().split(/\r?\n/);
 requireOK(all.filter(line=>line.startsWith('m=')).length===1&&all.some(line=>/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel/.test(line)),'仅接受安全数据连接');
 let count=0;
 const lines=all.filter(line=>{
  if(!line.startsWith('a=candidate:'))return true;
  const p=line.split(/\s+/);
  if(p[2].toLowerCase()!=='udp'||p[6]!=='typ'||p[7]!=='host'||!privateHost(p[4]))return false;
  count++;return true
 }).map(line=>line.startsWith('c=IN ')?'c=IN IP4 0.0.0.0':line);
 requireOK(count>0,'未发现局域网，请让两台设备连接同一 Wi-Fi 并允许访问本地网络');
 return lines.join('\r\n')+'\r\n';
}
async function describe(pc,offer,lan){
 const state=offer?await pc.createOffer():await pc.createAnswer();
 await pc.setLocalDescription(state);
 const until=Date.now()+4400;
 while(pc.iceGatheringState!=='complete'&&Date.now()<until)await wait(90);
 const local=localSDP(pc.localDescription.sdp);
 if(!offer)return local;
 requireOK(typeof lan==='string'&&privateHost(lan)&&/^[\d.]+$/.test(lan),'请将 Mac 连接到使用内网地址的 Wi-Fi');
 // The remote browser cannot always resolve the randomized mDNS labels. Only advertise this Mac's Wi-Fi address.
 return local.replace(/^(a=candidate:[^\r\n]+?\s+udp\s+\d+\s+)\S+(?=\s+\d+\s+typ host)/gim,(_,front)=>front+lan);
}
async function start({secret,host,lan,onReady,onChannel,onError,onPhase}){
 requireOK(valid(secret),'安装码无效，请用相机重新扫描');
 requireOK(typeof RTCPeerConnection==='function'&&crypto.subtle,'当前浏览器不支持安全直传');
 const material=await crypto.subtle.importKey('raw',raw(secret),'HKDF',false,['deriveBits','deriveKey']);
 const hk=purpose=>({name:'HKDF',hash:'SHA-256',salt:utf.encode('atlas-local-v1'),info:utf.encode(purpose)});
 const topic='sl1/'+b64(bytes(await crypto.subtle.deriveBits(hk('room'),material,192)))+'/';
 const getKey=side=>crypto.subtle.deriveKey(hk('signal-'+side),material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const [outkey,inkey]=await Promise.all([getKey(host?'m':'p'),getKey(host?'p':'m')]);
 const dest=topic+(host?'p':'m'),src=topic+(host?'m':'p');
 const callID=host?'':b64(nonce(18));
 let peer,broker,accepted='',closed=false,linked=false,watch,handshake;
 const finish=()=>{
  if(closed)return;
  closed=true;clearTimeout(watch);clearTimeout(handshake);broker?.close();
  if(peer)peer.close();
 };
 function problem(e){if(!closed){finish();onError(e)}}
 async function send(kind,id,sdp=''){
  if(closed||linked)return;
  requireOK(['knock','offer','answer'].includes(kind)&&/^[\w-]{24}$/.test(id),'配对会话异常');
  const data=utf.encode(JSON.stringify([kind,id,sdp]));
  const iv=nonce(12);
  const msg=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf.encode(dest)},outkey,data);
  if(!closed&&!linked)broker.publish(cat(iv,bytes(msg)));
 }
 const enter=chan=>{
  chan.binaryType='arraybuffer';
  chan.onopen=async()=>{
   if(linked||closed){chan.close();return}
   linked=true;clearTimeout(handshake);clearTimeout(watch);broker.close();
   try{await onChannel(chan,finish,problem)}catch(e){problem(e)}
  };
  chan.onerror=()=>problem(Error('手机与 Mac 的连接中断，请重新扫码'))
 };
 function makePeer(){
  clearTimeout(watch);
  peer=new RTCPeerConnection({iceServers:[],bundlePolicy:'max-bundle',iceCandidatePoolSize:0});
  peer.onconnectionstatechange=()=>{
   if(peer.connectionState==='failed')problem(Error('无法局域网直连，请让两台设备连同一个非访客 Wi-Fi，并允许本地网络'))
  };
  handshake=setTimeout(()=>problem(Error('直连超时，请检查两台设备的本地网络权限和 Wi-Fi')),36000)
 }
 let seen=0;
 async function receive(packet){
  if(closed||linked)return;
  requireOK(++seen<=12,'安装码有异常请求，请重新生成');
  requireOK(packet.length>28&&packet.length<=18000,'配对信息不完整');
  let payload;
  try{payload=await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.subarray(0,12),additionalData:utf.encode(src)},inkey,packet.subarray(12))}
  catch(e){throw Error('安装码验证失败，请重新扫码')}
  const [kind,id,sdp]=JSON.parse(dec.decode(payload));
  requireOK(typeof id==='string'&&/^[\w-]{24}$/.test(id),'安装请求格式异常');
  if(host&&kind==='knock'&&!peer){
   accepted=id;onPhase('found');
   makePeer();enter(peer.createDataChannel('local',{ordered:true}));
   await send('offer',id,await describe(peer,true,lan));
  }else if(!host&&kind==='offer'&&id===callID&&!peer){
   onPhase('found');makePeer();
   peer.ondatachannel=e=>{if(e.channel.label==='local')enter(e.channel);else problem(Error('接收通道不正确'))};
   await peer.setRemoteDescription({type:'offer',sdp:localSDP(sdp)});
   await send('answer',callID,await describe(peer,false))
  }else if(host&&kind==='answer'&&peer&&id===accepted&&peer.signalingState==='have-local-offer'){
   await peer.setRemoteDescription({type:'answer',sdp:localSDP(sdp)})
  }else throw Error('该安装码已在使用，请一次只安装一部手机')
 }
 broker=connect(src,dest,b=>receive(b).catch(problem),problem);
 try{
  await broker.ready;
  watch=setTimeout(()=>problem(Error(host?'二维码已过期，请重新生成':'没有找到这台 Mac，请用新二维码重试')),host?480000:35000);
  if(host)await onReady();else await send('knock',callID)
 }catch(e){finish();throw e}
 return finish;
}
globalThis.AtlasLink=Object.freeze({start,token,valid,raw,b64,localSDP});
})();
