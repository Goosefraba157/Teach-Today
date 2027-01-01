'use strict';
// Offline embeds the documents. The private Site loads just the requested
// same-origin document after sign-in. Never send profile state in a URL.
let closeLesson=()=>{};
function lessonShell(){
 const available=homeReady();
 return '<section class="labFrame'+(available?' cottageEdition sceneBook'+current:'')+'"><div class="row"><button data-a="map">‹ Map</button><b>'+book[current].title+'</b><span id="lessonGain" role="status">Lesson stars · Valley points '+points()+'</span><button data-a="quick'+current+'">Text only</button>'+(available?'<button id="skin"></button>':'')+'</div><iframe sandbox="allow-scripts" title="Reading Lab lesson"></iframe></section>'
}
async function launchLesson(){
 const frame=$('.labFrame iframe'),i=current,profile=user,b=book[i],r=record(i);
 const channel=new MessageChannel(),port=channel.port1;
 const controller=new AbortController();
 let completed=false;
 const accept=lessonSession(r,b,port);
 if(r.checkpoint){
  const restart=document.createElement('button');
  restart.textContent='Restart';
  restart.onclick=()=>{
   if(confirm('Start this lesson over? Your saved place will be replaced. Your previous practice and rewards stay.')){
    archiveAttempt(r);save();start(i)
   }
  };
  $('.labFrame .row').append(restart)
 }
 const shell=frame.parentElement,skin=$('#skin');
 if(skin){
  let active=roaming()&&!p.classic;
  const show=()=>{
   shell.classList.toggle('byFire',active);
   skin.textContent=active?'Classic view':'Rowan view';
   port.postMessage({theme:active,calm:calm(),chapter:i})
  };
  skin.onclick=()=>{active=!active;p.classic=!active;save();show()};
  show();
  // Pass only artwork to the opaque document. Keep network access disabled inside it.
  const sheet=getComputedStyle(shell);
  for(const asset of ['folio','foxwalk','picture','buddy']){
   const url=sheet.getPropertyValue('--'+asset).trim().replace(/^url\(["']?|["']?\)$/g,'');
   fetch(url,{signal:controller.signal,credentials:'same-origin',redirect:'error'})
    .then(res=>{if(!res.ok)throw Error();return res.blob()})
    .then(blob=>{
     // Blob URLs in an opaque frame may be inaccessible even after transfer.
     // Use the same self-contained image format as the original lesson.
     const reader=new FileReader();
     reader.onload=()=>{
      if(frame.isConnected&&!controller.signal.aborted)port.postMessage({asset,src:reader.result})
     };
     reader.readAsDataURL(new Blob([blob],{type:asset==='picture'?'image/jpeg':'image/png'}))
    })
    .catch(()=>{if(!controller.signal.aborted)skin.title='Artwork unavailable. Try reopening this story.'})
  }
 }
 closeLesson=()=>{controller.abort();port.close();window.speechSynthesis?.cancel();closeLesson=()=>{}};
 port.onmessage=({data})=>{
  if(!frame.isConnected||view!=='lesson'||current!==i||user!==profile||data?.id!==b.id)return;
  const gain=$('#lessonGain');
  if(completed)return;
  if(data.event==='progress'){accept(data);return}
  if(data.event==='word'&&typeof data.word==='string'){
   if(b.local.toLowerCase().match(/[a-z]+/g).includes(data.word)){
    r.requested??=[];if(!r.requested.includes(data.word))r.requested.push(data.word);
    keepWord(data.word);
    if(p.words?.[data.word])p.words[data.word].source=i;save()
   }
   return
  }
  if(data.event==='finished'){
   completed=true;
   const before=points();
   if(!r.finishes&&r.reads)r.legacyReads=true;
   r.finishes=(r.finishes??(r.lab?1:0))+1;
   archiveAttempt(r);r.lab=true;r.open=false;r.reads++;
   if(p.assigned===i)p.assigned=null;
   save();bell(2);
   message='Lesson complete · +'+(points()-before)+' points';
   gain.textContent=message;
   $('.labFrame .row').insertAdjacentHTML('beforeend',button('collect','Collect my page','gold'));
   return
  }
  if(!['warm','check','hunt'].includes(data.event))return;
  r.steps??=[];
  if(!r.steps.includes(data.event)){
   r.steps.push(data.event);save();gain.textContent='+5 · '+points()+' valley points'
  }
 };

 let encoded;
 if(typeof offlineBooks!=='undefined')encoded=offlineBooks[b.id];
 else{
  const gain=$('#lessonGain'),old=gain.textContent;
  gain.textContent='Opening Reading Lab…';
  const timer=setTimeout(()=>controller.abort(),45000);
  try{
   const response=await fetch('mission-'+b.id+'.json',{mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
   if(!response.ok)throw Error('Unavailable');
   const payload=await response.json();
   if(payload.id!==b.id||typeof payload.body!=='string'||!payload.body.startsWith('PC'))throw Error('Invalid document');
   if(!frame.isConnected||controller.signal.aborted)return;
   encoded=payload.body;gain.textContent=old
  }catch{
   if(!frame.isConnected)return;
   gain.textContent='Could not load this lesson. Check your connection and sign-in.';
   gain.after(Object.assign(document.createElement('button'),{textContent:'Try again',onclick:()=>paint('lesson')}));
   return
  }finally{clearTimeout(timer)}
 }
 const raw=atob(encoded),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
 // Unique opaque origin, no access to parent storage. Only this frame has the
 // return port. The lesson selector is replaced by the map's four launch links.
 const doc=new TextDecoder().decode(bytes);
 frame.onload=()=>{if(frame.isConnected)frame.contentWindow.postMessage('valley-lesson','*',[channel.port2])};
 frame.srcdoc=doc.replace('<html lang=en>','<html lang=en><head><meta http-equiv="Content-Security-Policy" content="default-src data: blob: &apos;unsafe-inline&apos;; connect-src &apos;none&apos;; form-action &apos;none&apos;"></head>')+
 '<script>'+checkpointBridge.toString()+';'+installFolio.toString()+';('+lessonAdapter.toString()+')('+JSON.stringify(b.id)+','+JSON.stringify(p.readPace||'.50')+')<\/script>'
}
function lessonAdapter(id,rate){
 const select=document.getElementById('bookChoice');
 select.disabled=true;select.removeAttribute('onchange');
 document.querySelectorAll('#pace button').forEach(el=>{if(el.dataset.rate===rate)el.click()});
 window.addEventListener('message',e=>{
  if(e.source!==parent||e.data!=='valley-lesson'||!e.ports[0])return;
  const port=e.ports[0],send=event=>port.postMessage({id,event});
  port.onmessage=({data})=>{
   const root=document.documentElement;
   if(data.event==='resume'&&data.id===id&&data.version===1){checkpointBridge(port,data);return}
   if(data.asset){
    const targets={
     folio:['.firelight main>article:before,.firelight main>article:after','border-image-source'],
     foxwalk:['.firelight .rowanPaw:before','background-image'],
     picture:['.firelight .vignette','background-image'],
     buddy:['.firelight.foxReading #reader .rowanPaw:before','background-image']
    };
    if(!Object.hasOwn(targets,data.asset)||!/^data:image\/(png|jpeg);base64,/.test(data.src))return;
    const img=new Image();
    img.onload=()=>{
     // Large images exceed some browsers' custom property length limit.
     const style=document.createElement('style');
     document.head.append(style);
     const [selector,property]=targets[data.asset];
     const sheet=style.sheet;
     sheet.insertRule(selector+'{}');
     sheet.cssRules[0].style.setProperty(property,'url("'+img.src+'")');
     root.dataset[data.asset]='ready'
    };
    img.src=data.src;
    return
   }
   if(typeof data?.theme!=='boolean')return;
   root.classList.toggle('firelight',data.theme);
   root.classList.toggle('stillBook',data.calm);
   if(document.getElementById('rowanRead'))return;
   installFolio(data.chapter);
   const native=document.getElementById('narrate'),read=document.createElement('button');
   read.id='rowanRead';native.after(read);
   const sync=()=>{
    const on=native.getAttribute('aria-pressed')==='true';
    read.hidden=native.hidden;read.textContent=on?'Stop':'Read with Rowan';
    root.classList.toggle('foxReading',on)
   };
   new MutationObserver(sync).observe(native,{attributes:true,attributeFilter:['aria-pressed','hidden']});sync();
   read.onclick=()=>{
    if(native.getAttribute('aria-pressed')!=='true')document.querySelector('#readMode button[value=all]').click();
    native.click()
   }
  };
  // Use the native student-help signal. Modeled words and warm-ups
  // do not call recordHelp and never populate the word collection.
  const help=recordHelp;
  recordHelp=function(word,type){
   help(word,type);
   port.postMessage({id,event:'word',word:word.toLowerCase()})
  };
  const original=award;
  award=function(key,...rest){
   original(key,...rest);
   if(/^warm/.test(key))send('warm');
   if(/^check/.test(key))send('check');
   if(/^hunt|^extra|^allHfw/.test(key))send('hunt')
  };
  const prize=document.getElementById('prize');
  const watch=new MutationObserver(()=>{
   if(!prize.hidden&&reads>0){send('finished');watch.disconnect()}
  });
  watch.observe(prize,{attributes:true,attributeFilter:['hidden']})
 },{once:true})
}

// Serialized into the isolated lesson. All native targets retain their handlers.
function installFolio(chapter){
 const root=document.documentElement,style=document.createElement('style');
 style.textContent=`
 html:not(.firelight) :is(.folioScene,#rowanRead),#playbar #rowanRead[hidden]{display:none!important}
 .firelight body{background:transparent;color:#342619}
 .firelight main:has(article){padding:0;margin:0 auto;max-width:1500px;width:95%}
 .firelight main>header{display:none}
 .firelight main>small,.firelight main>details{display:block;width:fit-content;margin:10px auto;padding:9px 17px;color:#183930;background:#fff1cf;border-radius:14px}
 .firelight #points{position:absolute;top:5px;right:1%;font-size:14px;min-height:36px;padding:5px 12px}
 .firelight main :is(#warm,#reader,#practice){
  position:relative;isolation:isolate;overflow:clip;width:100%;max-width:none;min-height:max(710px,92dvh);margin:3.6dvh auto;
  background:transparent;box-shadow:none;border:none;padding:98px 10% 100px 53%;--spine:50%
 }
 .firelight main>article:before,.firelight main>article:after{
  content:"";position:absolute;inset:0 auto 0 0;z-index:-1;width:calc(2 * var(--spine));
  border-image-slice:260 0 fill;border-image-width:124px 0;
  clip-path:inset(0 50% 0 0);pointer-events:none
 }
 .firelight main>article:after{left:auto;right:0;width:calc(200% - 2 * var(--spine));clip-path:inset(0 0 0 50%)}
 .firelight main>article{filter:drop-shadow(0 8px 8px #1e0a07a6)}
 /* A readable sheet remains under the binding even if painting fails. */
 .firelight main :is(#warm,#reader,#practice){background:linear-gradient(100deg,#ffe9bf,#fff6df 46%,#ffebc6) center/94% calc(100% - 56px) no-repeat}
 .firelight:not([data-folio]) main :is(#warm,#reader,#practice){background:#fff1cf;border-radius:22px;box-shadow:inset 0 0 0 6px #7a4825,inset 0 0 0 9px #edbd68}
 .firelight:not([data-picture]) .vignette{visibility:hidden}
 .firelight:not([data-foxwalk]) .roam .rowanPaw{background:#164842;color:#fff4d8;border:2px solid #bc914e;border-radius:32px;height:52px;top:50%}
 .firelight:not([data-foxwalk]) .roam .rowanPaw:before{content:"Ask Rowan";display:inline;font:bold 16px Georgia}
 .firelight:not([data-foxwalk]) main .folioScene .roam{height:150px;margin-top:0}
 .firelight:not([data-picture]) .folioScene .vignette{height:80px}
 .firelight main :is(#warm,#practice)>header{color:#5e361a;gap:5px;padding-right:9%;font:600 17px Georgia}
 .firelight main :is(#warm,#practice) progress{accent-color:#156459;margin:10px auto}
 .firelight main :is(#warm,#practice) :is(h1,h2),.firelight #readerHead h1{font-family:Georgia;color:#542813}
 .firelight main :is(#warm,#practice) h1{font-size:clamp(30px,3.5vw,55px);margin:14px 0}
 .firelight #warm #cover{margin:8px auto;max-width:100%;mix-blend-mode:multiply}
 .firelight main :is(#warm,#practice) :is(#skipWarm,#exitCheck,#prior,#practiceBack),.firelight #reader :is(#readerHead,#guidebar,#playbar,#views,#panel) :is(button,select):not([aria-pressed=true]):not(.active):not(#narrate):not(#rowanRead):not(#strip button){
  background:#fff4d8;color:#52371e;border:1px solid #ba8f56;border-radius:12px
 }
 .firelight #reader #playbar :is(#rowanRead,#narrate),.firelight #reader :is(#views,#playbar) button[aria-pressed=true],.firelight #warm :is(#forward,#lesson>button:first-of-type){
  background:linear-gradient(#22655d,#093e3e);border:1px solid #ab792e;color:#fff9dc;box-shadow:0 2px 2px #49291b38
 }
 .firelight #reader #playbar #narrate[aria-pressed=true]{background:#843322}
 .firelight main #reader{--spine:61%;padding:114px 42% 125px 10.8%;min-height:max(850px,95dvh)}
 .firelight #reader #readerHead{justify-content:center;text-align:center;margin-bottom:8px}
 .firelight #readerHead h1{font-size:clamp(24px,2.4vw,38px);width:100%;margin:0}
 .firelight #reader :is(#views,#readMode,#pace,#playbar,#guidebar){background:#f5deb1;border-color:#cc9b54;border-radius:12px;flex-wrap:wrap}
 .firelight #reader #guidebar{background:#ffedc9}
 .firelight #reader #playbar{justify-content:center;gap:5px}
 .firelight #reader #playbar button,.firelight #reader #views button{padding:6px 9px;font-size:14px}
 .firelight #reader #layout{display:block;max-width:none;width:100%}
 .firelight #reader #story{background:transparent}
 .firelight #reader #panel{position:static;display:block;background:none;max-height:none;overflow:visible;padding:0;width:100%;max-width:none}
 .firelight #reader #panel strong{font:600 clamp(16px,1.6vw,26px) Georgia;color:#5c361a}
 .firelight #reader #frame{border:3px double #b37c34;background:#fff7e3;border-radius:45% 45% 16px 16px;max-width:min(100%,32dvh);overflow:hidden}
 .firelight #reader #strip{display:grid;gap:3px;max-width:360px;margin:9px auto}
 .firelight #reader #strip button{padding:0;min-width:0}
 .firelight .folioScene{position:absolute;top:105px;left:10%;width:36%;text-align:center;color:#653817}
 .firelight .folioScene h2{font:600 clamp(24px,2.8vw,42px) Georgia!important;margin:14px 0 20px!important}
 .firelight .folioScene small{display:inline-block;letter-spacing:.16em;font:bold 12px system-ui;text-transform:uppercase;color:#82471e}
 .firelight .vignette{background-position:center;background-size:cover;border-radius:50% 50% 12% 12% / 40% 40% 10% 10%;height:clamp(240px,31dvh,410px);box-shadow:0 0 0 3px #ecc775,0 0 0 5px #855226,0 10px 20px #5a2d1144;position:relative}
 .firelight #reader .folioScene{left:64%;width:27%;top:99px}
 .firelight #reader .folioScene h2{margin:6px 0 12px!important;font-size:clamp(22px,2.3vw,34px)!important}
 .firelight #reader .folioScene small{display:none}
 .firelight #reader #panel #frame{max-width:min(100%,max(168px,25dvh))}
 .firelight #reader #panel #frame img{mix-blend-mode:multiply}
 .firelight #reader #panel #strip{max-width:270px}
 .firelight #reader #panel[hidden]{display:none}
 .firelight main #practice{padding-right:8%}
 .firelight #practice :is(#activity,#pictureGrid){max-width:100%;overflow:auto}
 .firelight main #warm #lesson #cue{color:#623d24;background:none;border:0;box-shadow:none}
 .firelight .readerMenu label{color:#5d381b}
 .firelight #reader #playbar #narrate[aria-pressed=true]{background:#843322}

 .firelight #reader .folioScene:has(#panel:not([hidden])) .vignette{display:none}
 .firelight .roam{position:relative;margin:-65px auto 0;--fox:min(21vw,240px);height:var(--fox);pointer-events:none}
 .firelight #reader .roam{--fox:min(17vw,200px);margin:0 auto}
 .firelight button.rowanPaw{pointer-events:auto;position:absolute;top:0;left:0;width:var(--fox);height:var(--fox);padding:0;border:none;border-radius:45%;background:radial-gradient(ellipse 46% 7% at 50% 93%,#6b300e6b,transparent);box-shadow:none;cursor:pointer;touch-action:manipulation}
 .firelight .rowanPaw:before{content:"";display:block;width:100%;height:100%;background-position:0 100%;background-size:300% 200%;background-repeat:no-repeat;filter:drop-shadow(0 4px 3px #5d281c31)}
 .firelight .rowanPaw:hover:before{background-position:50% 100%}
 .firelight .rowanPaw.wave:before{background-position:100% 100%}
 .firelight .rowanPaw.across{left:calc(100% - var(--fox));transform:scaleX(-1)}
 .firelight:not(.stillBook) .rowanPaw{transition:left 1.35s ease-in-out}
 .firelight .rowanPaw.trot:before{animation:foxTrot .42s steps(1,end) infinite;transform:scaleX(-1)}
 .firelight.foxReading[data-buddy] #reader .rowanPaw:before{background-size:200% 200%;background-position:0 100%;animation:none}
 .firelight #reader .rowanPaw:focus-visible,.firelight .rowanPaw:focus-visible{outline:3px solid teal}
 @keyframes foxTrot{0%,50%{background-position:0 0}25%{background-position:50% 0}75%{background-position:100% 0}}
 .firelight .foxLine{display:block;font:italic 600 clamp(17px,1.6vw,24px)/1.35 Georgia;color:#6a331d;max-width:350px;margin:5px auto}
 @media(max-width:900px){
  .firelight main:has(article){width:98%}
  .firelight main :is(#warm,#practice){padding:119px 8% 124px;--spine:0%}
  .firelight main #reader{padding:119px 8% 124px;--spine:0%}
  .firelight main .folioScene,.firelight main #reader .folioScene{position:relative;inset:auto;width:100%;margin:0 auto 14px}
  .firelight .folioScene .vignette{height:180px;border-radius:100px 100px 20px 20px}
  .firelight .roam,.firelight #reader .roam{--fox:140px;margin:-74px 0 0}
  .firelight #reader .folioScene:has(#panel:not([hidden])) .roam{margin:0 auto;width:90%}
  .firelight #reader #panel{display:grid;grid-template-columns:35% 1fr;gap:6px;align-items:center}
  .firelight #reader #panel[hidden]{display:none}
  .firelight #reader #frame{grid-column:1;grid-row:1/4}
  .firelight #reader #playbar{position:static}
  .firelight #reader #panel strong{margin:auto}
  .firelight main>article:after{width:204%;right:-2%;border-image-width:116px 0;clip-path:inset(0 0 0 50%)}
  .firelight main #reader .folioScene h2{margin-top:0!important}
  .firelight #reader #panel #strip{max-width:100%;grid-template-columns:repeat(5,minmax(0,1fr))}
  .firelight #reader #panel #strip button{max-height:42px}
  .firelight main :is(#warm,#practice,#reader){padding-inline:8% 17%}
  .firelight main #reader{padding-right:17%}
  .firelight #reader #panel #frame{max-width:100%}
  .firelight #reader .folioScene:has(#panel:not([hidden])) .roam{margin-top:0}
  .firelight .folioScene h2{margin-top:6px!important}
  .firelight main #warm .folioScene small{display:none}

 }
 @media(prefers-reduced-motion:reduce){.firelight .rowanPaw{transition:none!important}.firelight .rowanPaw:before{animation:none!important}}
 `;
 document.head.append(style);
 const labels=['Blossom Tree','Whispering Fields','Pebblebrook','Lantern Woods'];
 const clues=['What might fit under a hat?','Which clues tell us how Bill feels?','Where would you hide a jar of jam?','What would you shout from the stands?'];
 for(const part of ['warm','reader','practice']){
  const host=document.getElementById(part),scene=document.createElement('aside');
  scene.className='folioScene';
  scene.innerHTML='<small>Blossom Valley · 1.'+(chapter+3)+'</small><h2>'+labels[chapter]+'</h2><div class="vignette"></div><div class="roam"><button type="button" class="rowanPaw" aria-label="Walk with Rowan"></button></div><span role="status" class="foxLine">Tap me for a clue.</span>';
  host.prepend(scene);
  const fox=scene.querySelector('button'),line=scene.querySelector('.foxLine');
  const ideas=[clues[chapter],'Try reading two words in one breath.','What picture do you see in your mind?'];
  let turn=0,timer;
  fox.onclick=()=>{
   const still=root.classList.contains('stillBook')||root.classList.contains('foxReading')||matchMedia('(prefers-reduced-motion: reduce)').matches;
   clearTimeout(timer);
   fox.classList.toggle('across');
   fox.classList.remove('wave');fox.classList.toggle('trot',!still);
   line.textContent=ideas[turn++%ideas.length];
   timer=setTimeout(()=>{fox.classList.remove('trot');fox.classList.add('wave')},still?0:1340)
  };
  if(part==='reader'){
   const panel=document.getElementById('panel'),anchor=document.createComment('Picture panel');
   panel.before(anchor);
   const place=()=>{if(root.classList.contains('firelight'))scene.querySelector('.roam').before(panel);else anchor.after(panel)};
   new MutationObserver(place).observe(root,{attributes:true,attributeFilter:['class']});place()
  }
 }
}
