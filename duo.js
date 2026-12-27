// Identical local update for previously installed books and the offline HTML builder.
function duoBook(program,styles){
 if(program.includes('function* duoStreets('))return program;
 const replace=(from,to)=>{
  const at=program.indexOf(from);
  if(at<0||at!==program.lastIndexOf(from))throw Error('手册结构不符 · '+from.slice(0,30));
  program=program.slice(0,at)+to+program.slice(at+from.length)
 };
 // Only merge non-interactive streets with identical style. No resampling.
 const streets=`let duoJob;
const duoLayers=new Map();
function duoWarm(i){
 clearTimeout(duoJob);
 duoJob=setTimeout(()=>{
  if(!streetCache198||document.hidden||i!==current||currentPanel195())return;
  const tasks=[];
  realRoadDay198(i,tasks);
  const idle=window.requestIdleCallback||((fn)=>setTimeout(fn,32));
  function step(){
   if(i!==current||document.hidden||currentPanel195())return;
   const until=performance.now()+4;
   while(tasks.length&&performance.now()<until){
    if(duoLayers.has(tasks[0].key)||tasks[0].work.next().done)tasks.shift()
   }
   if(tasks.length)idle(step)
  }
  if(tasks.length)idle(step)
 },420)
}
function* duoStreets(base,bbox,project,key){
 let n=0;
 if(duoLayers.has(key))return duoLayers.get(key);
 const paths=[[],[]];
 for(const r of base?.roads||[]){
  if(++n%350===0)yield;
  if(inRoadBounds198(r.c,bbox))paths[+(/^(motorway|trunk|primary|secondary|tertiary)/.test(r.type))].push(roadLine198(r.c,project))
 }
 const out=[];
 for(let k=0;k<2;k++)for(let j=0;j<paths[k].length;j+=200){
  out.push('<path class="road-street198'+(k?' road-major198':'')+'" d="'+paths[k].slice(j,j+200).join('')+'"/>')
 }
 if(duoLayers.size>=7)duoLayers.delete(duoLayers.keys().next().value);
 const value=out.join('');duoLayers.set(key,value);return value
}
`;
 const marker='function realRoadPanel198(';
 replace(marker,streets+marker);
 replace('realRoadPanel198(nodes,edges,city,i,part){','realRoadPanel198(nodes,edges,city,i,part,tasks){');
 replace('function realRoadDay198(i){','function realRoadDay198(i,tasks){\nconst panel=(...args)=>realRoadPanel198(...args,tasks);');
 const panels=program.match(/const local=cities\.map\(\(city,k\)=>\{[\s\S]+?const railOverview=cross[^\n]*/)[0];
 replace(panels,panels.replaceAll('realRoadPanel198(','panel(')+'\nif(tasks)return;');
 replace('current=next;\nbar.children[current]', 'current=next;duoWarm(next);\nbar.children[current]');
 const old=program.match(/^const roads=\(base\?\.roads.*$/m);
 if(!old)throw Error('手册缺少街道图层');
 replace(old[0],`const key=i+'-'+part;
const work=duoStreets(base,bbox,project,key);
if(tasks){if(!duoLayers.has(key))tasks.push({key,work});return ''}
while(!work.next().done){}
const roads='<g data-ground="'+key+'"></g>';`);
 replace("return refineDetail195(linkPlaceHtml(raw,i),{kind:'route',id:'route-detail'});",
  `return refineDetail195(linkPlaceHtml(raw,i),{kind:'route',id:'route-detail'}).replace(/<g data-ground="([\\w-]+)"><\\/g>/g,(_,key)=>duoLayers.get(key));`);
 styles[10]+=`
#codex .cx-feed :is(.timeline,.voyage-flights) :is(.voucher-control,.resv-confirm-btn-t534,.unbooked-badge-t548){
 position:relative;isolation:isolate;display:inline-flex!important;align-items:center;justify-content:center!important;
 vertical-align:middle;min-height:38px!important;gap:5px;padding:4px 10px!important;box-sizing:border-box;line-height:1.4!important
}
#codex .cx-feed :is(.timeline,.voyage-flights) :is(.voucher-control,.resv-confirm-btn-t534,.unbooked-badge-t548)::before{
 content:"";position:absolute;inset:3px 0;z-index:-1;border-radius:11px;background:color-mix(in srgb,currentColor 14%,transparent);pointer-events:none
}
#codex .cx-feed .timeline .event-actions>.voucher-control{margin:-6px 0 -6px auto}
#codex .cx-feed .timeline .event>:is(.resv-confirm-btn-t534,.unbooked-badge-t548){
 width:fit-content!important;max-width:calc(100% - var(--rail) - var(--gutter))!important;margin:5px 0 0 calc(var(--rail) + var(--gutter))!important;text-align:start;white-space:normal;overflow-wrap:anywhere
}
#codex .cx-feed .timeline .event>.resv-confirm-btn-t534{color:var(--ok)!important}
#codex .cx-feed .timeline .event>.resv-confirm-btn-t534 svg{flex:none}
#codex .detail-body195 .hub1225 .idcard1225{padding:14px;background:var(--well);border:0;border-radius:19px;gap:6px;grid-template-columns:minmax(0,1fr)}
#codex .hub1225 .idcard1225 header{flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid var(--line)}
#codex .hub1225 .idcard1225 header b{overflow-wrap:anywhere}
#codex .hub1225 .idcard1225 .idrow1225{grid-template-columns:26% minmax(0,1fr) auto;overflow-wrap:anywhere}
`;
 return program
}

// Installed Web clients may persist CORS-enabled originals. No token, location,
// cookies or referer are passed to the image source. Android ships the full set.
function duoMedia(catalog,cache){
 const store=window.atlasStore;
 if(!store.preload||store.packed)return;
 let running=false,stop;
 const todo=Object.entries(catalog).filter(([,v])=>v[3]);
 const idle=()=>new Promise(resolve=>window.requestIdleCallback?requestIdleCallback(resolve,{timeout:800}):setTimeout(resolve,85));
 const canRun=()=>navigator.onLine&&!document.hidden&&!navigator.connection?.saveData;
 async function next(){
  if(running||!canRun())return;
  running=true;
  try{
   while(todo.length&&canRun()){
    await idle();
    if(!canRun())break;
    if(document.querySelector('[data-detail-panel],.v-zoom[open]')){await new Promise(r=>setTimeout(r,1000));continue}
    const [stamp,[url,w,h]]=todo[0],key=stamp+'.'+w+'x'+h;
    let timer,handle;
    try{
     if(await cache(key)){todo.shift();continue}
     if(!canRun())break;
     stop=new AbortController();
     timer=setTimeout(()=>stop.abort(new DOMException('大图加载超时','TimeoutError')),30000);
     const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:stop.signal,priority:'low',cache:'no-store',mode:'cors'});
     if(!res.ok)throw Error('HTTP '+res.status);
     const file=await res.blob();
     if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)||file.size>16000000)throw Error('图片格式或大小不符');
     const img=new Image();
     img.decoding='async';img.src=handle=URL.createObjectURL(file);
     await img.decode();
     if(img.naturalWidth!==w||img.naturalHeight!==h)throw Error('大图尺寸发生变化');
     await cache(key,file);
    }catch(e){
     if(e.name==='AbortError'||!canRun())break;
     console.warn('高清图未缓存',key,e.name,e.message);
     if(e.name==='QuotaExceededError')return
    }finally{clearTimeout(timer);stop=null;if(handle)URL.revokeObjectURL(handle)}
    todo.shift()
   }
  }finally{running=false}
 }
 const resume=()=>{if(canRun())next();else stop?.abort()};
 window.addEventListener('online',resume);
 window.addEventListener('offline',resume);
 document.addEventListener('visibilitychange',resume);
 setTimeout(next,2200)
}
