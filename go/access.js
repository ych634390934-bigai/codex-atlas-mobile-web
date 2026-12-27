(() => {
'use strict';
const S=AtlasSecure;
const aad=S.text('atlas/mobile-device/2');
const deviceKey=()=>crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
async function protect(data){
 const key=await deviceKey();
 return {kind:'local',key,envelope:await S.seal(key,data,aad)}
}
async function open(access){
 S.check(access?.kind==='local','设备授权不完整');
 const key=access.key;
 S.check(key?.type==='secret'&&!key.extractable,'本机保护密钥不正确');
 return S.open(key,access.envelope,aad)
}
globalThis.AtlasAccess=Object.freeze({protect,open});
})();
