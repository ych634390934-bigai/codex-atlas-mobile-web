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

// Only the selected photo moves. Caption, page counter and hit targets stay in the top layer.
function duoLens(stage,media,notify,slide,single){
 const points=new Map(),clip=(v,d)=>Math.max(-d,Math.min(d,v));
 let openTimer,state=null,node=null,scale=1,x=0,y=0,last=null,shift=0;
 const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
 function paint(k,u,v,animate=false,elastic=false){
  const el=media();if(!el)return;
  if(node&&node!==el)node.style.transform='';
  node=el;
  const old=scale;
  scale=Math.max(1,Math.min(4,k));
  const W=stage.clientWidth,H=stage.clientHeight;
  const ratio=el.naturalWidth/el.naturalHeight||el.width/el.height||W/H;
  const w=Math.min(W,H*ratio),h=w/ratio;
  const edge=(p,d)=>{const c=clip(p,Math.max(d,0)/2);return elastic&&scale>1?c+clip((p-c)*.15,18):c};
  x=edge(u,w*scale-W);y=edge(v,h*scale-H);
  el.style.transformOrigin='center center';
  el.style.transition=animate&&motion()?'transform 235ms cubic-bezier(.2,.76,.24,1)':'none';
  el.style.transform=scale===1?'':'translate3d('+x+'px,'+y+'px,0) scale('+scale+')';
  if((old>1)!==(scale>1)){stage.classList.toggle('duo-magnified',scale>1);notify?.(scale>1)}
 }
 const reset=(animate=false)=>{last=null;paint(1,0,0,animate)};
 const toggle=(u=0,v=0)=>{last=null;if(scale>1)reset(true);else paint(2.5,-1.5*u,-1.5*v,true)};
 function pose(){
  const [a,b=a]=points.values(),r=stage.getBoundingClientRect();
  return [(a[0]+b[0]-r.width)/2-r.left,(a[1]+b[1]-r.height)/2-r.top,Math.hypot(a[0]-b[0],a[1]-b[1])]
 }
 function begin(multi){
  const [u,v,d]=pose();
  state={u,v,d,x,y,scale,multi,dragged:false,offset:stage.scrollLeft};
  if(multi)last=null
 }
 function store(e){points.set(e.pointerId,[e.clientX,e.clientY])}
 stage.addEventListener('pointerdown',e=>{
  if(e.button||points.size>=2||!media())return;
  if(e.cancelable)e.preventDefault();
  clearTimeout(openTimer);
  if(points.size&&shift){stage.scrollLeft=state.offset;shift=0}
  store(e);stage.setPointerCapture(e.pointerId);
  begin(points.size>1)
 });
 stage.addEventListener('pointermove',e=>{
  if(!state||!points.has(e.pointerId))return;
  store(e);
  const [u,v,d]=pose(),g=state,dx=u-g.u,dy=v-g.v;
  if(d||Math.hypot(dx,dy)>5)g.dragged=true;
  if(d||g.scale>1){
   const k=d&&g.d?Math.max(1,Math.min(4,g.scale*d/g.d)):g.scale;
   paint(k,u-(g.u-g.x)*k/g.scale,v-(g.v-g.y)*k/g.scale,false,true)
  }else if(slide&&!g.multi&&g.dragged&&Math.abs(dx)>Math.abs(dy)){
   shift=dx;stage.scrollLeft=g.offset-dx
  }
 });
 function finish(e){
  if(!points.delete(e.pointerId))return;
  if(points.size){begin(true);return}
  const g=state;state=null;
  const done=e.type==='pointerup';
  if(shift){
   const delta=done&&Math.abs(shift)>Math.min(44,stage.clientWidth*.14)?-Math.sign(shift):0;
   shift=0;slide(delta,g.offset);last=null;return
  }
  if(!done||g.multi||g.dragged){
   paint(scale<1.018?1:scale,x,y,true);last=null;return
  }
  const t=performance.now();
  if(last&&t-last.t<325&&Math.hypot(g.u-last.u,g.v-last.v)<32)toggle(g.u,g.v);
  else{
   last={t,u:g.u,v:g.v};
   if(single&&scale===1)openTimer=setTimeout(()=>{last=null;single()},320)
  }
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,finish);
 stage.addEventListener('wheel',e=>{
  if(!e.ctrlKey||!media())return;
  e.preventDefault();
  const r=stage.getBoundingClientRect(),u=e.clientX-r.left-r.width/2,v=e.clientY-r.top-r.height/2;
  const k=Math.max(1,Math.min(4,scale*Math.exp(-e.deltaY*.008)));
  paint(k,u-(u-x)*k/scale,v-(v-y)*k/scale)
 },{passive:false});
 return {reset,toggle,holding:()=>!!state}
}

// The same media upgrade is applied once, even when updating an older installed edition.
function duoZoom(program,styles){
 if(program.includes('function duoLens(stage,'))return program;
 function change(first,end,next){
  const i=program.indexOf(first),j=end?program.indexOf(end,i+first.length):i+first.length;
  if(i<0||j<=i||program.lastIndexOf(first)!==i)throw Error('缩放组件不匹配 '+first.slice(0,28));
  program=program.slice(0,i)+next+program.slice(j)
 }
 const marker='function atlasFullPhoto(el,origin=el){';
 change(marker,'',duoLens.toString()+'\n'+marker);
 change(' const arrows=[...vZoom.querySelectorAll(\'[data-turn]\')];',' function focusPhoto(k){',` const arrows=[...vZoom.querySelectorAll('[data-turn]')];
 const lens=duoLens(rail,()=>rail.children[active]?.firstElementChild,magnified=>{
  rail.classList.toggle('atlas-held',magnified);
  size.setAttribute('aria-pressed',String(magnified));size.setAttribute('aria-label',magnified?'还原照片':'放大细节');
  size.innerHTML=cxI(magnified?'zoomOut':'zoomIn')
 },multi?(by,offset)=>turn(Math.round(offset/rail.clientWidth)+by):null);
 size.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();lens.toggle()});
`);
 change("if(rail.clientWidth&&!rail.classList.contains('atlas-held'))","", "if(rail.clientWidth&&!lens.holding()&&!rail.classList.contains('atlas-held'))");
 change("if(rail.classList.contains('atlas-held'))size.click();","","lens.reset();");
 change('  // Native touch scrolling and trackpad gestures'.trim(),' vZoom.showModal();','\n');
 change('touch-action:pinch-zoom pan-x pan-y;','','touch-action:pan-y;');
 for(const [first,end] of [['function plusZoom(svg,','/* Local places are shared'],['function passViewer(ov)','function ensureVoucherOverlayT559()']]){
  const i=program.indexOf(first),t=program.slice(i,program.indexOf(end,i));
  if(!t.length)throw Error('缩放边界未找到');
  const next=t.replaceAll(',1,7)',',1,4)').replaceAll(',1,8)',',1,4)').replace('1:2.7,a,b','1:2.5,a,b')
   .replace("if(e.touches.length>=2)e.preventDefault();begin","if(e.touches.length>=2&&e.cancelable)e.preventDefault();begin")
   .replace("if(hold){e.preventDefault();e.stopPropagation();drag","if(hold){if(e.cancelable)e.preventDefault();e.stopPropagation();drag");
  change(first,end,next)
 }
 change('// Handle the second finger directly','for(const root of [sc,stage]){','');
 change('for(const root of [sc,stage]){','','for(const root of [stage]){');
 change('    if(root===sc&&!dialog.open){','    if(!dialog.open)return;','');
 change("sc.addEventListener('click',e=>{const fig=e.target.closest('.vi-page');if(fig)open(fig)});",'',
  "sc.addEventListener('click',e=>{const fig=e.target.closest('.vi-page');if(fig&&e.detail===0&&!fig.classList.contains('duo-magnified'))open(fig)});");
 change("ov.dataset.open='1';cxMotion(ov,65);",'',
  `for(const fig of sc.querySelectorAll('.vi-page')){
   const img=fig.querySelector('img');img.draggable=false;
   const lens=duoLens(fig,()=>img,null,null,()=>{if(ov.dataset.open==='1'&&fig.isConnected&&!fig.hidden)fig.click()});
   fig.addEventListener('keydown',e=>{if(e.key==='0')lens.reset(true)})
  }
  ov.dataset.open='1';cxMotion(ov,65);`);
 for(let i=0;i<styles.length;i++)styles[i]=styles[i].replaceAll(' pinch-zoom','');
 styles[10]+=`
html,body{touch-action:pan-x pan-y}
#codex .v-zoom .atlas-filmstrip,#codex .v-zoom .atlas-filmstrip.atlas-held{touch-action:none;overflow:hidden;scroll-snap-type:none;scroll-behavior:auto}
#codex .v-zoom .atlas-pane img{pointer-events:none;-webkit-user-drag:none}
#codex .v-zoom .atlas-held .atlas-pane img{will-change:transform}
#codex .v-zoom:has(.atlas-filmstrip)>:is(.cx-close,.atlas-size,.atlas-photo-meta,.glow-arrow,.atlas-lightbox-title){position:fixed;z-index:6;opacity:1}
#codex .v-zoom .atlas-held~.atlas-lightbox-title{opacity:1}
#codex .v-zoom>button:is(.cx-close,.glow-arrow,.atlas-size),#codex .pass-view>.pass-back,#codex #voucher-inline-t559 .vi-bar .vi-btn,#codex #route-detail button.route-close{transform:none!important;scale:1!important;transition:opacity .13s ease!important}
#codex .v-zoom>button:is(.cx-close,.glow-arrow,.atlas-size):active,#codex .pass-view>.pass-back:active,#codex #route-detail button.route-close:active{opacity:.68}
#codex .v-zoom:has(.atlas-filmstrip)>.glow-arrow:disabled{opacity:.28}
#codex #voucher-inline-t559 .vi-scroll{overflow-x:hidden;overflow-y:auto;touch-action:pan-y}
#codex .pass-stage,#codex #voucher-inline-t559 .vi-page.duo-magnified,#codex #voucher-inline-t559 .vi-page.duo-magnified img{touch-action:none}
#codex #voucher-inline-t559 .vi-page{touch-action:pan-y;user-select:none;-webkit-user-select:none}
#codex #voucher-inline-t559 .vi-page img{pointer-events:none}
`;
 return program
}
