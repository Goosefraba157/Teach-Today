'use strict';
// Read from the existing text nodes. Never split, wrap or restyle a passage.
(()=>{
 const synth=window.speechSynthesis;
 const scope='#game,dialog.arc,#toast';
 const control='button,summary';
 const preset='.phrase button,.tiles button,.wordCard,.scoop,[data-g=letter]';
 let own=null,wait=0,press=null,consumed=false,last=null;
 const clean=s=>s.replace(/\s+/g,' ').trim();
 const inside=(box,x,y)=>x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom;
 const voices=()=>synth?.getVoices().filter(v=>v.localService&&/^en(?:-|_|$)/i.test(v.lang))||[];
 voices();
 function stop(){
  clearTimeout(wait);
  if(!own)return;
  own.onend=own.onerror=null;
  own=null;
  synth.cancel()
 }
 function read(value,origin){
  stop();
  const text=clean(value).replace(/\bBook I\b/g,'Book one').replace(/(\d+)\/(\d+)/g,'$1 of $2');
  if(!text)return;
  const deadline=performance.now()+5000;
  function speak(){
   if(document.hidden||!origin.isConnected)return;
   const available=voices();
   // Let preset voices finish. Never route text to a network voice.
   if(synth&&(synth.speaking||synth.pending||!available.length)&&performance.now()<deadline){
    wait=setTimeout(speak,120);return
   }
   const voice=available.find(v=>/^en[-_]US$/i.test(v.lang))||available[0];
   if(!voice){flash('An English voice installed on this device is needed to read aloud.');return}
   if(synth.speaking||synth.pending)return;
   const u=own=new SpeechSynthesisUtterance(text);
   u.voice=voice;u.lang=voice.lang;u.rate=.85;u.pitch=1;
   u.onend=()=>{if(own===u)own=null};
   u.onerror=e=>{
    if(own!==u)return;
    own=null;
    if(!['canceled','interrupted'].includes(e.error))flash('Read aloud unavailable. Try tapping again.')
   };
   synth.speak(u)
  }
  speak()
 }
 function caret(x,y){
  const pos=document.caretPositionFromPoint?.(x,y);
  if(pos)return [pos.offsetNode,pos.offset];
  const range=document.caretRangeFromPoint?.(x,y);
  return [range?.startContainer,range?.startOffset]
 }
 function textAt(el,x,y){
  const [node,offset]=caret(x,y);
  const hit=node?.nodeType===Node.TEXT_NODE&&el.contains(node);
  // Include inline help words in the surrounding sentence. For a mixed
  // container, limit the read to the tapped text, excluding nearby controls.
  const block=el.closest('p,h1,h2,h3,small,b,em,.hint,.sub,.cue,.fragment,.tiles,.dividerLine,#toast');
  let text='',point=0;
  if(block){
   text=block.textContent;
   if(hit){
    const range=document.createRange();
    range.selectNodeContents(block);range.setEnd(node,offset);
    point=range.toString().length
   }
   if(block.querySelector('br'))return {sentence:block.innerText,word:hit?wordAt(node.data,offset):''}
  }else if(hit){
   const r=document.createRange();r.selectNodeContents(node);
   if(!Array.from(r.getClientRects()).some(b=>inside(b,x,y)))return null;
   text=node.data;point=offset
  }else if(!el.children.length)text=el.textContent;
  if(!clean(text))return null;
  const pieces=typeof Intl.Segmenter==='function'
   ?new Intl.Segmenter('en',{granularity:'sentence'}).segment(text).containing(Math.min(point,text.length-1))?.segment
   :Array.from(text.matchAll(/[^.!?]+[.!?]*[”’"]*\s*/g)).find(m=>point<m.index+m[0].length)?.[0];
  return {sentence:pieces||text,word:wordAt(text,point)}
 }
 function wordAt(text,point){
  for(const m of text.matchAll(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)){
   if(m.index<=point&&point<=m.index+m[0].length)return m[0]
  }
  return ''
 }
 function target(e){
  const toast=document.querySelector('#toast:not(:empty)');
  if(toast&&inside(toast.getBoundingClientRect(),e.clientX,e.clientY))return toast;
  // The zoom footer is inert to keep its hidden navigation out of the tab order.
  const footer=document.querySelector('.bottom[inert]');
  if(footer&&inside(footer.getBoundingClientRect(),e.clientX,e.clientY)){
   const score=footer.querySelector('b');
   return inside(score.getBoundingClientRect(),e.clientX,e.clientY)?score:footer
  }
  return e.target.closest(scope)?e.target:null
 }
 function label(el){
  if(el.matches('.pin'))return el.getAttribute('aria-label');
  return el.innerText?.trim()||el.getAttribute('aria-label')||''
 }
 function info(el,x,y){
  if(el.matches('.bottom[inert]'))return {sentence:getComputedStyle(el,'::after').content.replace(/^"|"$/g,'')};
  if(el.matches('#toast'))return {sentence:el.innerText};
  return textAt(el,x,y)
 }
 function clearPress(){clearTimeout(press?.timer);press=null}
 document.addEventListener('pointerdown',e=>{
  clearPress();consumed=false;
  if(!e.isPrimary||e.button!==0)return;
  const el=target(e);if(!el||el.closest(preset))return;
  const x=e.clientX,y=e.clientY,button=el.closest(control);
  const timer=setTimeout(()=>{
   if(!el.isConnected)return;
   const value=button?label(button):info(el,x,y)?.word;
   if(!value)return;
   consumed=true;last=null;read(value,el)
  },480);
  press={x,y,timer}
 },true);
 document.addEventListener('pointermove',e=>{
  if(press&&Math.hypot(press.x-e.clientX,press.y-e.clientY)>10)clearPress()
 },true);
 for(const name of ['pointerup','pointercancel','scroll'])document.addEventListener(name,clearPress,true);
 document.addEventListener('contextmenu',e=>{
  if(press||consumed)e.preventDefault()
 },true);
 document.addEventListener('click',e=>{
  if(consumed&&e.detail!==0){
   consumed=false;e.preventDefault();e.stopImmediatePropagation();return
  }
  const el=target(e);if(!el)return;
  const button=el.closest(control);
  if(button){
   last=null;stop();
   if(e.altKey&&!button.matches(preset)){
    e.preventDefault();e.stopImmediatePropagation();read(label(button),button)
   }
   return
  }
  const result=info(el,e.clientX,e.clientY);
  if(!result){stop();return}
  const now=performance.now();
  const again=last?.el===el&&last.word===result.word&&now-last.time<550;
  last=again?null:{el,word:result.word,time:now};
  read(((again||e.altKey)&&result.word)||result.sentence,el);
  if(el.matches('#toast'))e.stopImmediatePropagation()
 },true);
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){clearPress();stop()}
  if(e.altKey&&e.key==='Enter'&&e.target.matches(control)&&!e.target.matches(preset)){
   e.preventDefault();read(label(e.target),e.target)
  }
 },true);
 const leave=()=>{clearPress();stop();last=null;consumed=false};
 window.addEventListener('pagehide',leave);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
})();
