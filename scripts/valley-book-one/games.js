'use strict';
const wildNames=['Windmill echoes','Orchard pairs','River crossing','Sun dial'];
const storyNames=['Sound sprint','Tricky & extra words','Word builder','Scoop and read','Missing sound','Find the scoops'];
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
// First stamps count toward practice stars only.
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
// Compact team crests keep the turn visible even when the device is passed.
function teamCrest(owl){
 return '<svg aria-hidden="true" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="'+(owl?'#193d5e':'#1d5947')+'" stroke="#e4b365" stroke-width="3"/>'+
 (owl?'<path fill="#8599c2" d="M10 13l13 6q9-3 18 0l13-6-3 17q6 24-19 27Q7 54 13 30Z"/><path fill="#e7e6e0" d="M16 31h32Q44 55 32 53T16 31"/>':
 '<path fill="#e86622" d="M9 9l16 11h14L55 9l-4 20 6 9-25 17L7 38l6-9Z"/><path fill="#ffecc9" d="M7 38q15-7 25 6 10-13 25-6L32 55Z"/><path fill="#582c29" d="M12 15l10 8-7 5Zm40 0-10 8 7 5Z"/>')+
 [22,42].map(cx=>'<circle cx="'+cx+'" cy="32" r="'+(owl?10:5)+'" fill="#ffdf82"/><circle cx="'+cx+'" cy="32" r="'+(owl?6:4)+'" fill="#152235"/><circle cx="'+(cx-1)+'" cy="30" r="1.7" fill="white"/>').join('')+
 (owl?'<path fill="#e68f15" d="M28 42l4-4 4 4-4 6Z"/>':'<path fill="#2d2126" d="M26 45h12l-6 7Z"/>')+'</svg>'
}
function votingLines(lines){
 // A speaker may finish one sentence and begin another inside a single quote.
 return lines.flatMap(parts=>parts.join('|').split(/(?<=[.!?][”"]?)(?: |\|)(?=[“"A-Z])/).map(s=>s.split('|')))
  .filter(v=>v.join(' ').split(/\s+/).length>=4)
}
function groupWords(words,breaks){
 const groups=[];
 for(const [j,w] of words.entries()){
  if(!j||breaks.has(j))groups.push(w);
  else groups[groups.length-1]+=' '+w
 }
 return groups
}
function otherReading(parts,mine){
 const words=parts.join(' ').split(/\s+/),cuts=new Set();
 let end=0,last=0;
 for(const part of parts){
  end+=part.split(/\s+/).length;
  if(end-last>=2&&words.length-end>=2){cuts.add(end);last=end}
 }
 const model=groupWords(words,cuts);
 if(model.join('|')!==mine.join('|'))return model;
 // If both sound the same, compare one smooth phrase with a two-part reading.
 return mine.length>1?[words.join(' ')]:groupWords(words,new Set([Math.floor(words.length/2)]))
}
const gameBuffers=new Map();
function playValley(action,index){
 hush();
 $('.peek')?.stopQuestion?.();
 const story=action.startsWith('games'),deck=story?deckFor(index):null;
 const stampKey=j=>(story?index+'-':'place-')+j;
 // Keep the two earned word stamps, even though they now share one deck.
 const awards=j=>story&&j===1?[1,2]:[story&&j===2?'build':j];
 const stamped=j=>awards(j).every(k=>p.stamps?.includes(stampKey(k)));
 let challenge='',duel=false,streak=0,best=0,scores=[],answers=[];
 const dialog=document.createElement('dialog');
 dialog.className='arc';dialog.setAttribute('aria-label',story?book[index].title+' games':'Valley games');
 document.body.append(dialog);
 const get=s=>dialog.querySelector(s),all=s=>[...dialog.querySelectorAll(s)];
 let token=0,audioNode,mode,round,items,pace=1,paused=false;
 const synth=window.speechSynthesis;
 function cancel(){
  token++;
  if(audioNode){audioNode.stop();audioNode=null}
  labReader.stop(dialog)
 }
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const tell=t=>{get('.cue').textContent=t};
 function narrate(lines,id,cls='now',options={}){
  if(id!==token)return Promise.resolve(false);
  let lit;
  const clear=()=>lit?.classList.remove(cls);
  return labReader.play(lines,{owner:dialog,clear,show(part){
   clear();lit=part.el;lit?.classList.add(cls)
  },unavailable:()=>tell('Read aloud with your partner · No local English voice'),...options})
 }
 function say(text,id,rate){
  return narrate([[{text}]],id,'now',{word:!text.trim().includes(' '),rate})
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
  if(get('.fragment'))addCardReader(get('.arcSky'),dialog,'.arcSky h2,.arcBody h3,.fragment,.cue');
  dialog.scrollTop=0
 }
 const btn=(key,label,cls='')=>'<button class="'+cls+'" data-g="'+key+'">'+label+'</button>';
 function menu(){
  cancel();mode=null;
  const names=story?storyNames:wildNames;
  const notes=story?[deck[0].length+' words · Solo or duel',deck[1].length+' tricky + '+deck[2].length+' extra','Build words from sounds',deck[3].length+' sentences · Follow the curves','Fill the empty sound card','Listen, compare and vote']:['Repeat the lantern pattern','Match the hidden harvest','Step on stones from low to high','Complete the petal pattern'];
  layout(story?'Story games':'Valley games','<div class="gameGrid">'+names.map((name,j)=>btn('play'+j,'<span class="badgeArt" style="--spot:'+['0 0','100% 0','0 100%','100% 100%','0 0','100% 100%'][j]+'"></span><span>'+name+(stamped(j)?' ✓':'')+'<em>'+(story?'':pinNames[j+4]+' · ')+notes[j]+'</em>','gameTile')).join('')+'</div>',story?'Play before or after reading. Close to return to your story.':'Explore all four places in any order.')
 }
 function begin(j,variant=''){
  challenge=variant;duel=challenge==='duel';scores=[0,0];streak=best=0;answers=[];
  mode=j;round=0;paused=false;
  if(!story)items=Array(3);
  else if(challenge)items=shuffled(soundDeck()).slice(0,6);
  else if(j===5)items=shuffled(votingLines(deck[3]));
  else if(j===3)items=deck[3];
  else if(j===2)items=shuffled(soundDeck()).slice(0,6);
  else if(j===1)items=shuffled([...new Set([...deck[1],...deck[2]])]);
  else items=shuffled(deck[0]);
  show()
 }
 function show(){
  cancel();
  if(round===items.length){
   const placeId=story?index:mode+4;
   const firstStamp=!stamped(mode);
   if(firstStamp){
    p.stamps??=[];
    for(const k of awards(mode))if(!p.stamps.includes(stampKey(k)))p.stamps.push(stampKey(k));
    save();flash('Practice complete · +5 stars')
   }
   if(challenge){
    const headline=!duel?'Best streak · '+best:scores[0]===scores[1]?'A tie!':scores[0]>scores[1]?'Fox wins!':'Owl wins!';
    const tally=duel?'Fox '+scores[0]+' · Owl '+scores[1]:scores[0]+' of '+items.length+' words matched';
    layout(headline+(firstStamp?' · +5 stars':''),'<div class="finishArt">'+miniature(index)+'</div><h3>'+tally+'</h3><p class="fragment">'+fragments[index]+'</p><div class="arcRow">'+btn('again','Rematch','gold')+btn('menu','More games')+'</div>');return
   }
   layout(firstStamp?'Trail complete · +5 stars':'Trail complete','<div class="finishArt">'+miniature(story?index:mode)+'</div><h3>'+items.length+' '+(story?(mode===3||mode===5)?'sentences':'cards':'rounds')+' explored</h3><p class="fragment">'+fragments[placeId]+'</p><div class="arcRow">'+btn('again','Play again','gold')+btn('menu','More games')+'</div>');return
  }
  const name=challenge?(duel?'Fox vs. Owl':'Sound streak'):(story?storyNames:wildNames)[mode];
  layout(name,'<progress max="'+items.length+'" value="'+(round+1)+'"></progress><b>'+(round+1)+' / '+items.length+'</b><div class="board"></div><div class="arcRow"></div>');
  gameGuide(get('.arcBody'),challenge?'race':story?'story':'wild',challenge?0:mode);
  const board=get('.board'),bar=get('.arcRow');
  if(!story)return wild(board,bar);
  if(challenge)return race(board,bar);
  if(mode===2)return build(board,bar);
  if(mode===3)return scoops(board,bar);
  if(mode===4)return missing(board,bar);
  if(mode===5)return groupPhrases(board,bar);
  bar.innerHTML=btn('pace',['My pace','Auto','Fast'][pace])+btn('repeat','Replay')+btn('next','Next →','gold');
  if(mode===0)bar.insertAdjacentHTML('afterend','<div class="contests">'+btn('streak','Sound streak · Solo')+btn('duel','Fox vs. Owl · 2 players')+'</div>');
  playWord(board)
 }
 async function playWord(board){
  cancel();const id=token,word=items[round];
  const card=document.createElement('button');card.className='wordCard';card.dataset.g='next';card.setAttribute('aria-label',word+' · next card');
  card.textContent=word;board.replaceChildren(card);
  tell(mode===1?(deck[1].includes(word)?'Tricky word':'Extra word')+' · Read it aloud.':'Read aloud. Tap the card to move on.');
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
  const help=get('.howTo');if(help?.open)return;
  await delay(pace===2?400:1150);
  if(id===token&&!help?.open){round++;show()}
 }
 function scoops(board,bar){
  const parts=items[round];let pos=0,queue=Promise.resolve();
  board.innerHTML=parts.map((s,j)=>'<button class="scoop">'+s+'<svg viewBox="0 0 100 16" preserveAspectRatio="none"><path d="M1 1C12 18 83 20 99 1"/></svg></button>').join('');
  const chips=all('.scoop');chips[0].classList.add('waiting');
  bar.innerHTML=btn('model','Hear a model')+btn('next','I read it →','gold');
  get('[data-g=next]').disabled=true;
  tell('Tap each scoop in order. Read the words together.');
  function enqueue(j){
   const id=token;
   queue=queue.then(async()=>{
    if(id!==token)return;
    await narrate([[{text:parts[j],el:chips[j]}]],id)
   })
  }
  chips.forEach((el,j)=>el.onclick=()=>{
   if(j>pos){tell('Start with the blue ring.');return}
   enqueue(j);
   if(j===pos){
    el.classList.remove('waiting');el.classList.add('used');pos++;
    if(pos===parts.length){tell('Now read the whole sentence aloud.');get('[data-g=next]').disabled=false}
    else chips[pos].classList.add('waiting')
   }
  });
  get('[data-g=model]').onclick=()=>{
   cancel();queue=narrate([parts.map((text,j)=>({text,el:chips[j]}))],token)
  }
 }
 function groupPhrases(board,bar){
  const parts=items[round],words=parts.join(' ').split(/\s+/);
  const breaks=new Set();
  function edit(){
   cancel();
   board.innerHTML='<div class="dividerLine">'+words.map((word,j)=>
    '<span>'+word+(j===words.length-1?'':'<button aria-label="Break after '+word+'" aria-pressed="'+breaks.has(j+1)+'">'+(breaks.has(j+1)?'|':'·')+'</button>')+'</span>').join('')+'</div>';
   tell('Tap the dots to mark pauses. Keep two or more words together.');
   all('.dividerLine button').forEach((el,j)=>el.onclick=()=>{
    if(breaks.has(j+1))breaks.delete(j+1);else breaks.add(j+1);
    el.setAttribute('aria-pressed',String(breaks.has(j+1)));el.textContent=breaks.has(j+1)?'|':'·';
    tell('Read it aloud. How does it flow?')
   });
   bar.innerHTML=btn('compare','Compare readings','gold');
   get('[data-g=compare]').onclick=()=>{
    const mine=groupWords(words,breaks);
    if(mine.some(chunk=>!chunk.includes(' '))){
     tell('One word needs a partner. Tap a nearby break to join them.');return
    }
    compare(mine,otherReading(parts,mine))
   }
  }
  function compare(mine,other){
   const readings=[mine,other],heard=new Set();
   board.innerHTML='<div class="readings">'+readings.map((parts,j)=>
    '<div class="take">'+btn('listen'+j,j?'Hear B':'Hear A')+'<div>'+parts.map(s=>'<span>'+s+'</span>').join(' ')+'</div></div>').join('')+'</div>';
   bar.innerHTML=btn('edit','Change pauses')+btn('vote0','I like A')+btn('vote1','I like B');
   get('[data-g=edit]').onclick=edit;
   tell('Listen to both. Which sounds smoother to you?');
   readings.forEach((line,j)=>{
    const vote=get('[data-g=vote'+j+']');
    vote.disabled=true;
    vote.onclick=()=>{
     cancel();all('.take span').forEach(el=>el.classList.remove('speaking'));
     all('.take').forEach((el,k)=>el.classList.toggle('favorite',k===j));
     tell('You chose '+(j?'B':'A')+'. Read it your way. What sounded good to you?');
     if(!get('[data-g=next]'))bar.insertAdjacentHTML('beforeend',btn('next','Next →','gold'))
    };
    get('[data-g=listen'+j+']').onclick=async()=>{
     cancel();const id=token;
     all('.take span').forEach(el=>el.classList.remove('speaking'));
     const nodes=all('.take')[j].querySelectorAll('span');
     const control=get('[data-g=listen'+j+']');
     if(control.dataset.active){delete control.dataset.active;control.textContent='Hear '+(j?'B':'A');tell('Paused. Tap to hear it again.');return}
     const other=get('[data-g=listen'+(1-j)+']');delete other.dataset.active;other.textContent='Hear '+(j?'A':'B');
     control.dataset.active='1';control.textContent='Stop';
     const completed=await narrate([line.map((text,k)=>({text,el:nodes[k]}))],id,'speaking');
     if(id!==token)return;
     delete control.dataset.active;control.textContent='Hear '+(j?'B':'A');
     if(!completed){
      tell('Read both versions with a partner. Which sounds smoother?');
      all('[data-g^=vote]').forEach(el=>el.disabled=false);return
     }
     heard.add(j);
     if(heard.size===2){
      all('[data-g^=vote]').forEach(el=>el.disabled=false);
      tell('Both ways work. Which do you like best?')
     }
    }
   })
  }
  edit()
 }
 // Use the same sound groups as the passage. Suffix words stay in the
 // regular sprint, where students see the ending and hear the whole word.
 function soundDeck(){
  return deck[0].filter(w=>!splitCard(w,index).suffix)
 }
 async function sequence(parts,step=()=>{}){
  cancel();const id=token;
  for(const [j,part] of parts.entries()){
   step(j);
   await clip(part,id);if(id!==token)return false
  }
  return true
 }
 function build(board,bar){
  const word=items[round],{parts}=splitCard(word,index);
  let tiles=shuffled(parts);
  if(tiles.join('')===parts.join(''))tiles.push(tiles.shift());
  board.classList.add('build');
  board.innerHTML='<div class="slots">'+parts.map(()=>'<span>·</span>').join('')+'</div><div class="rack">'+tiles.map(k=>btn('tile',k,/^(am|an|all)$/.test(k)?'glue':/^[aeiou]$/.test(k)?'vowel':'consonant')).join('')+'</div>';
  bar.innerHTML=btn('hear','Hear word')+btn('slow','Sound it out');
  const slots=all('.slots span');
  const hint=()=>{cancel();say(word,token)};
  get('[data-g=hear]').onclick=hint;
  get('[data-g=slow]').onclick=()=>sequence(parts);
  let pos=0;
  all('.rack button').forEach(el=>el.onclick=async()=>{
   cancel();const id=token,k=el.textContent;
   if(k!==parts[pos]){
    tell('Listen for the next sound. Try another card.');await clip(k,id);return
   }
   el.disabled=true;slots[pos].textContent=k;slots[pos].className=el.className;
   pos++;tell('Blend the sounds together.');
   if(pos===parts.length){
    bar.innerHTML=btn('next','Next →','gold');
    await clip(k,id);if(id!==token)return;
    board.querySelector('.slots').textContent=word;
    tell('You built it! Now read the word.');say(word,id)
   }else await clip(k,id)
  });
  tell(['Pack the cat’s bag','Mend the stone wall','Fill the jam shelf','Round the bases'][index]+' · Build the word from left to right.');
  if(synth?.getVoices().some(v=>v.localService&&/^en\b/.test(v.lang)))hint();else sequence(parts)
 }
 function race(board,bar){
  const word=items[round],{parts}=splitCard(word,index);
  const player=duel?round%2:0;
  const others=shuffled(soundDeck().filter(w=>w!==word));
  const distance=w=>Math.abs(w.length-word.length)+[...w].filter((c,j)=>c!==word[j]).length;
  others.sort((a,b)=>distance(a)-distance(b));
  const choices=shuffled([word,...others.slice(0,2)]);
  board.classList.add('race');
  board.innerHTML='<div class="score"></div><div class="beats">'+parts.map(()=>'<i></i>').join('')+'</div><div class="answers">'+choices.map(w=>btn('match',w)).join('')+'</div>';
  const score=()=>{
   get('.score').innerHTML=duel?['Fox','Owl'].map((name,j)=>
    '<span class="team '+(player===j?'turn':'')+'">'+teamCrest(j)+name+' · '+scores[j]+'</span>').join(''):
    'Streak '+streak+' · Best this round '+best
  };
  const dots=all('.beats i'),buttons=all('.answers button');
  const listen=async()=>{
   buttons.forEach(el=>el.disabled=true);
   if(!await sequence(parts,j=>dots.forEach((el,k)=>el.classList.toggle('lit',k===j))))return;
   dots.forEach(el=>el.classList.remove('lit'));
   buttons.forEach(el=>el.disabled=false)
  };
  const result=answers[round];
  function reveal(){
   buttons.forEach(el=>{el.disabled=true;el.classList.toggle('used',el.textContent===word)});
   score();
   tell(resultText(answers[round],word));
   bar.innerHTML=btn('next',duel&&round<items.length-1?'Pass to '+(player?'Fox':'Owl')+' →':'Next →','gold')
  }
  if(result!==undefined){reveal();return}
  buttons.forEach(el=>el.onclick=()=>{
   if(answers[round]!==undefined)return;
   const hit=answers[round]=el.textContent===word;
   if(hit)scores[player]++;
   streak=hit?streak+1:0;best=Math.max(streak,best);
   reveal();say(word,token)
  });
  score();tell((duel?(player?'Owl':'Fox')+', listen':'Listen')+' to the sounds. Pick the word they make.');
  bar.innerHTML=btn('againSound','Hear again');get('[data-g=againSound]').onclick=listen;listen()
 }
 function resultText(hit,word){
  return (hit?'You matched it! ':'The sounds make ')+word+'. Read it aloud.'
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
  if(a==='again')begin(mode,challenge);
  if(a==='streak'||a==='duel')begin(0,a);
  if(a==='next'){round++;show()}
  if(a==='repeat')playWord(get('.board'));
  if(a==='pace'){pace=(pace+1)%3;show()}
 };
 let resume;
 const hide=()=>{if(document.hidden){cancel();if(resume||mode!=null&&round<items.length)paused=true}
 else if(paused){paused=false;if(resume)resume();else show()}};
 document.addEventListener('visibilitychange',hide);
 const hadHome=homeReady();
 dialog.onclose=()=>{cancel();document.removeEventListener('visibilitychange',hide);dialog.remove();document.querySelectorAll('.totalStars').forEach(el=>el.textContent=points());if((view==='checklist'||view==='gems'||view==='map')&&!hadHome&&homeReady())paint('housewarming');else if(view==='gems'||view==='checklist')paint(view)};
 const tools={dialog,get,all,btn,cancel,clip,say,narrate,delay,token:()=>token,tell};
 if(action==='collection'||action==='relic')coda(action,index,tools);
 else if(action.startsWith('quest')){
  dialog.classList.add('questDialog');dialog.setAttribute('aria-label',quests[index][0]);
  resume=startQuest(index,tools)
 }else if(action==='finale'||action.startsWith('chapter'))tellRowan(action==='finale'?null:index,tools);
 else if(action.startsWith('wild'))begin(index-4);else menu();
 dialog.showModal()
}

// One optional, task-specific example. Leave the round and score untouched.
const examples={
 story:[
 ['Say the word before Rowan. Replay it, or choose My pace to turn each card yourself.','m · a · t','mat'],
 ['Look at the whole word. Say it, check it, then tap the card for another.','the','Read it in “the sun”'],
 ['Listen for the whole word. Tap one sound card at a time from left to right.','sun','s · u · n'],
 ['Read each curved group in one breath. Then read the whole line smoothly.','The red fox','ran up the hill.'],
 ['Hear the word. Try each sound in the gap, then tap the one that fits.','s _ t','sat'],
 ['Mark a pause between groups of two or more words. Hear both versions and vote for the one you like.','The fox ran','up the hill.']
 ],
 wild:[
 ['Watch the lights. Tap the same colors in the same order. A light can repeat.','Gold · Red','Gold · Red'],
 ['Turn over two cards. Read both names and remember where their partners hide.','Pear','Pear'],
 ['Start at the smallest number. Count up by one each time you step.','11 · 12','13 · 14'],
 ['Look for a group that repeats. Fill the gap with the symbol that belongs there.','Sun · Moon · Sun','Moon']
 ],
 quest:[
 ['Swap only the glowing sound. Say the new word and check the rest stayed the same.','map','tap'],
 ['Read the word around the blank. Hear it once more and find the missing tile.','_ an','fan'],
 ['Listen to each crystal. Tap the sounds back in order. Try Echo again for another listen.','m · a','m · a'],
 ['Find the beginning. Tap each phrase to lay a plank, then read the sentence across.','A little fox','ran home.'],
 ['Read the order. Check the end of each jar label before you pick.','Order a plum','Find plum'],
 ['Blend the pitch into one word. Choose its spelling to run the bases.','b · a · t','bat'],
 ['Choose a lantern. Listen to its word and light it by matching the spelling.','Hear sun','Find sun'],
 ['Answer the question. Look for a second clue that proves your idea.','Where is the key?','It fell in the grass.'],
 ['Find what happened first, then next, then last. Tap pictures in story order.','Fold the paper','Launch the boat']
 ],
 race:[['Listen to the sounds. Choose the word before the next turn. In a duel, pass the device when the crest changes.','r · u · n','run']],
 trial:[
 ['Start with the first page. Tap the pictures in the order Rowan found the clues.','First','Next'],
 ['Watch all four flashes. Tap the four buttons in that order. You can use Show again.','Low · High','Low · High'],
 ['Change the bright letter. Read the new word before the next change.','sit','sat']
 ]
};
function gameGuide(root,kind,i){
 const [how,a,b]=examples[kind][i];
 const guide=document.createElement('details');
 guide.className='howTo';
 guide.innerHTML='<summary>How to play</summary><section><p>'+how+'</p><div class="miniExample"><b>'+a+'</b><i>→</i><b>'+b+'</b></div></section>';
 root.prepend(guide);
 addCardReader(guide.querySelector('section'),guide,'p');
 guide.ontoggle=()=>{if(!guide.open)labReader.stop('tap')}
}
