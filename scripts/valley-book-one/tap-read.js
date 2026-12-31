'use strict';
// Read from the existing text nodes. Never split, wrap or restyle a passage.
(()=>{
 const synth=window.speechSynthesis;
 const scope='#game,dialog.arc,#toast,.readingTip';
 const control='button,summary';
 const preset='.phrase button,.tiles button,.wordCard,.scoop,[data-g=letter]';
 let wait=0,press=null,consumed=false,last=null;
 const clean=s=>s.replace(/\s+/g,' ').trim();
 const inside=(box,x,y)=>x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom;
 synth?.getVoices();
 // One silent, optional practice opportunity at a time. Keep discoveries
 // in this page only, independently for each practice profile.
 const learners=new Map();
 const learner=()=>{
  if(!learners.has(user))learners.set(user,{seen:0,after:0});
  return learners.get(user)
 };
 let idle,vanish,tip;
 function dismiss(){
  clearTimeout(vanish);tip?.remove();tip=null
 }
 let pathTimer,guideTimer,note;
 function hideNote(){
  clearTimeout(guideTimer);
  if(!note)return;
  if(pendingCue&&note.contains(pendingCue.root))stop();
  note.remove();note=null;
  document.querySelector('.rowan')?.removeAttribute('aria-expanded')
 }
 function offer(manual=false){
  const fox=document.querySelector('.rowan');
  if(!fox?.offsetWidth||!roaming()||document.hidden||tip||note||
     document.querySelector('dialog[open],.near,.scenic,#toast:not(:empty)')||
     (!manual&&(labReader.busy()||synth?.speaking||window.getSelection()?.toString())))return;
  const c=companion(),state=learner();
  if(!manual&&(Date.now()<c.after||c.shown>=3))return;
  const [line,label,action]=nextIdea();
  note=document.createElement('aside');
  note.className='foxNote';
  note.setAttribute('aria-label','Rowan’s suggestion');
  note.innerHTML='<button class="quietClose" aria-label="Dismiss suggestion">×</button><p></p><button class="goThere"></button>';
  note.querySelector('p').textContent=line;
  const go=note.querySelector('.goThere');
  go.textContent=label+' →';
  go.onclick=()=>{hideNote();act(action)};
  note.querySelector('.quietClose').onclick=()=>{hideNote();fox.focus({preventScroll:true})};
  document.querySelector('.panorama').append(note);
  const box=fox.getBoundingClientRect(),cx=box.left+box.width/2,cy=box.top+box.height/2;
  const w=note.offsetWidth,h=note.offsetHeight;
  const obstacles=[...game.querySelectorAll('.pin,.questPin,.bus,.mini,.wildSign,.cabinPin,.bar,.lenses')].map(el=>el.getBoundingClientRect());
  const fit=x=>Math.min(innerWidth-w-10,Math.max(10,x));
  const positions=[];
  for(const x of [cx-w/2,cx-32,cx-w+32]){
   positions.push([fit(x),box.top-h-9,'above'],[fit(x),box.bottom+9,'below'])
  }
  positions.push([box.right+8,cy-h/2,'right'],[box.left-w-8,cy-h/2,'left']);
  // Find an open pocket between landmarks when the fox is near a pin.
  for(let y=70;y+h<innerHeight-64;y+=8)for(let x=8;x+w<innerWidth;x+=16)positions.push([x,y,'free']);
  const good=positions.filter(([x,y])=>x>=5&&x+w<=innerWidth-5&&y>4&&y+h<innerHeight-4&&
   ![box,...obstacles].some(b=>b.width&&x<b.right+3&&x+w>b.left-3&&y<b.bottom+3&&y+h>b.top-3));
  const best=good.find(a=>a[2]!=='free')||good.sort((a,b)=>Math.hypot(a[0]+w/2-cx,a[1]+h/2-cy)-Math.hypot(b[0]+w/2-cx,b[1]+h/2-cy))[0];
  if(!manual&&!best){hideNote();return}
  const [x,y,side]=best||[fit(cx-w/2),cy>innerHeight/2?box.top-h-9:box.bottom+9,'free'];
  if(side==='free'){
   const name=document.createElement('b');name.textContent='Rowan';
   note.append(name)
  }
  note.style.left=x+'px';note.style.top=y+'px';note.dataset.side=side;
  note.style.setProperty('--pointer',Math.max(20,Math.min(w-20,cx-x))+'px');
  fox.setAttribute('aria-expanded','true');
  if(!manual)c.shown=(c.shown||0)+1;
  c.ideas++;c.after=Date.now()+150000;
  state.quietUntil=Date.now()+60000;
  clearTimeout(idle);
  if(manual&&fox.matches(':focus-visible'))go.focus({preventScroll:true});
  const expire=()=>{
   if(note?.matches(':hover,:focus-within')||labReader.busy())guideTimer=setTimeout(expire,2000);
   else hideNote()
  };
  guideTimer=setTimeout(expire,manual?24000:13500)
 }
 document.addEventListener('rowan-guide',()=>{dismiss();offer(true)});
 function schedule(e){
  clearTimeout(pathTimer);
  if(note){
   if(e.type==='pointermove'||(e.target instanceof Node&&note.contains(e.target)&&e.key!=='Escape'))return;
   hideNote()
  }
  if(!document.hidden)pathTimer=setTimeout(()=>offer(),19000);
  clearTimeout(idle);
  if(e?.target instanceof Node&&tip?.contains(e.target)&&e?.type!=='keydown')return;
  dismiss();
  if(!document.hidden)idle=setTimeout(suggest,28000)
 }
 function suggest(){
  if(user<0||document.hidden||p.mode==='Focus'||labReader.busy()||synth?.speaking||
    !['map','missions','journal','shelf','home','scene'].includes(view)||
    document.querySelector('dialog[open],.scenic,#toast:not(:empty),.near,.caption[open]')||
    window.getSelection()?.toString())return;
  const state=learner();
  if(note||Date.now()<state.quietUntil||state.seen>=2||state.sentence&&state.word||Date.now()<state.after)return;
  tip=document.createElement('button');
  tip.className='readingTip';
  tip.textContent=state.sentence?'Hold a word to hear it on its own.':
   state.word?'Tap a sentence to hear it read aloud.':'Tap a sentence to listen. Hold a word to hear it.';
  document.body.append(tip);
  const obstacles=[...game.querySelectorAll('button,summary,p,.bottom,.bar')].map(el=>el.getBoundingClientRect());
  for(const bottom of [86,114,136,16]){
   tip.style.bottom=bottom+'px';
   const r=tip.getBoundingClientRect();
   if(r.top<12||obstacles.some(b=>b.width&&b.bottom>r.top-4&&b.top<r.bottom+4&&b.left<r.right+4&&b.right>r.left-4))continue;
   state.seen++;companion().after=Date.now()+75000;state.after=Date.now()+480000;
   vanish=setTimeout(dismiss,8500);
   return
  }
  dismiss()
 }
 for(const type of ['click','pointerdown','pointermove','keydown','scroll','visibilitychange']){
  document.addEventListener(type,schedule,true)
 }
 document.addEventListener('close',schedule,true);
 window.addEventListener('resize',schedule);
 window.addEventListener('pagehide',()=>{clearTimeout(pathTimer);clearTimeout(idle);hideNote();dismiss()});
 let pendingCue;
 function stop(){clearTimeout(wait);pendingCue?.clear();pendingCue=null;labReader.stop('tap')}
 // Range highlights don't insert nodes, change line breaks or intercept taps.
 function guide(root,raw,offset,word){
  const nodes=[],walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  let n=0,fade=0,active=-1;
  while(walker.nextNode()){
   const el=walker.currentNode;nodes.push([el,n]);n+=el.length
  }
  // Paint under the actual line boxes, including inside top-layer dialogs.
  // This remains visible when Custom Highlight or speech events are missing.
  let stroke,segments=[];
  function draw(){
   if(!root.isConnected||!segments.length){stroke?.remove();return}
   if(!stroke){
    stroke=document.createElement('div');
    stroke.className='readingTrace';stroke.setAttribute('aria-hidden','true');
    (root.closest('dialog')||document.body).append(stroke)
   }
   const rows=[];
   for(const range of segments)for(const r of range.getClientRects()){
    if(!r.width||!r.height)continue;
    const last=rows.at(-1);
    if(last&&Math.abs(last.bottom-r.bottom)<4&&r.left<=last.right+6)last.right=Math.max(last.right,r.right);
    else rows.push({left:r.left,right:r.right,bottom:r.bottom,height:r.height})
   }
   const layer=stroke.getBoundingClientRect();
   stroke.replaceChildren(...rows.map(r=>{
    const bar=document.createElement('i');
    Object.assign(bar.style,{left:r.left-layer.left-1+'px',top:r.bottom-layer.top-3+'px',width:r.right-r.left+2+'px'});
    return bar
   }))
  }
  const marks=['valleySoft','valleyWarm','valleyGlow','labpink','labgold','labglued','labending'];
  function clear(){
   clearTimeout(fade);active=-1;stroke?.remove();stroke=null;segments=[];
   document.removeEventListener('scroll',draw,true);window.removeEventListener('resize',draw);
   if(CSS.highlights)for(const key of marks)CSS.highlights.delete(key)
  }
  function select(a,b){
   const ranges=[];
   for(const [node,start] of nodes){
    const i=Math.max(0,a+offset-start),j=Math.min(node.length,b+offset-start);
    if(j<=i)continue;
    const r=new Range();r.setStart(node,i);r.setEnd(node,j);ranges.push(r)
   }
   return ranges
  }
  function light(a,b){
   if(active===a+':'+b)return;
   clear();active=a+':'+b;
   segments=select(a,b);draw();
   document.addEventListener('scroll',draw,true);window.addEventListener('resize',draw);
   if(!CSS.highlights||!window.Highlight)return;
   const groups=word?labReader.colors(raw):[];
   if(groups.length){
    let i=0;
    for(const [part,color] of groups){
     const key='lab'+color;
     const highlight=CSS.highlights.get(key)||new Highlight();
     for(const range of select(i,i+part.length))highlight.add(range);
     CSS.highlights.set(key,highlight);i+=part.length
    }
    return
   }
   const ranges=segments;
   function step(k){
    if(k)CSS.highlights.delete(marks[k-1]);
    CSS.highlights.set(marks[k],new Highlight(...ranges));
    if(k<2)fade=setTimeout(()=>step(k+1),85)
   }
   step(calm()?2:0)
  }
  const chunks=Array.from(raw.matchAll(/[^.!?;\n]+[.!?;]*[”’"]*/g)).filter(m=>m[0].trim());
  return {root,clear,show(part){light(part.a,part.b)},boundary(part,e){
   if(part.phrase||chunks.length<2||e.charIndex==null)return;
   const m=chunks.find(m=>m.index+m[0].length>e.charIndex);
   if(m)light(m.index,m.index+m[0].length)
  }}
 }
 // Supply only the text of this card. Navigation, prizes and hidden hints
 // never enter the queue. Use the same lesson player and Range cues as taps.
 window.addCardReader=(bar,root,selector)=>{
  if(!bar||bar.querySelector('.readAll'))return;
  const button=document.createElement('button');
  button.type='button';button.className='readAll';
  button.innerHTML='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg><span>Read all</span>';
  const label=button.lastElementChild;
  const warning=document.createElement('span');warning.role='status';warning.className='cardWarning';
  bar.insertBefore(button,bar.querySelector('[data-g=close]'));bar.after(warning);
  button.onclick=()=>{
   if(button.dataset.playing){stop();return}
   stop();warning.textContent='';
   const lines=[];
   for(const el of root.querySelectorAll(selector)){
    if(!el.getClientRects().length)continue;
    const raw=el.textContent.split(' · +')[0];
    const value=el.matches('.hint')?raw.slice(el.querySelector('small')?.textContent.length||0):raw;
    const text=clean(el.querySelector('br')?el.innerText:value).replaceAll(' · ','. ').replace(/(\d+)\/(\d+)/g,'$1 of $2');
    if(text)lines.push([{text,el,a:0,b:value.length,value,offset:raw.length-value.length}])
   }
   if(!lines.length)return;
   button.dataset.playing='yes';label.textContent='Stop';
   let cue;
   function clear(){
    cue?.clear();label.textContent='Read all';delete button.dataset.playing
   }
   labReader.play(lines,{owner:'tap',clear,show(part){
    if(!part.el.isConnected){stop();return}
    cue?.clear();cue=guide(part.el,part.value,part.offset,false);cue.show(part)
   },boundary(part,event){cue?.boundary(part,event)},unavailable(){
    clear();warning.textContent='Choose an English voice on this device to listen.'
   }})
  }
 };
 function read(value,origin,word=false,source=origin,at=0){
  stop();
  const text=clean(value).replace(/\bBook I\b/g,'Book one').replace(/(\d+)\/(\d+)/g,'$1 of $2');
  if(!text)return;
  const deadline=performance.now()+5000;
  const raw=source.textContent;
  let offset=raw.indexOf(value);
  if(word)offset=raw.lastIndexOf(value,at);
  if(offset<0)offset=0;
  const cue=guide(source,value,offset,word);
  let lines=[[{text,a:0,b:value.length}]];
  if(!word&&view==='read'&&source.matches('.story p')){
   const terms=Array.from(value.matchAll(/[a-z]+/gi));
   const start=[...source.parentElement.children].slice(0,[...source.parentElement.children].indexOf(source))
    .reduce((sum,el)=>sum+(el.textContent.match(/[a-z]+/gi)||[]).length,0);
   const groups=[];let count=0;
   for(const row of deckFor(current)[3]){
    const parts=[];
    for(const phrase of row){
     const i=count-start;count+=(phrase.match(/[a-z]+/gi)||[]).length;
     if(i<0||i>=terms.length)continue;
     const a=terms[i].index,b=terms[count-start]?.index??value.length;
     parts.push({text:phrase.trim(),a,b,phrase:true})
    }
    if(parts.length)groups.push(parts)
   }
   const tokens=t=>t.toLowerCase().match(/[a-z]+/g)?.join(' ');
   if(tokens(groups.flat().map(x=>x.text).join(' '))===tokens(value))lines=groups
  }
  pendingCue=cue;
  cue.show(lines[0][0]);
  function speak(){
   if(document.hidden||!origin.isConnected||source.textContent!==raw){stop();return}
   if(labReader.busy()||synth?.speaking||synth?.pending||synth&&!synth.getVoices().length){
    if(performance.now()<deadline){wait=setTimeout(speak,100);return}
    if(labReader.busy()||synth?.speaking||synth?.pending){stop();return}
   }
   labReader.play(lines,{...cue,clear(){cue.clear();if(pendingCue===cue)pendingCue=null},show(part){
    cue.show(part);
    if(user>=0&&(!source.closest('button,summary')||source.matches('.readingTip'))&&(word||/[.!?]/.test(text)))learner()[word?'word':'sentence']=true
   },owner:'tap',word,unavailable:()=>{flash('An English voice installed on this device is needed to read aloud.');wait=setTimeout(stop,1600)}})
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
  const block=el.closest('p,.cue,.readingTip')||el.closest('h1,h2,h3,small,b,em,.hint,.sub,.fragment,.tiles,.dividerLine,#toast');
  let text='',point=0;
  if(block){
   text=block.textContent;
   if(hit){
    const range=document.createRange();
    range.selectNodeContents(block);range.setEnd(node,offset);
    point=range.toString().length
   }
   if(block.querySelector('br'))text=block.innerText
  }else if(hit){
   const r=document.createRange();r.selectNodeContents(node);
   if(!Array.from(r.getClientRects()).some(b=>inside(b,x,y)))return null;
   text=node.data;point=offset
  }else if(!el.children.length)text=el.textContent;
  if(!clean(text))return null;
  return {sentence:text,word:wordAt(text,point),source:block||el,point}
 }
 function wordAt(text,point){
  for(const m of text.matchAll(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)){
   if(m.index<=point&&point<=m.index+m[0].length)return m[0]
  }
  return ''
 }
 function target(e){
  if(e.target.closest(control))return e.target.closest(scope)?e.target:null;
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
  const x=e.clientX,y=e.clientY,button=el.matches('.readingTip')?null:el.closest(control);
  const timer=setTimeout(()=>{
   if(!el.isConnected)return;
   const targetInfo=button?null:info(el,x,y);
   const value=button?label(button):targetInfo?.word;
   if(!value)return;
   consumed=true;last=null;read(value,button||el,!button,targetInfo?.source,targetInfo?.point)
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
  if(button?.matches('.readingTip')){
   const value=button.textContent;
   clearTimeout(vanish);vanish=setTimeout(dismiss,12000);
   read(value,button);return
  }
  if(button){
   if(button.matches('.readAll')&&!e.altKey){last=null;return}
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
  const word=(again||e.altKey)&&result.word;
  read(word||result.sentence,el,!!word,result.source,result.point);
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
