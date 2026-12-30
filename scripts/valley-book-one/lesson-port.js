'use strict';
// The standalone build supplies four reviewed documents. The hosted preview
// has neither lesson payloads nor a network route to the private originals.
let closeLesson=()=>{};
function lessonShell(){
 return '<section class="labFrame"><div class="row"><button data-a="map">‹ Map</button><b>'+book[current].title+'</b><span id="lessonGain" role="status">Lesson stars · Valley points '+points()+'</span><button data-a="quick'+current+'">Text only</button></div><iframe sandbox="allow-scripts" title="Reading Lab lesson"></iframe></section>'
}
function launchLesson(){
 const frame=$('.labFrame iframe'),i=current,profile=user,b=book[i],r=record(i);
 const channel=new MessageChannel(),port=channel.port1;
 let completed=false;
 closeLesson=()=>{port.close();window.speechSynthesis?.cancel();closeLesson=()=>{}};
 port.onmessage=({data})=>{
  if(!frame.isConnected||view!=='lesson'||current!==i||user!==profile||completed||data?.id!==b.id)return;
  const gain=$('#lessonGain');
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
 frame.onload=()=>{if(frame.isConnected)frame.contentWindow.postMessage('valley-lesson','*',[channel.port2])};
 const raw=atob(offlineBooks[b.id]),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
 // Unique opaque origin, no access to parent storage. Only this frame has the
 // return port. The lesson selector is replaced by the map's four launch links.
 const doc=new TextDecoder().decode(bytes);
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
