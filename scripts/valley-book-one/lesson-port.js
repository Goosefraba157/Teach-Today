'use strict';
// Offline embeds the documents. The private Site loads just the requested
// same-origin document after sign-in. Never send profile state in a URL.
let closeLesson=()=>{};
function lessonShell(){
 const available=homeReady();
 return '<section class="labFrame'+(available?' cottageEdition':'')+'"><div class="row">'+(available?'<span class="bookFox" aria-hidden="true"></span>':'')+'<button data-a="map">‹ Map</button><b>'+book[current].title+'</b><span id="lessonGain" role="status">Lesson stars · Valley points '+points()+'</span><button data-a="quick'+current+'">Text only</button>'+(available?'<button id="skin"></button>':'')+'</div><iframe sandbox="allow-scripts" title="Reading Lab lesson"></iframe></section>'
}
async function launchLesson(){
 const frame=$('.labFrame iframe'),i=current,profile=user,b=book[i],r=record(i);
 const channel=new MessageChannel(),port=channel.port1;
 const controller=new AbortController();
 let completed=false;
 const shell=frame.parentElement,skin=$('#skin');
 if(skin){
  let active=roaming()&&!p.classic;
  const show=()=>{
   shell.classList.toggle('byFire',active);
   skin.textContent=active?'Classic view':'Rowan view';
   port.postMessage({theme:active})
  };
  skin.onclick=()=>{active=!active;p.classic=!active;save();show()};
  show();
  const fox=shell.querySelector('.bookFox');
  let timer;
  function peek(){
   timer=setTimeout(()=>{
    if(active&&!calm()&&!document.hidden&&!fox.classList.contains('reading')){
     fox.classList.add('duck');
     timer=setTimeout(()=>{
      fox.classList.toggle('right');fox.classList.remove('duck');peek()
     },520)
    }else peek()
   },18000+Math.random()*24000)
  }
  peek();controller.signal.addEventListener('abort',()=>clearTimeout(timer))
 }
 closeLesson=()=>{controller.abort();port.close();window.speechSynthesis?.cancel();closeLesson=()=>{}};
 port.onmessage=({data})=>{
  if(!frame.isConnected||view!=='lesson'||current!==i||user!==profile||data?.id!==b.id)return;
  const gain=$('#lessonGain');
  if(skin&&['reading','quiet'].includes(data.event)){
   shell.querySelector('.bookFox').classList.toggle('reading',data.event==='reading');return
  }
  if(completed)return;
  if(data.event==='word'&&typeof data.word==='string'){
   if(b.local.toLowerCase().match(/[a-z]+/g).includes(data.word))keepWord(data.word);
   return
  }
  if(data.event==='finished'){
   completed=true;
   const before=points();
   r.lab=true;r.open=false;r.reads++;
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
 '<script>('+lessonAdapter.toString()+')('+JSON.stringify(b.id)+','+JSON.stringify(p.readPace||'.50')+')<\/script>'
}
function lessonAdapter(id,rate){
 const select=document.getElementById('bookChoice');
 select.disabled=true;select.removeAttribute('onchange');
 document.querySelectorAll('#pace button').forEach(el=>{if(el.dataset.rate===rate)el.click()});
 window.addEventListener('message',e=>{
  if(e.source!==parent||e.data!=='valley-lesson'||!e.ports[0])return;
  const port=e.ports[0],send=event=>port.postMessage({id,event});
  port.onmessage=({data})=>{
   if(typeof data?.theme!=='boolean')return;
   document.documentElement.classList.toggle('firelight',data.theme);
   if(document.getElementById('rowanRead'))return;
   const style=document.createElement('style');
   style.textContent=`
    .firelight body{background:radial-gradient(ellipse at 60% 0%,#a96935,#173c41 65%,#0b242e)}
    .firelight #reader{background:linear-gradient(110deg,#fff6de,#fffdf6 55%,#fff1ca);border:2px solid #dca75e;box-shadow:0 0 0 3px #60361e,0 4px 22px #0006}
    .firelight #readerHead h1{color:#693815;font-family:Georgia,serif}
    .firelight #playbar{background:#f7e6c4;border-radius:14px}
    html:not(.firelight) #rowanRead,#playbar #rowanRead[hidden]{display:none}
    .firelight #reader #playbar #rowanRead{color:white;background:#164842;border:1px solid #b76b2a}
   `;
   document.head.append(style);
   const native=document.getElementById('narrate'),read=document.createElement('button');
   read.id='rowanRead';native.after(read);
   const sync=()=>{
    const on=native.getAttribute('aria-pressed')==='true';
    read.hidden=native.hidden;read.textContent=on?'Stop':'Read with Rowan';
    send(on?'reading':'quiet')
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
