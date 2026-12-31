/* Shared, strictly data-only protocol. No executable content comes from the feed. */
(() => {
  'use strict';
  const enc = new TextEncoder(), dec = new TextDecoder('utf-8', {fatal:true});
  const text = s => enc.encode(s), str = b => dec.decode(b);
  const bytes = b => b instanceof Uint8Array ? b : new Uint8Array(b);
  const join = (...parts) => {
    const chunks = parts.map(bytes);
    const dest = new Uint8Array(chunks.reduce((n,c)=>n+c.byteLength,0));
    let index=0;
    for(const c of chunks){ dest.set(c,index);index+=c.length }
    return dest;
  };
  const random = n => crypto.getRandomValues(new Uint8Array(n));
  const b64 = b => btoa(String.fromCharCode(...bytes(b)));
  const un64 = s => Uint8Array.from(atob(s), x=>x.charCodeAt(0));
  const hex = b => [...bytes(b)].map(n=>n.toString(16).padStart(2,'0')).join('');
  const digest = async b => hex(await crypto.subtle.digest('SHA-256',b));
  const code = s => s.trim().toUpperCase().replace(/[\s-]/g,'');
  const check = (ok, msg) => {if(!ok)throw new Error(msg)};
  const plain = o => o && typeof o === 'object' && !Array.isArray(o);
  const exact = (o,keys) => plain(o) && Object.keys(o).sort().join(',')===keys;
  const MAX = 64*1024*1024;
  const currentBook = new Set([
    '3267890e108d92c9ef4eeeda8f6ddfa48d15f10c8705f7379e787ee1d338eeb2',
    'dac749f69170c740ee4449373a791ec74e48f4242c5dc25bf27ef5fc2e8b9b85'
  ]);
  const validBook = new Set([
    ...currentBook,
    'a5ad5baa270d5e24f143db410be346b8c69a94cfd764183c8fae518a967e686f',
    '4d43be0f5b42c1a3b359f940fcf3a4901e4c929cd471820c9f59a3e190351bfe',
    '47f0f3e4385fd0a1c90e4302112cb159452b5c5d6e21b913ee42b4b05a372831',
    '43dda1bbbe6ec52c805ffa52cf2ab009cf53a4a08b6b98605df6899b59b214f2',
    'a7ced43e2f16aa109d9be571670dcd962acb81ad5643227be3c1205dfe0d77f7',
    '038a86dbec8c097ce2d712ad7a7744225a50f1a89c32a1bfc193fe8c526293e2',
    '2a0e1ca60308567f14e2f29ef2f8247d362703bcb9797ec119d713dc1327c1da',
    '7f8be7f1015aae11390ba7fde5c0fc5a4a1e7c5d9281670fbe6a19c1fc727192'
  ]);
  async function master(pass,salt){
    check(/^[A-Z2-9]{20}$/.test(code(pass)),'请输入完整的 20 位配对码');
    const input=await crypto.subtle.importKey('raw',text(code(pass)),'PBKDF2',false,['deriveBits']);
    return bytes(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},input,256));
  }
  const aes = raw => crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
  async function fileKey(root,salt){
    const key=await crypto.subtle.importKey('raw',root,'HKDF',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info:text('atlas/device-files/1')},
      key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function seal(key,data,aad){
    const iv=random(12);
    return join(iv,await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,data));
  }
  async function open(key,packet,aad){
    const msg=bytes(packet);check(msg.length>=28,'加密文件不完整');
    return bytes(await crypto.subtle.decrypt({name:'AES-GCM',iv:msg.subarray(0,12),additionalData:aad},key,msg.subarray(12)));
  }
  async function pack(blob,meta,pass){
    check(validBook.has(await digest(blob)),'旅行手册还未通过版本校验');
    const header=join(text('ATLAS01!'),random(16));
    const root=await master(pass,header.subarray(8)),key=await aes(root);root.fill(0);
    const m=text(JSON.stringify(meta)), n=new Uint8Array(4);
    new DataView(n.buffer).setUint32(0,m.length,true);
    return join(header,await seal(key,join(n,m,blob),header));
  }
  const kinds=['taxi','plane','bag','walk','food','camera','bed','bus','shop','home','rail','security','arrival','boarding','transfer','customs'];
  function validateMeta(meta){
    check(meta.format===1 && /^[a-f0-9]{32}$/.test(meta.group) && un64(meta.readKey).length===32 &&
      meta.sign?.kty==='EC' && meta.sign.crv==='P-256' && !meta.sign.d,'旅行包身份信息有误');
    check(Array.isArray(meta.events)&&meta.events.length>0&&meta.events.length<=500,'日程数量有误');
    let previous=0;
    for(const e of meta.events){
      check(Number.isSafeInteger(e.day)&&e.day>=0&&e.day<60&&Number.isSafeInteger(e.slot)&&e.slot>=0&&
        e.id===e.day+'-'+e.slot && kinds.includes(e.kind) && typeof e.title==='string' && e.title.length<300 &&
        /^\d{4}-\d\d-\d\d$/.test(e.date)&&/^\d\d:\d\d$/.test(e.time) &&
        Number.isSafeInteger(e.utc)&&e.utc>previous&&e.utc<4102444800000,'本地日程顺序有误');
      previous=e.utc
    }
  }
  async function unpack(input,root){
    const b=bytes(input);
    check(b.length<MAX&&b.length>70&&str(b.subarray(0,8))==='ATLAS01!','请使用 .atlas 私人旅行包');
    const plainBytes=await open(await aes(root),b.subarray(24),b.subarray(0,24));
    const n=new DataView(plainBytes.buffer,plainBytes.byteOffset).getUint32(0,true);
    check(n>0&&n<524288&&n+4<plainBytes.length,'旅行包头部损坏');
    const meta=JSON.parse(str(plainBytes.subarray(4,n+4)));
    validateMeta(meta);
    const book=plainBytes.subarray(n+4);
    const fingerprint=await digest(book);
    check(validBook.has(fingerprint),'旅行手册签名不匹配，已停止打开');
    return {meta,book,current:currentBook.has(fingerprint)};
  }
  function validateFeed(obj,meta){
    check(exact(obj,'events,group,issued,revision')&&obj.group===meta.group&&Number.isSafeInteger(obj.revision)&&obj.revision>0&&
      Number.isSafeInteger(obj.issued)&&obj.issued>0,'行程版本或身份不匹配');
    check(Array.isArray(obj.events)&&obj.events.length===meta.events.length,'新版日程项目不完整');
    let previous=0;
    return obj.events.map((e,i)=>{
      const source=meta.events[i];
      check(exact(e,'id,note,time')&&e.id===source.id&&typeof e.note==='string'&&e.note.length<=120&&
        !/[<>\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/u.test(e.note),
        '行程内容不符合格式');
      check(typeof e.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time),'行程时间无效');
      check(!source.fixed||e.time===source.time,'已订项目和关键时限不可通过推送更改');
      const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
      const utc=source.utc+60000*(minutes(e.time)-minutes(source.time));
      check(utc>previous,'时间顺序与原行程冲突');
      previous=utc;
      return {...source,utc,time:e.time,note:e.note,original:source.time};
    });
  }
  function periods(rows){
    return rows.map((e,i)=>{
      const next=rows[i+1];
      const end=Math.min(next?.utc??Infinity,e.until||e.utc+((!next||next.date!==e.date&&e.kind!=='plane')?90:240)*60000);
      return {...e,end};
    });
  }
  function nowPair(rows,now=Date.now()){
    return {current:rows.find(e=>e.utc<=now&&now<e.end),next:rows.find(e=>e.utc>now)};
  }
  async function makeUpdate(obj,meta,privateKey){
    validateFeed(obj,meta);
    const header=text('ATUPD01!'),payload=text(JSON.stringify(obj));
    const body=join(header,await seal(await aes(un64(meta.readKey)),payload,join(header,text(meta.group))));
    const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,body);
    return join(body,signature);
  }
  async function readUpdate(input,meta){
    const b=bytes(input);
    check(b.length>=100&&b.length<=131072&&str(b.subarray(0,8))==='ATUPD01!','更新包不完整');
    const pub=await crypto.subtle.importKey('jwk',meta.sign,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    check(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pub,b.subarray(-64),b.subarray(0,-64)),'更新签名不符，已拒绝');
    const data=await open(await aes(un64(meta.readKey)),b.subarray(8,-64),join(b.subarray(0,8),text(meta.group)));
    const obj=JSON.parse(str(data));
    return {revision:obj.revision,issued:obj.issued,events:periods(validateFeed(obj,meta))};
  }
  globalThis.AtlasSecure=Object.freeze({text,str,bytes,random,b64,un64,hex,digest,check,code,master,fileKey,seal,open,pack,unpack,
    validateMeta,validateFeed,periods,nowPair,makeUpdate,readUpdate,MAX,kinds});
})();
