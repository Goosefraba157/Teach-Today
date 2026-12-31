'use strict';
const quests=[
 ['Word Alchemist','Treehouse',0,20,34,21,26,'My ink changes one sound at a time. Can you follow the changes?'],
 ['Lost Letters','Orchard',0,12,81,16,62,'The wind tore my letter apart. Find the missing sounds in the valley.'],
 ['Echo Cave','Falls',1,84,47,74,39,'The cave repeats my footsteps in sounds. Can you echo them in order?'],
 ['Bridge Builder','Bridge',1,51,60,47,56,'The river swept my planks away. Put the story back in order to repair the bridge.'],
 ['Jam Shop','Market',2,33,56,80,55,'Pam needs a hand at the counter. Read the labels and fill the orders.'],
 ['Baseball Showdown','Ballpark',3,85,23,60,22,'Nick is up to bat. Match the sounds to run the bases.'],
 ['Memory Lanterns','Woods',3,68,23,41,35,'The fans left six lanterns on the trail. Pair each voice with its word.'],
 ['Story Detective','Windmill',2,48,24,83,15,'My notebook is full of clues. Find the proof for each answer.'],
 ['Time Machine','Sun circle',0,72,80,76,73,'The valley clock is running backward! Put the memories back in order.']
];
const questSpot=i=>(i%3)*50+'% '+Math.floor(i/3)*50+'%';
const gems=()=>p.gems||[];
function missionMap(){
 return '<div class="mapWrap"><section class="map expeditions '+(p.night?'night':'')+'" aria-label="Rowan’s missions">'+quests.map(([name,where,,x,y,u,v],i)=>
  '<button class="questPin" style="--x:'+x+'%;--y:'+y+'%;--u:'+u+'%;--v:'+v+'%;--spot:'+questSpot(i)+'" data-a="quest'+i+'"><i></i><span>'+name+'</span>'+(gems().includes(i)?'<b>◆</b>':'')+'</button>').join('')+rowan()+
  '</section></div><div class="bar bottom"><div><b>Rowan’s missions · <span class="gemCount">'+gems().length+'</span>/9 gems</b><div class="sub">Choose any place. Each game stands on its own.</div></div><div class="row">'+button('finale','Rowan’s story · '+count()+'/4')+button('map','Story map','gold')+'</div></div>'
}
// Original recall prompts. Keep the demo and Reader events distinct.
function casesForBook(){
 return localEdition?[
  [['The cat takes a hat','The cat sits on the bed','Tim checks the bag'],'Where did Tim find the hat?','In the bag','Under the bed','In the kit','Tim checks the bag and gets his hat back.'],
  [['Bill hops onto a log','Dad helps with the cut','They sit by the wall'],'Why did Dad need the kit?','Bill had a cut','Bill lost a bag','A log broke','Dad uses a pad on Bill’s lip.'],
  [['Pam tries the shop by the mill','Pam talks to Liz','Pam takes the bus'],'Why take a bus to a bigger shop?','The first shop had no jam','Dad needed a kit','Liz lost her hat','Neither the mill shop nor Liz had jam.'],
  [['Nick misses a ball','Nick hits the next ball','Nick tips his cap'],'Why are the fans cheering at the end?','Nick scored a run','Nick lost a cap','The teams stopped playing','Nick runs all the way and adds a run.']
 ]:[
  [['The hat falls','The cat sits on it','Kit picks it up'],'What fell out of the hat?','A key','A jar','A ball','Kit lifts the hat and a brass key falls out.'],
  [['Ben runs uphill','Ben falls','A friend brings a cloth'],'How did the friend help Ben?','Brought a cloth','Got a hat','Ran away','Ben’s pal gets a cloth and sits with him.'],
  [['Pam puts down the pot','A bug gets stuck','The bug flies away'],'How did Pam help the bug?','With a twig','With a cap','With a key','The bug grips the twig and escapes.'],
  [['Nick hits the ball','Nick runs home','The caps fly up'],'How did the fans celebrate?','They tossed their caps','They went home','They hid the ball','Their red caps fly into the air.']
 ]
}
function startQuest(i,tools){
 const {dialog,get,all,btn,cancel,clip,say,delay,token,tell}=tools;
 const [name,where,story,,,,,invitation]=quests[i],cases=casesForBook();
 const deck=deckFor(story),words=deck[0].filter(w=>!splitCard(w,story).suffix);
 const voice=()=>window.speechSynthesis?.getVoices().some(v=>v.localService&&/^en\b/.test(v.lang));
 let at=0,pack=[],runs=0,base=0,tries=0,finished=false;
 const sound=async parts=>{
  cancel();const id=token();
  for(const k of parts){if(id!==token())return;await clip(k,id)}
 };
 function speak(text){cancel();say(text,token())}
 function shell(title,body,prompt){
  cancel();
  dialog.innerHTML='<div class="arcSky missionSky" style="--spot:'+questSpot(i)+'"><button data-g="close">Close</button><small>'+where+' · '+title+'</small><h2>'+name+'</h2></div><div class="arcBody">'+body+'<p class="cue" role="status"></p></div>';
  tell(prompt);dialog.scrollTop=0;
  if(get('.questInvite,.gemPrize'))addCardReader(get('.arcSky'),dialog,'.arcSky h2,.questInvite p,.arcBody>h3,.arcBody>p')
 }
 function choose(container,values,fn,style=''){
  container.innerHTML=values.map((v,j)=>btn('choice'+j,v,style)).join('');
  Array.from(container.children).forEach((el,j)=>el.onclick=()=>fn(values[j],el,j))
 }
 function reset(){
  if(!gems().includes(i))companion().mission=i;
  at=runs=base=tries=0;finished=false;
  const draws=shuffled(words);
  pack=[
   ()=>shuffled([['cat','hat','hot','hop'],['mat','sat','sit','hit'],['bag','bat','bit','sit'],['hat','mat','met','pet']])[0],
   ()=>draws.filter(w=>splitCard(w,story).parts.length>=3).slice(0,3),
   ()=>[2,3,4].map(n=>shuffled(['m','a','t','i','p','l','h','u']).slice(0,n)),
   ()=>shuffled(deck[3].filter(line=>line.length>1)).slice(0,3),
   ()=>shuffled([...new Set([...deck[1],...deck[2],...words])]).slice(0,6),
   ()=>draws.slice(0,5),()=>[draws.slice(0,3)],
   ()=>shuffled([0,1,2,3]).slice(0,3),()=>shuffled([0,1,2,3]).slice(0,2)
  ][i]();
  if(i===0)pack=pack.slice(1).map((word,n)=>[pack[n],word]);
  show()
 }
 function finish(){
  finished=true;
  if(companion().mission===i)companion().mission=null;
  const firstGem=!gems().includes(i);
  if(firstGem){p.gems=[...gems(),i];save()}
  const pin=$('[data-a="quest'+i+'"]');
  if(pin&&!pin.querySelector('b'))pin.insertAdjacentHTML('beforeend','<b>◆</b>');
  if($('.gemCount'))$('.gemCount').textContent=gems().length;
  shell(firstGem?'Gem found · +10 stars':'Gem found','<div class="gemPrize">◆</div><h3>'+gems().length+' of 9 valley gems</h3><p>'+(i===5?runs+' runs · ':i===4?'6 orders filled · ':'')+['My ink works again.','My letter is whole again.','The cave answered you.','The bridge is open.','The jars are packed.','The crowd tips its caps.','The path is lit.','The clues fit.','The clock ticks forward.'][i]+'</p><div class="arcRow">'+btn('rematch','Play again','gold')+btn('close','Return')+'</div>',
   gems().length===9?'The nine gems make a shell. On its back is a date. Tomorrow.':'“Keep the gem. I think it belongs to a larger puzzle.”');
  get('[data-g=rematch]').onclick=reset;bell(2)
 }
 function show(){
  if(at===pack.length){finish();return}
  const item=pack[at];
  shell((at+1)+' of '+pack.length,'<progress max="'+pack.length+'" value="'+(at+1)+'"></progress><div class="task"></div><div class="arcRow inputs"></div><div class="arcRow extras"></div>','');
  gameGuide(get('.arcBody'),'quest',i);
  const task=get('.task'),inputs=get('.inputs'),extras=get('.extras');
  let done=false;
  function win(message,read){
   if(done)return;
   done=true;cancel();
   inputs.querySelectorAll('button').forEach(el=>el.disabled=true);
   task.querySelectorAll('button').forEach(el=>el.disabled=true);
   tell(message);extras.innerHTML=btn('advance',at+1===pack.length?'Collect gem':'Next →','gold');
   get('[data-g=advance]').onclick=()=>{at++;tries=0;show()};
   if(read)speak(read)
  }
  function replay(label,fn){
   extras.innerHTML=btn('replay',label);
   get('[data-g=replay]').onclick=fn;fn()
  }
  if(i===0){
   const [from,to]=item,j=[...from].findIndex((k,n)=>k!==to[n]);
   task.innerHTML='<div class="alchemy">'+[...from].map((c,n)=>'<span class="'+(n===j?'change':'')+'">'+c+'</span>').join('')+'</div>';
   const letter=to[j],options=shuffled([letter,...shuffled([...(j===1?'aeiou':'bchlmpt')].filter(k=>k!==letter&&k!==from[j])).slice(0,2)]);
   tell('Change the glowing sound. Which letter makes “'+to+'”?');
   choose(inputs,options,(k,el)=>{
    if(k!==letter){sound([k]);tell('Try another sound to make '+to+'.');return}
    task.querySelector('.change').textContent=k;win(from+' → '+to+' · One sound changed.',to)
   });
   replay('Hear the change',async()=>{cancel();const id=token();await say(from,id);await delay(230);await say(to,id)})
  }else if(i===1){
   const parts=splitCard(item,story).parts,j=Math.floor(Math.random()*parts.length),key=parts[j];
   task.innerHTML='<h3>'+parts.map((s,n)=>j===n?'＿':s).join('')+'</h3><div class="hunt"></div>';
   const options=shuffled([key,...shuffled(['t','p','m','i','a','s','c'].filter(c=>c!==key)).slice(0,3)]);
   choose(get('.hunt'),options,(k,el)=>{
    if(k!==key){sound([k]);el.disabled=true;return}
    get('.task h3').textContent=item;win('You found '+key+'! Read the word.',item)
   });
   tell('Search the valley for the missing card.');
   replay('Hear word',()=>voice()?speak(item):sound(parts))
  }else if(i===2){
   let pos=0;
   task.innerHTML=item.map(()=>'<span class="crystal">◆</span>').join('');
   const crystals=all('.crystal');
   const echo=async()=>{
    cancel();const id=token();pos=0;crystals.forEach(el=>{el.textContent='◆';el.className='crystal'});
    all('.inputs button').forEach(el=>el.disabled=true);
    for(const [n,k] of item.entries()){
     if(id!==token())return;
     crystals[n].classList.add('pulse');
     await clip(k,id);await delay(170);crystals[n].classList.remove('pulse')
    }
    if(id===token())all('.inputs button').forEach(el=>el.disabled=false)
   };
   choose(inputs,shuffled(item),(k,el)=>{
    if(k!==item[pos]){tell('Listen again. Start at the first crystal.');echo();return}
    crystals[pos++].textContent=k;el.disabled=true;sound([k]);
    if(pos===item.length)win('You brought back every echo.')
   });
   tell('Tap the sounds in the order you heard them.');replay('Echo again',echo)
  }else if(i===3||i===8){
   const line=i===3?item:cases[item][0];
   let pos=0;
   task.innerHTML='<small>'+(i===3?'Rebuild the sentence':book[item].title)+'</small><div class="planks"></div>';
   const mixed=shuffled(line);if(mixed.join()===line.join())mixed.reverse();
   choose(inputs,mixed,(part,el)=>{
    if(part!==line[pos]){tell('Think about what comes next. Try another piece.');speak(part);return}
    el.disabled=true;const plank=document.createElement('span');plank.textContent=part;
    get('.planks').append(plank);pos++;
    if(pos===line.length)win(i===3?'Now read across the bridge.':'Tell it again in your own words.',line.join(i===3?' ':'. '));
    else speak(part)
   });
   if(i===8){
    inputs.classList.add('memories');
    Array.from(inputs.children).forEach((el,n)=>{
     const j=line.indexOf(mixed[n]);
     el.insertAdjacentHTML('afterbegin','<span class="memoryStill" style="--xy:'+j*50+'% '+item*100/3+'%"></span>')
    })
   }
   tell(i===3?'Tap the planks in story order.':'What happened first? Put the memories in order.');
   extras.innerHTML=btn('listenBack',i===3?'Hear sentence':'Hear the memories');
   get('[data-g=listenBack]').onclick=()=>{tell(line.join(i===3?' ':' · '));speak(line.join(i===3?' ':'. '))}
  }else if(i===4||i===5){
   const shop=i===4;
   const pool=shop?[...deck[1],...deck[2],...words]:words;
   const options=shuffled([item,...shuffled([...new Set(pool)].filter(w=>w!==item)).slice(0,2)]);
   const parts=splitCard(item,story).parts;
   let replayed=false;
   const bases=()=>tries?3-tries:replayed?3:4;
   const hit=()=>['','Single','Double','Triple','Home run'][bases()];
   function scoreboard(){
    task.innerHTML=shop?'<h3>Order '+(at+1)+' of 6</h3><p>Find the jar marked “'+item+'”.</p>':
     '<div class="bases">'+[1,2,3].map(n=>'<i class="'+(base===n?'lit':'')+'">'+n+'</i>').join('')+'</div><b>'+runs+' runs · '+hit()+' chance</b>'
   }
   scoreboard();choose(inputs,options,(w,el)=>{
    if(w!==item){el.disabled=true;tries++;scoreboard();tell('Listen again and try once more.');if(shop)speak(item);else sound(parts);return}
    if(!shop){base+=bases();runs+=Math.floor(base/4);base%=4;scoreboard()}
    el.classList.add('used');win(shop?'Order filled! Read the label.':hit()+'! '+runs+' runs.',item)
   },shop?'jamJar':'batWord');
   tell(shop?'Read the order and tap its matching jar.':'Blend the sounds. A first try earns four bases.');
   replay(shop?'Hear order':'Hear pitch',()=>shop&&voice()?speak(item):shop?tell('Read the label and match it.'):sound(parts))
   if(!shop)get('[data-g=replay]').onclick=()=>{replayed=true;scoreboard();sound(parts)}
  }else if(i===6){
   const labels=shuffled(item);let selected=null,pairs=0;
   task.innerHTML='<div class="lights"></div>';
   choose(get('.lights'),labels,(word,el)=>{
    selected=word;all('.lights button').forEach(b=>b.classList.toggle('chosen',b===el));
    if(voice())speak(word);else sound(splitCard(word,story).parts)
   },'lantern');
   all('.lights button').forEach((b,n)=>{b.textContent='Hear '+(n+1)});
   choose(inputs,shuffled(item),(word,el)=>{
    if(!selected){tell('Tap a lantern to hear its word first.');return}
    if(word!==selected){tell('Try another word. Tap the lantern to listen again.');return}
    get('.lights .chosen').disabled=el.disabled=true;get('.lights .chosen').textContent=word;selected=null;
    if(++pairs===3)win('Three bright lights for the road home.');else tell('A match! Choose another lantern.')
   });
   tell('Tap a lantern, then find the word you heard.')
  }else{
   const [,question,answer,b,c,proof]=cases[item];
   task.innerHTML='<small>'+book[item].title+'</small><h3>'+question+'</h3>';
   choose(inputs,shuffled([answer,b,c]),(choice,el)=>{
    if(choice!==answer){el.disabled=true;tell('Search the scene for a clue.');return}
    task.innerHTML='<h3>What proves it?</h3>';
    choose(inputs,shuffled([proof,...shuffled(cases.filter((_,n)=>n!==item)).slice(0,2).map(row=>row[5])]),(line,b)=>{
     if(line!==proof){b.disabled=true;tell('Look for evidence from this story.');return}
     win('Case solved. '+proof,proof)
    });
    tell('Pick the clue that supports your answer.')
   });
   extras.innerHTML=btn('search','Search the map');
   get('[data-g=search]').onclick=()=>{
    task.innerHTML='<div class="clueMap" style="--scene:'+['20% 36%','30% 81%','45% 50%','98% 20%'][item]+'"></div><p>'+question+'</p>';
    tell(cases[item][0].join(' · '))
   };tell('Choose an answer, then find your evidence.')
  }
 }
 shell('Rowan’s mission','<div class="questInvite"><div class="guide"></div><p>“'+invitation+'”</p></div><div class="arcRow">'+btn('accept','Start mission','gold')+'</div>',book[story].title+' · Play anytime');
 get('[data-g=accept]').onclick=reset;
 return ()=>{if(pack.length&&!finished)show()}
}
