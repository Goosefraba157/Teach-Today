'use strict';
// The illustrated field notes unlock independently, in any reading order.
const seasons=[
 ['A bloom of gold','Four tracks run up the branch. Three belong to a fox. Who left the tiny last one?','A petal lifts. There is a gold thread underneath.','bloom',31,19,37,17],
 ['The messenger','A bluebird lands on the fence. What is caught in its beak?','It drops a gold thread. One end is wet with river water.','thread',39,65,36,75],
 ['The red seal','A boat slips under the bridge. Its seal is still warm. What is inside?','A scrap of paper says, “Light the last lamp.”','seal',45,78,47,69],
 ['The last lamp','The lights at the park go out. One small lamp stays lit. What is on the glass?','A shell. In its light, a fifth set of tracks leads out to sea.','shell',92,25,67,21]
];
const totems=[
 '<g fill="#ffbd21" stroke="#fff2a7" stroke-width="1.4">'+Array.from({length:6},(_,j)=>'<ellipse cx="24" cy="13" rx="7" ry="11" transform="rotate('+60*j+' 24 24)"/>').join('')+'<circle cx="24" cy="24" r="6" fill="#b85d13"/></g>',
 '<path d="M4 39L17 22Q21 5 34 11Q42 14 38 24Q34 40 16 33Z" fill="#fbf5db"/><path fill="#217bc0" d="M1 42L21 17Q29 3 39 15L39 19Q32 16 29 24Q24 33 14 34Z"/><path d="M9 32Q28 3 28 22Q26 31 9 32" fill="#64ceff"/><circle cx="34" cy="15" r="2"/><path d="M38 16L47 20L38 21Z" fill="#ffb31b"/>',
 '<path d="M1 21L12 37H36L47 21L24 28Z" fill="#fff7de"/><path d="M12 24L24 7L35 25L24 28Z" fill="#fffef5"/><path d="M24 7V28L35 25Z" fill="#eca757"/><circle cx="24" cy="29" r="4" fill="#b33116"/>',
 '<path d="M19 9Q24 -5 29 9M24 36V47" stroke="#643018" stroke-width="3" fill="none"/><path d="M7 13L24 5L41 13L35 38L24 43L13 38Z" fill="#8b3910"/><path d="M12 15H36L32 35H16Z" fill="#ffb328"/><ellipse cx="24" cy="25" rx="6" ry="10" fill="#fffbd2"/>'
];
function changes(){
 return seasons.map(([title,,,,x,y,u,v],i)=>record(i).reads?
 '<button class="wildSign sign'+i+(p.notes?.includes(i)?' visited':'')+'" aria-label="'+title+'" data-a="nature'+i+'" style="--x:'+x+'%;--y:'+y+'%;--u:'+u+'%;--v:'+v+'%"><svg viewBox="0 0 48 48" aria-hidden="true">'+totems[i]+'</svg></button>':'').join('')
}
const fieldArt=i=>'<div class="fieldArt" role="img" aria-label="'+seasons[i][0]+'" style="--crop:'+['0 0','100% 0','0 100%','100% 100%'][i]+'"></div>';
function naturePage(){
 const i=current,[title,clue,answer,word]=seasons[i],known=p.notes?.includes(i);
 return page('<div class="fieldSplit">'+fieldArt(i)+'<section class="stack"><small>'+pinNames[i]+' · Field note</small><h1>'+title+'</h1><p>'+clue+'</p>'+
 (known?'<p>'+answer+'</p>'+button('keep'+i,wordLabel(word),'light'):button('uncover'+i,['Follow the tracks','Call the bird','Open the seal','Turn the lamp'][i],'gold'))+
 '<div class="row">'+button('pocket','My words')+button('map','Map','light')+'</div></section></div>')
}
const wordLabel=w=>p.words?.[w]?'Practice “'+w+'”':'Collect “'+w+'”';
function keepWord(w){
 if(!/^[a-z]{2,20}$/.test(w)||Object.hasOwn(Object.prototype,w))return;
 p.words??={};p.words[w]??={tries:0,easy:false};save()
}
function pocket(){
 const entries=Object.entries(p.words||{}).filter(([w])=>/^[a-z]{2,20}$/.test(w));
 const ready=entries.filter(([,r])=>r.easy).length;
 const list=entries.map(([w,r],i)=>({w,r,i})).sort((a,b)=>Number(a.r.easy)-Number(b.r.easy)||a.r.tries-b.r.tries);
 return page('<small>Field journal · My words</small><h1>My word collection</h1><p>'+(list.length?ready+' of '+list.length+' feel easier. Try one aloud before you listen.':'Collect a word from a clue or try a story word below.')+'</p><div class="wordShelf">'+list.map(({w,r,i})=>button('review'+i,w+'<small>'+r.tries+' turns · '+(r.easy?'Feels easier':r.tries?'Try again':'New')+'</small>','light')).join('')+'</div><h3>Story words</h3><div class="row">'+book.map((b,i)=>button('saveWord'+i,b.word)).join('')+'</div>'+button('map','Back to map'))
}
let reviewing='',echoIndex=0;
function wordPractice(){
 const r=p.words[reviewing];
 const scene=seasons.findIndex(row=>row[3]===reviewing);
 const i=book.findIndex((b,j)=>deckFor(j).slice(0,3).flat().some(w=>w.toLowerCase()===reviewing));
 const art=scene>=0?fieldArt(scene):'<div class="wordScene" role="img" aria-label="Story location" style="--crop:'+cropCoda(Math.max(0,i))+'"></div>';
 const groups=labReader.colors(reviewing);
 const tiles=groups.map(([part,color])=>'<span class="soundBit '+color+'">'+part+'</span>').join('');
 return page('<div class="fieldSplit reviewWord">'+art+'<section class="stack"><small>My words · '+r.tries+' turns'+(r.source!=null?' · 1.'+(r.source+3)+' '+skills[r.source]:'')+'</small><h1 class="echoText">'+(tiles||reviewing)+'</h1><p id="wordTip" role="status">Read the word aloud. Hear Rowan say it, then try it again.</p>'+button('hearWord','Hear “'+reviewing+'”','gold')+'<h3>How did it feel?</h3><div class="row">'+button('againWord','Practice later','light')+button('easyWord','Feels easier')+'</div>'+button('pocket','All words','light')+'</section></div>')
}
function echoPage(){
 const lines=deckFor(current)[3],line=lines[echoIndex];
 return page('<small>'+book[current].title+' · Echo reading · '+(echoIndex+1)+' / '+lines.length+'</small><h1>Read with Rowan</h1><div class="echoText">'+line.map(t=>'<span>'+t.trim()+'</span>').join(' ')+'</div><p id="turnHint" role="status">Listen first. Then it’s your turn.</p><div class="row">'+button('modelEcho','Hear Rowan first','gold')+button('nextEcho',echoIndex===lines.length-1?'Finish':'Next line')+'</div><div class="row">'+button('start'+current,localEdition?'Main mission':'Read sample')+button('map','Map','light')+'</div>')
}
function modelEcho(){
 const go=$('[data-a=modelEcho]'),hint=$('#turnHint'),spans=[...document.querySelectorAll('.echoText span')];
 if(labReader.busy()){labReader.stop();return}
 go.textContent='Stop';hint.textContent='Rowan’s turn';
 const unlight=()=>spans.forEach(el=>el.classList.remove('echoNow'));
 labReader.play([spans.map(el=>({el,text:el.textContent}))],{owner:go,show({el}){unlight();el.classList.add('echoNow')},clear(){
  unlight();go.textContent='Listen again';hint.textContent='Your turn. Take your time.'
 },unavailable(){go.textContent='Listen';hint.textContent='Choose an English voice on this device to listen.'}})
}
function livingAction(a,n){
 if(a.startsWith('nature')&&record(n).reads){current=n;paint('nature');return true}
 if(a.startsWith('uncover')&&view==='nature'){
  p.notes??=[];if(!p.notes.includes(n))p.notes.push(n);save();bell(1);paint('nature');return true
 }
 if(a.startsWith('echo')){current=n;echoIndex=0;paint('echo');return true}
 if(a==='modelEcho'){modelEcho();return true}
 if(a==='nextEcho'){
  if(++echoIndex===deckFor(current)[3].length){place=current;paint('scene')}else paint('echo');
  return true
 }
 if(a.startsWith('sideQuest')){current=n;paint('asideStory');return true}
 if(a.startsWith('keep')||a.startsWith('saveWord')){
  reviewing=a.startsWith('keep')?seasons[n][3]:book[n].word.toLowerCase();keepWord(reviewing);paint('wordPractice');return true
 }
 if(a.startsWith('review')){
  reviewing=Object.keys(p.words).filter(w=>/^[a-z]{2,20}$/.test(w))[Number(a.slice(6))];paint('wordPractice');return true
 }
 if(a==='hearWord'){
  const btn=$('[data-a=hearWord]'),tip=$('#wordTip'),word=$('.reviewWord h1');
  if(btn.dataset.active){labReader.stop();return true}
  labReader.play([[{text:reviewing}]],{owner:game,word:true,show(){
   tip.textContent='Listen to Rowan.';btn.dataset.active='1';btn.textContent='Stop';word.classList.add('echoNow')
  },clear(){
   word.classList.remove('echoNow');delete btn.dataset.active;btn.textContent='Hear it again';tip.textContent='Your turn. Say “'+reviewing+'” aloud.'
  },unavailable:()=>{tip.textContent='Choose an English voice on this device or read with a partner.'}});return true
 }
 if(a==='easyWord'||a==='againWord'){
  const r=p.words[reviewing];r.tries++;r.easy=a==='easyWord';save();paint('pocket');return true
 }
 if(a==='ambience'){p.ambience=!p.ambience;save();paint('options');return true}
 return false
}
// Restrict the optional nature sounds to exploration. One filtered air/water
// bed and occasional short bird calls share the existing effects context.
let hush=()=>{};
function atmosphere(){
 hush();hush=()=>{};
 if(!p.ambience||document.hidden||p.mode==='Focus'||!['map','home','scene','nature'].includes(view)||$('.near,dialog[open]'))return;
 try{
  ac??=new (window.AudioContext||window.webkitAudioContext)();ac.resume();
  const t=ac.currentTime,g=ac.createGain(),air=ac.createBufferSource(),tone=ac.createBiquadFilter();
  const water=view==='nature'?current===2:view==='scene'?[2,6].includes(place):false;
  const buf=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate),data=buf.getChannelData(0);
  for(let j=0;j<data.length;j++)data[j]=Math.random()*2-1;
  air.buffer=buf;air.loop=true;tone.type='lowpass';tone.frequency.value=water?1700:530;
  g.gain.value=0;g.gain.linearRampToValueAtTime(water ? .065 : .039,t+1.1);
  air.connect(tone);tone.connect(g);g.connect(ac.destination);air.start();
  const breeze=ac.createOscillator(),depth=ac.createGain();
  breeze.frequency.value=.13;depth.gain.value=water?270:190;breeze.connect(depth);depth.connect(tone.frequency);breeze.start();
  let timer;
  function call(){
   if(!labReader.busy()&&!p.night){
    const bird=ac.createOscillator(),v=ac.createGain(),now=ac.currentTime;
    const hz=1650+Math.random()*460;
    bird.frequency.setValueAtTime(hz,now);bird.frequency.exponentialRampToValueAtTime(hz*1.45,now+.15);bird.frequency.linearRampToValueAtTime(hz,now+.22);
    v.gain.value=0;v.gain.linearRampToValueAtTime(.19,now+.05);v.gain.exponentialRampToValueAtTime(.001,now+.23);
    bird.connect(v);v.connect(g);bird.start();bird.stop(now+.25)
   }
   timer=setTimeout(call,8000+Math.random()*10000)
  }
  timer=setTimeout(call,2200);
  hush=()=>{clearTimeout(timer);g.gain.cancelScheduledValues(ac.currentTime);g.gain.setTargetAtTime(0,ac.currentTime,.035);air.stop(ac.currentTime+.2);breeze.stop(ac.currentTime+.2);air.onended=()=>g.disconnect()}
 }catch{flash('Valley sounds unavailable on this device.')}
}
document.addEventListener('visibilitychange',atmosphere);
window.addEventListener('pagehide',()=>hush());
document.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))atmosphere()},true);
