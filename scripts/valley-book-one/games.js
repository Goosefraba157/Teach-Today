'use strict';
const wildNames=['Windmill echoes','Orchard pairs','River crossing','Sun dial'];
const storyNames=['Sound sprint','Tricky words','Extra words','Scoop and read','Missing sound','Find the scoops'];
const sampleDecks=[
 ['A hat fell|on the mat. A cat sat|on it. Kit ran in|and got|the hat. A brass key|fell out. The cat|had kept it|safe.','a and the','key out safe','fell brass kept'],
 ['Ben ran|up the hill. He fell|and cut his lip. A pal got|a cloth|for Ben. Ben sat|on a log. His pal sat|with him|until dusk.','he his for','until dusk','a and'],
 ['Pam set|a pot of jam|on the deck. A bug got stuck|in a drop|of jam. Pam slid a twig|under the bug. It got a grip|and flew off.','of the and','under flew','a'],
 ['Nick got|a hit. The ball shot|past the bag. Nick ran home. His fans|held up red caps. The red caps|shot up|in the air.','the his','home air','a']
];
function deckFor(i){
 const [text,h,e,f]=sampleDecks[i];
 const d=book[i].deck||{phrases:[text],hfw:h.split(' '),extra:e.split(' '),familiar:f.split(' ')};
 const skip=new Set([...d.hfw,...d.extra,...d.familiar]);
 const words=new Map();
 for(const word of d.phrases.join(' ').match(/[a-z]+/gi)){
  const w=word.toLowerCase();
  if(!skip.has(w))words.set(w,/^(pam|tim|bill|dad|nick|liz|kit|ben)$/.test(w)?word:w)
 }
 const lines=d.phrases.flatMap(t=>t.split(/(?<=[.!?]) (?=[A-Z])/).map(line=>line.split('|')));
 return [[...words.values()],d.hfw,d.extra,lines]
}
function splitCard(word,i){
 const w=word.toLowerCase(),suffix=i===3?({fans:'s',gets:'s',misses:'es',hits:'s',runs:'s',tips:'s',caps:'s'})[w]||'':'';
 const stem=w.slice(0,w.length-suffix.length);
 const parts=stem.match([/wh|ch|th|ck|./g,/all|wh|ch|th|ck|ll|ff|./g,/all|am$|an$|sh|wh|ch|th|ck|ll|ff|./g,/all|am$|an$|qu|sh|wh|ch|th|ck|ll|ff|ss|./g][i]);
 return {parts,suffix}
}
function shuffled(list){
 const a=list.slice();
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
// Exploration stamps are cosmetic. Never update reading records, scores or assistance.
const fragments=[
 'A tiny map is sewn inside the hat. A gold thread runs from the tree to the fallen log.',
 'Beneath the log, a brass token reads “One jar, paid in advance.” The date is tomorrow.',
 'The jar holds a folded ticket. Seat 8, behind home plate. The ink smells of salt.',
 'Under seat 8 is a photograph of the valley. In the picture, the windmill has five sails.',
 'When the fifth sail casts a shadow, it points to a pear tree.',
 'A pear drops into your hand. Inside is a dry pebble that sounds like a waterfall.',
 'On the other side of the water, a shadow is drawing a circle in the mist.',
 'The last stone clicks. A note slides out. “I have your map. How did you get mine?”'
];
const gameBuffers=new Map();
function playValley(action,index){
 $('.peek')?.stopQuestion?.();
 const story=action.startsWith('games'),deck=story?deckFor(index):null;
 const stampKey=j=>(story?index+'-':'place-')+j;
 const stamped=j=>p.stamps?.includes(stampKey(j));
 const dialog=document.createElement('dialog');
 dialog.className='arc';dialog.setAttribute('aria-label',story?book[index].title+' games':'Valley games');
 document.body.append(dialog);
 const get=s=>dialog.querySelector(s),all=s=>[...dialog.querySelectorAll(s)];
 let token=0,audioNode,utterance,mode,round,items,pace=1,paused=false;
 const synth=window.speechSynthesis;
 function cancel(){
  token++;
  if(audioNode){audioNode.stop();audioNode=null}
  if(utterance){synth.cancel();utterance=null}
 }
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const tell=t=>{get('.cue').textContent=t};
 async function say(text,id,rate=.85){
  if(id!==token)return;
  const v=synth?.getVoices().find(v=>v.localService&&/^en\b/.test(v.lang));
  if(!v){tell('Read aloud with your partner · No local English voice');return delay(850)}
  await new Promise(resolve=>{
   const u=utterance=new SpeechSynthesisUtterance(text);
   u.voice=v;u.rate=rate;u.lang=v.lang;
   const timer=setTimeout(()=>{if(id===token&&utterance===u)synth.cancel();resolve()},9000);
   u.onend=u.onerror=()=>{clearTimeout(timer);if(utterance===u)utterance=null;resolve()};
   synth.speak(u)
  })
 }
 async function clip(part,id){
  const k=/^(ll|ff|ss)$/.test(part)?part[0]:part;
  try{
   ac??=new (window.AudioContext||window.webkitAudioContext)();
   await ac.resume();
   if(!gameBuffers.has(k))gameBuffers.set(k,ac.decodeAudioData(Uint8Array.from(atob(previewClips[k]),c=>c.charCodeAt(0)).buffer));
   const buffer=await gameBuffers.get(k);
   if(id!==token)return;
   await new Promise(resolve=>{
    const node=audioNode=ac.createBufferSource();node.buffer=buffer;node.connect(ac.destination);
    node.onended=()=>{if(audioNode===node)audioNode=null;resolve()};node.start()
   })
  }catch{if(id===token)tell('Sound unavailable · Try blending the cards aloud');await delay(400)}
 }
 function layout(title,body,help=''){
  dialog.innerHTML='<div class="arcSky" style="--scene:'+ (story?'url(stories.jpg)':index===4?'var(--room)':'var(--land)')+';--view:'+ (story?['0 0','100% 0','0 100%','100% 100%'][index]:'center')+'"><button data-g="close">Close</button><small>'+(story?book[index].title:'Blossom Valley')+'</small><h2>'+title+'</h2></div><div class="arcBody">'+body+'<p class="cue" role="status">'+help+'</p></div>';
  if(mode!=null)get('.arcSky').insertAdjacentHTML('afterbegin','<button data-g="menu">‹ Games</button>');
  dialog.scrollTop=0
 }
 const btn=(key,label,cls='')=>'<button class="'+cls+'" data-g="'+key+'">'+label+'</button>';
 function menu(){
  cancel();mode=null;
  const names=story?storyNames:wildNames;
  const notes=story?[deck[0].length+' words · Tap and blend',deck[1].length+' instant words',deck[2].length+' story words',deck[3].length+' sentences · Follow the curves','Fill the empty sound card','Choose the phrase breaks']:['Repeat the lantern pattern','Match the hidden harvest','Step on stones from low to high','Complete the petal pattern'];
  layout(story?'Story games':'Valley games','<div class="gameGrid">'+names.map((name,j)=>btn('play'+j,'<span class="badgeArt" style="--spot:'+['0 0','100% 0','0 100%','100% 100%','0 0','100% 100%'][j]+'"></span><span>'+name+(stamped(j)?' ✓':'')+'<em>'+(story?'':pinNames[j+4]+' · ')+notes[j]+'</em>','gameTile')).join('')+'</div>',story?'Play before or after reading. Close to return to your story.':'Explore all four places in any order.')
 }
 function begin(j){
  mode=j;round=0;paused=false;
  items=story?(j===5?shuffled(deck[3].filter(v=>v.length>1)):j===3?deck[3]:shuffled(deck[j===4?0:j])):Array(3);
  show()
 }
 function show(){
  cancel();
  if(round===items.length){
   const placeId=story?index:mode+4;
   if(!stamped(mode)){p.stamps??=[];p.stamps.push(stampKey(mode));save()}
   layout('Trail complete','<div class="finishArt">'+miniature(story?index:mode)+'</div><h3>'+items.length+' '+(story?(mode===3||mode===5)?'sentences':'cards':'rounds')+' explored</h3><p class="fragment">'+fragments[placeId]+'</p><div class="arcRow">'+btn('again','Play again','gold')+btn('menu','More games')+'</div>');return
  }
  const name=(story?storyNames:wildNames)[mode];
  layout(name,'<progress max="'+items.length+'" value="'+(round+1)+'"></progress><b>'+(round+1)+' / '+items.length+'</b><div class="board"></div><div class="arcRow"></div>');
  const board=get('.board'),bar=get('.arcRow');
  if(!story)return wild(board,bar);
  if(mode===3)return scoops(board,bar);
  if(mode===4)return missing(board,bar);
  if(mode===5)return groupPhrases(board,bar);
  bar.innerHTML=btn('pace',['My pace','Auto','Fast'][pace])+btn('repeat','Replay')+btn('next','Next →','gold');
  playWord(board)
 }
 async function playWord(board){
  cancel();const id=token,word=items[round];
  const card=document.createElement('button');card.className='wordCard';card.dataset.g='next';card.setAttribute('aria-label',word+' · next card');
  card.textContent=word;board.replaceChildren(card);
  tell('Read aloud. Tap the card to move on.');
  await delay(pace===2?180:350);if(id!==token)return;
  if(mode===0){
   const {parts,suffix}=splitCard(word,index);
   card.innerHTML=parts.map(k=>'<span class="'+(/^(am|an|all)$/.test(k)?'glue':/^[aeiou]$/.test(k)?'vowel':'consonant')+'">'+k+'</span>').join('')+(suffix?'<span class="ending">'+suffix+'</span>':'');
   for(const [j,k] of parts.entries()){
    const tile=card.children[j];tile.classList.add('now');
    await clip(k,id);if(id!==token)return;tile.classList.remove('now')
   }
   card.classList.add('merged');await delay(220);if(id!==token)return;
   card.textContent=word
  }
  await say(word,id,pace===2?1:.85);
  if(id!==token||!pace)return;
  await delay(pace===2?400:1150);
  if(id===token){round++;show()}
 }
 function scoops(board,bar){
  const parts=items[round];let pos=0,queue=Promise.resolve();
  board.innerHTML=parts.map((s,j)=>'<button class="scoop">'+s+'<svg viewBox="0 0 100 16" preserveAspectRatio="none"><path d="M1 1C12 18 83 20 99 1"/></svg></button>').join('');
  const chips=all('.scoop');chips[0].classList.add('waiting');
  bar.innerHTML=btn('model','Hear a model')+btn('next','I read it →','gold');
  get('[data-g=next]').disabled=true;
  tell('Tap each scoop in order. Read the words together.');
  function enqueue(j,gap){
   const id=token;
   queue=queue.then(async()=>{
    if(id!==token)return;
    chips[j].classList.add('now');await say(parts[j],id,.50);chips[j].classList.remove('now');
    if(gap)await delay(650)
   })
  }
  chips.forEach((el,j)=>el.onclick=()=>{
   if(j>pos){tell('Start with the blue ring.');return}
   enqueue(j,false);
   if(j===pos){
    el.classList.remove('waiting');el.classList.add('used');pos++;
    if(pos===parts.length){tell('Now read the whole sentence aloud.');get('[data-g=next]').disabled=false}
    else chips[pos].classList.add('waiting')
   }
  });
  get('[data-g=model]').onclick=()=>{
   cancel();queue=Promise.resolve();chips.forEach((el,j)=>{el.classList.remove('now');enqueue(j,true)})
  }
 }
 function groupPhrases(board,bar){
  const parts=items[round],words=parts.join(' ').split(' ');
  const breaks=new Set();let count=0;
  for(const part of parts.slice(0,-1)){count+=part.split(' ').length;breaks.add(count)}
  board.innerHTML='<div class="dividerLine">'+words.map((word,j)=>
   '<span>'+word+(j===words.length-1?'':'<button aria-label="Break after '+word+'" aria-pressed="false">·</button>')+'</span>').join('')+'</div>';
  const gaps=all('.dividerLine button');
  tell('Tap between words to make '+parts.length+' scoops.');
  gaps.forEach(el=>el.onclick=()=>{
   const on=el.getAttribute('aria-pressed')==='false';
   el.setAttribute('aria-pressed',String(on));el.textContent=on?'|':'·'
  });
  bar.innerHTML=btn('check','Check scoops','gold')+btn('example','Show model');
  get('[data-g=check]').onclick=()=>{
   if(gaps.every((el,j)=>(el.getAttribute('aria-pressed')==='true')===breaks.has(j+1)))scoops(board,bar);
   else tell('Try another grouping, or compare it with the model.')
  };
  get('[data-g=example]').onclick=()=>scoops(board,bar)
 }
 function missing(board,bar){
  const word=items[round],{parts,suffix}=splitCard(word,index);
  const j=Math.floor(Math.random()*parts.length),answer=parts[j];
  const pool=shuffled(['a','i','o','u','e','t','p','n','m','s','l'].filter(k=>k!==answer));
  board.innerHTML='<h1>'+parts.map((s,k)=>k===j?'＿':s).join('')+suffix+'</h1>';
  bar.innerHTML=btn('hint','Hear word')+shuffled([answer,...pool.slice(0,2)]).map(s=>btn('letter',s)).join('');
  const hint=()=>{
   cancel();
   if(synth?.getVoices().some(v=>v.localService&&/^en\b/.test(v.lang)))say(word,token);
   else tell('Find the missing sound in “'+word+'”.')
  };
  get('[data-g=hint]').onclick=hint;
  tell('Which sound is missing?');hint();
  all('[data-g=letter]').forEach(el=>el.onclick=async()=>{
   cancel();const id=token;
   await clip(el.textContent,id);if(id!==token)return;
   if(el.textContent!==answer){tell('Try another sound.');return}
   board.querySelector('h1').textContent=word;bar.innerHTML=btn('next','Next →','gold');tell('Blend it back together.');say(word,id)
  })
 }
 function wild(board,bar){
  const id=token;
  const win=()=>{
   all('.board button').forEach(el=>el.disabled=true);
   tell('You found it!');bell(1);bar.innerHTML=btn('next',round===2?'Finish':'Next round','gold')
  };
  if(mode===0){
   const seq=Array.from({length:3+round},()=>Math.floor(Math.random()*4));
   board.innerHTML=['Red','Gold','Mint','Blue'].map((name,i)=>btn('lamp',name,'lamp lamp'+i)).join('');
   const lamps=all('.lamp');let pos=0;
   async function model(){
    pos=0;bar.replaceChildren();tell('Watch the lanterns.');
    lamps.forEach(el=>el.disabled=true);
    for(const j of seq){
     await delay(300);if(id!==token)return;
     lamps[j].classList.add('now');bell(j%3);await delay(600);lamps[j].classList.remove('now')
    }
    if(id!==token)return;
    lamps.forEach(el=>el.disabled=false);tell('Repeat the lights in order.');
    bar.innerHTML=btn('echo','Show again');get('[data-g=echo]').onclick=model
   }
   lamps.forEach((el,j)=>el.onclick=()=>{
    if(seq[pos]!==j){model();return}
    bell(j%3);pos++;tell(pos+' of '+seq.length+' lights');if(pos===seq.length)win()
   });
   model()
  }else if(mode===1){
   const fruit=['Pear','Plum','Apple','Lemon','Cherry','Peach'].slice(0,4+round);
   const cards=shuffled([...fruit,...fruit]);let first=null,busy=false,pairs=0;
   board.classList.add('pairs');board.innerHTML=cards.map(()=>btn('fruit','?')).join('');
   all('[data-g=fruit]').forEach((el,j)=>el.onclick=async()=>{
    if(busy||first===j)return;
    el.textContent=cards[j];el.classList.add('now');
    if(first===null){first=j;return}
    const prev=board.children[first];
    if(cards[first]===cards[j]){
     prev.disabled=el.disabled=true;prev.className=el.className='used';pairs++;if(pairs===fruit.length)win()
    }else{
     busy=true;await delay(850);busy=false;prev.textContent=el.textContent='?';prev.className=el.className=''
    }
    first=null
   });tell('Find two of each fruit.')
  }else if(mode===2){
   const stones=shuffled(Array.from({length:6+round*3},(_,k)=>k+1+round*10));
   board.classList.add('river');board.innerHTML=stones.map(k=>btn('stone',k)).join('');
   let n=1+round*10;
   all('[data-g=stone]').forEach(el=>el.onclick=()=>{
    if(Number(el.textContent)!==n){tell('Look for '+n+'.');return}
    el.disabled=true;el.className='used';n++;tell('On to '+n+'…');if(n>Math.max(...stones))win()
   });tell('Cross the river in order. Start at '+n+'.')
  }else{
   const choices=shuffled(['✦','☾','❀','☀']),pattern=[[0,1],[0,1,2],[0,1,0,2]][round].map(k=>choices[k]);
   const seq=[...pattern,...pattern,...pattern].slice(0,pattern.length*2+1);
   const j=seq.length-2-round;
   board.innerHTML=seq.map((s,k)=>'<span class="petal">'+(k===j?'?':s)+'</span>').join('');
   bar.innerHTML=choices.map(s=>btn('symbol',s)).join('');
   all('[data-g=symbol]').forEach(el=>el.onclick=()=>{
    if(seq[j]!==el.textContent){tell('Look for the repeating group.');return}
    board.children[j].textContent=seq[j];win()
   });tell('Which symbol completes the sun pattern?')
  }
 }
 dialog.onclick=e=>{
  const a=e.target.closest('button')?.dataset.g;
  if(!a)return;
  if(a==='close')dialog.close();
  if(a==='menu')menu();
  if(a.startsWith('play'))begin(Number(a.slice(4)));
  if(a==='again')begin(mode);
  if(a==='next'){round++;show()}
  if(a==='repeat')playWord(get('.board'));
  if(a==='pace'){pace=(pace+1)%3;show()}
 };
 const hide=()=>{if(document.hidden){cancel();if(mode!=null&&round<items.length)paused=true}
 else if(paused){paused=false;show()}};
 document.addEventListener('visibilitychange',hide);
 dialog.onclose=()=>{cancel();document.removeEventListener('visibilitychange',hide);dialog.remove()};
 if(action.startsWith('wild'))begin(index-4);else menu();
 dialog.showModal()
}
