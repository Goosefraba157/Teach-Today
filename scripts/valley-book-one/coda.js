'use strict';
// Points are permanent achievements. Derived totals preserve old profiles
// and prevent repeat taps, duplicate completions and reloads from farming.
function rewards(){
 let reading=0,lessons=0,proof=0;
 for(const b of book){
  const r=p.records[b.id]||{};
  reading+=(r.reads?10:0)+(r.reads>1?5:0)+(r.reads&&r.retells?5:0)+(r.solved?5:0);
  proof+=r.reads&&r.solved&&r.evidence?20:0;
  lessons+=(r.lab?10:0)+5*new Set(r.steps||[]).size
 }
 const games=new Set((p.stamps||[]).map(k=>k.replace(/^(\d)-2$/,'$1-1')));
 return {reading,lessons,proof,practice:games.size*5+5*(p.coached||[]).length,missions:new Set(gems()).size*10,
  discoveries:5*(p.secrets||[]).length+10*(p.gemWins||[]).length,Rowan:10*(p.trials||[]).length,places:5*(p.places||[]).length}
}
function grant(group,key){
 const a=p[group]??=[];
 if(a.includes(key))return false;
 a.push(key);save();bell(2);return true
}
const scarves=[['River teal',0,'#0c726c'],['Wild berry',30,'#b22960'],['Sunrise',80,'#ed9b1d'],['Moonlight',150,'#6164d7']];
function prizeRoom(){
 const total=points();
 return page('<small>Field journal · Rewards</small><h1>'+total+' points</h1><p>Each star stays yours. Pick a scarf for Rowan.</p><div class="row">'+scarves.map(([name,cost,color],i)=>
 '<button data-a="scarf'+i+'" aria-pressed="'+((p.scarf||0)===i)+'" '+(cost>total?'disabled':'')+'><i class="swatch" style="background:'+color+'"></i>'+name+(cost>total?' · '+cost:(p.scarf||0)===i?' ✓':'')+'</button>').join('')+
 '</div><div class="cols">'+Object.entries(rewards()).map(([k,v])=>'<div class="paper"><b>'+k[0].toUpperCase()+k.slice(1)+'</b> · '+v+'</div>').join('')+
 '</div><h3>My reading trail</h3>'+book.map(b=>{
  const r=p.records[b.id]||{};
  return '<p><b>'+b.title+'</b> · '+(r.lab?'Lesson complete':r.reads?'Marked read':'Still ahead')+(r.evidence?' · Evidence found':r.solved?' · Question solved':'')+'</p>'
 }).join('')+'<h3>How to earn stars</h3><p>Finish a story for 10. Reread it for 5 more. Retell it for 5. Answer the story question for 5, then show the line that proves it for 20.</p>'+
 (localEdition?'<p>In Reading Lab, earn 5 each for a warm-up, a word hunt and a practice check. Complete the full lesson for another 10. Lesson stars show practice in that session.</p>':'')+
 '<p>Earn 10 for a mission or Rowan challenge. Earn 5 for a practice game, a local puzzle or a new story gem. Solve its puzzle for 10 more.</p><p>Each award counts once per activity. Take your time. Hints, listening and retries are always free.</p>'+button('map','Back to the valley','gold'))
}
function evidenceLines(i){
 const b=book[i],text=b.local||b.demo;
 const match=(localEdition?[/hid.*bag/i,/fell off.*log/i,/bus.*big shop/i,/hits.*next/i]:[/key.*fell/i,/pal.*cloth/i,/slid.*twig/i,/caps.*shot/i])[i];
 const lines=text.match(/[^.!?]+[.!?]+[”’]?/g).map(s=>s.trim().replace(/^”\s*/,''));
 const proof=lines.find(s=>match.test(s));
 const avoid=(localEdition?[/bag/i,/log/i,/bus/i,/hit/i]:[/key/i,/cloth/i,/twig/i,/cap/i])[i];
 return [proof,...shuffled(lines.filter(s=>s!==proof&&!avoid.test(s))).slice(0,2)]
}
function showEvidence(){
 const b=book[current],choices=evidenceLines(current);
 return page('<small>'+b.title+' · Story detective</small><h1>Which line tells you?</h1><p>'+b.ask+'</p><div class="list">'+shuffled(choices.map((s,i)=>button('proof'+i,s,'light'))).join('')+'</div><p role="status" id="proofNote">Look for the clue. Hold a line to listen.</p><details><summary>Read it again</summary><p class="story" style="--size:'+p.size+'px">'+(b.local||b.demo)+'</p></details>'+button('map','Back to map'))
}
const relics=[
 ['bloom','The amber leaf','A name in the bark','The oldest branch has two sets of claw marks. One set is just Rowan’s size. The other is much smaller. Both end at the same red dot.',23,30,23,23],
 ['mill','The green gear','The fourth chime','The mill has three bells. A fourth sound comes from under the hill. The miller calls it the tide. We are miles from the sea.',58,25,79,15],
 ['stream','The blue drop','Against the stream','Every fall, a paper boat slips under this bridge. It sails up the stream. Each year the fold is a little neater.',51,57,45,56],
 ['ring','The violet star','One more shadow','There are seven stones. At dusk, the eighth shadow points out to sea. Last night, it waved.',74,77,74,80]
];
function gemMap(){
 return '<div class="mapWrap"><section class="map night relicMap" aria-label="The hidden valley">'+relics.map(([id,name,,,x,y,u,v],i)=>
 '<button class="questPin" data-a="relic'+i+'" style="--x:'+x+'%;--y:'+y+'%;--u:'+u+'%;--v:'+v+'%;--spot:'+cropCoda(i)+'"><i></i><span>'+name+(p.gemWins?.includes(id)?' ★':p.secrets?.includes(id)?' ✓':'')+'</span></button>').join('')+rowan()+
 '</section></div><div class="bar bottom"><b>Story gems · '+(p.secrets||[]).length+' of '+relics.length+'</b><div class="row">'+button('collection','Rowan’s story')+button('journal','Journal')+button('map','Story map','gold')+'</div></div>'
}
const cropCoda=i=>(i%2)*100+'% '+(Math.floor(i/2)%2)*100+'%';
const illustration=(i,alt,gem=false)=>'<div class="folioArt sheet'+(gem?2:Math.floor(i/4))+'" role="img" aria-label="'+alt+'" style="--part:'+cropCoda(i)+'"></div>';
const completeButton=()=>count()===4?button('collection','Read the whole story','gold')+button('gems','Story gems'):'';
const seaPages=[
 {title:'The eighth shadow',lines:['I hold my map|up to the lamp.','A wave rolls|across the page.','Under it, I see|my teacher’s words.','“Thank you for lending it to me|all those years ago.”']},
 {title:'The door in the falls',lines:['The bell rings again.','The falls split in two.','I smell salt.','On the other side|is the sea.']},
 {title:'A secret knock',lines:['Tap. Tap.','I tap the boat twice,|then once on its side.','It is a code I made up|when I was a kit.','I never told a soul.']},
 {title:'Someone answers',lines:['Two taps.|Then one.','A light blinks|on a far hill.','Small paw prints lead|out of the sea.','I put my paw|next to the first print.','It has the same bent toe|as mine.']}
];
const trials=['A trail of memories','The secret knock','Change the tide'];
function coda(action,index,tools){
 const {dialog,get,all,btn,cancel,narrate,clip,delay,token,tell}=tools;
 dialog.classList.add('coda');
 dialog.setAttribute('aria-label','Rowan’s story and mysteries');
 function screen(content,back){
  cancel();dialog.innerHTML='<div class="folioBar">'+(back?btn('returnBook','‹ Book'):'<small>Blossom Valley · Book I</small>')+btn('close','Close')+'</div>'+content;
  dialog.scrollTop=0;
  if(get('.moonSea,.spread:not(article)'))addCardReader(get('.folioBar'),dialog,'.spread small,.spread h2,.spread p,.moonSea small,.moonSea h2,.moonSea p');
  if(back)get('[data-g=returnBook]').onclick=cover
 }
 function leave(a){dialog.close();act(a)}
 function links(){
  get('[data-g=secretMap]').onclick=()=>leave('gems');
  get('[data-g=trials]').onclick=menu
 }
 const extras=()=>btn('trials','Play with Rowan')+btn('secretMap','Find story gems');
 function cover(){
  screen('<div class="codaCover"><small>All four pages found</small><h1>Rowan and the<br>Silent Bell</h1><p>A map. A bell. A boat that came back too soon.</p><div>'+btn('beginBook','Read the whole story','gold')+btn('shore','New ending')+'</div></div><div class="folioFoot">'+extras()+'</div>');
  get('[data-g=beginBook]').onclick=()=>spread(0);
  get('[data-g=shore]').onclick=()=>spread(4);links()
 }
 const pages=pagesOfRowan.concat(seaPages);
 let reached=-1;
 function spread(n,listen=false){
  if(n===reached+1)reached=n;
  const b=pages[n];
  screen('<article class="spread">'+(n===4?'<div class="tideArt" role="img" aria-label="A wave rises from Rowan’s map"></div>':illustration(n,b.title))+'<section><small>'+(n<4?'The four pieces':'Beyond the bell')+' · '+(n+1)+' / 8</small><h2>'+b.title+'</h2><div class="chapterLines">'+b.lines.map(line=>'<p>'+line.split('|').map(t=>'<span>'+t+'</span>').join(' ')+'</p>').join('')+'</div></section></article><div class="folioFoot">'+btn('prevLeaf','‹ Back')+btn('storyVoice','Read to me')+btn('nextLeaf',n===7?'Follow the prints':'Next ›','gold')+'</div>',true);
  get('[data-g=prevLeaf]').onclick=()=>n?spread(n-1):cover();
  get('[data-g=nextLeaf]').onclick=()=>n===7?shore():spread(n+1);
  const voice=get('[data-g=storyVoice]');
  voice.onclick=async()=>{
   if(voice.dataset.busy){cancel();voice.textContent='Read to me';delete voice.dataset.busy;return}
   voice.dataset.busy='1';voice.textContent='Stop';
   const lines=all('.chapterLines p').map(row=>[...row.children].map(el=>({el,text:el.textContent})));
   const id=token();
   const ok=await narrate(lines,id,'shining',{unavailable:()=>flash('Choose an English voice on this device.')});
   if(id!==token())return;
   if(ok){if(n===7)shore();else spread(n+1,true)}
   else{delete voice.dataset.busy;voice.textContent='Read to me'}
  };
  if(listen)voice.click()
 }
 function shore(){
  screen('<div class="codaCover moonSea"><small>At the edge of Treasure Cove</small><h2>The last print</h2><p>There is a note in the sand. I know that messy writing. It’s mine.</p>'+btn('lift','Brush away the sand','gold')+'</div>',true);
  get('[data-g=lift]').onclick=()=>{
   if(reached===7){p.finalRead=true;save()}
   bell(1);
   get('.moonSea').innerHTML='<small>One last message</small><h2>“Rowan, when you find me, please don’t tell me who I grow up to be.”</h2><p>Behind me, a small voice says my name.</p><div>'+extras()+'</div>';
   const ready=homeReady();
   get('.moonSea div').insertAdjacentHTML('afterbegin',btn('buildHome',ready?'Visit Rowan’s home':'House checklist','gold'));
   get('[data-g=buildHome]').onclick=()=>leave(ready?'housewarming':'checklist');
   links()
  }
 }
 function menu(){
  screen('<div class="folioMenu"><small>Three secret challenges</small><h2>Play with Rowan</h2><div class="trailTiles">'+trials.map((t,j)=>btn('trial'+j,illustration([1,6,3][j],t)+'<b>'+t+(p.trials?.includes(j)?' ✓':'')+'</b>')).join('')+'</div><p>Earn 10 stars the first time you solve each mystery.</p></div>',true);
  trials.forEach((_,j)=>get('[data-g=trial'+j+']').onclick=()=>play(j))
 }
 function play(j){
  let step=0;
  const picks=shuffled([0,1,2,3]);
  if(picks.every((x,k)=>x===k))picks.reverse();
  const knocks=Array.from({length:4},()=>Math.floor(Math.random()*3));
  const chain=shuffled([['map','mat','sat','sit'],['dot','hot','hat','cat'],['bell','sell','fell','fill']])[0];
  const names=['Low','Middle','High'];
  screen('<div class="folioMenu"><small>Rowan’s challenge</small><h2>'+trials[j]+'</h2><p class="cue" role="status"></p><div class="puzzle"></div><div class="folioFoot">'+btn('other','Other games')+'</div></div>',true);
  get('[data-g=other]').onclick=menu;
  gameGuide(get('.folioMenu'),'trial',j);
  const board=get('.puzzle');
  function win(){
   const first=grant('trials',j);
   board.innerHTML=illustration([0,6,7][j],trials[j])+btn('retryTrial','Play again','gold');
   get('[data-g=retryTrial]').onclick=()=>play(j);
   tell(['You put the clues in order.','The light across the water blinked back!','One sound changed the whole word.'][j]+(first?' +10 stars':''))
  }
  if(j===0){
   tell('Tap the pictures in story order.');
   board.classList.add('memOrder');
   board.innerHTML=picks.map(k=>btn('memory'+k,illustration(k,pages[k].title)+pages[k].title)).join('');
   all('.memOrder button').forEach((el,k)=>el.onclick=()=>{
    if(picks[k]!==step){tell('What happened just before that? Try another picture.');return}
    el.disabled=true;bell(step%3);tell(pages[step++].title+' · '+step+' of 4');
    if(step===4){board.classList.remove('memOrder');win()}
   })
  }else if(j===1){
   board.innerHTML=illustration(6,'A boat on the water')+'<div class="folioFoot">'+names.map((s,i)=>btn('knock'+i,s)).join('')+btn('modelKnock','Show again','gold')+'</div>';
   const keys=all('.puzzle button');
   async function model(){
    cancel();const id=token();step=0;tell('Watch the four signals.');keys.forEach(el=>el.disabled=true);
    for(const k of knocks){
     await delay(350);if(id!==token())return;
     keys[k].classList.add('signal');bell(k);await delay(500);keys[k].classList.remove('signal')
    }
    if(id===token()){keys.forEach(el=>el.disabled=false);tell('Send the signals back in order.')}
   }
   keys[3].onclick=model;
   keys.slice(0,3).forEach((el,k)=>el.onclick=()=>{
    bell(k);if(k!==knocks[step]){model();return}
    tell(++step+' of 4');if(step===4)win()
   });model()
  }else{
   function change(){
    const a=chain[step],b=chain[step+1],pos=[...a].findIndex((c,i)=>c!==b[i]);
    const letters=shuffled([b[pos],...shuffled([...'aeioubcfhlmst'].filter(c=>c!==b[pos]&&c!==a[pos])).slice(0,2)]);
    tell('Change one sound. Can you make “'+b+'”?');
    board.innerHTML='<div class="alchemy">'+[...a].map((c,k)=>'<span class="'+(pos===k?'change':'')+'">'+c+'</span>').join('')+'</div><div class="folioFoot">'+letters.map(c=>btn('swap',c)).join('')+'</div>'+btn('hearSwap','Hear the new word');
    get('[data-g=hearSwap]').onclick=()=>{cancel();tools.say(b,token())};
    all('[data-g=swap]').forEach(el=>el.onclick=async()=>{
     if(el.textContent!==b[pos]){el.disabled=true;tell('Try a different sound to make “'+b+'”.');return}
     all('.puzzle button').forEach(x=>x.disabled=true);
     const id=token();get('.change').textContent=b[pos];
     // A device may drop the audio end event. Never strand a correct answer.
     const model=async()=>{await clip(b[pos],id);if(id===token())await tools.say(b,id)};
     await Promise.race([model(),delay(4000)]);
     if(id!==token())return;
     cancel();
     if(++step===3)win();else change()
    })
   }change()
  }
 }
 if(action==='relic'){
  const [id,name,title,text]=relics[index];
  const first=grant('secrets',id);
  screen('<div class="spread"><div class="gemStage">'+illustration(index,name,true)+'</div><section><small>'+name+(first?' · +5 stars':'')+'</small><h2>'+title+'</h2><p>'+text+'</p><div class="gemPlay"></div></section></div><div class="folioFoot">'+btn('returnGems','Back to the gems','gold')+btn('trials','Play with Rowan')+'</div>',true);
  gemChallenge(index,tools);
  get('[data-g=returnGems]').onclick=()=>leave('gems');
  get('[data-g=trials]').onclick=menu
 }else cover()
}

// These puzzles use the objects in the painting itself and remain replayable.
function landmarkPlay(i){
 const art=$('.art');if(!art)return;
 const panel=document.createElement('div');panel.className='landmarkPlay';
 art.after(panel);
 const text=document.createElement('p');text.setAttribute('role','status');panel.append(text);
 const tell=s=>text.textContent=s;
 const put=(x,y,name,fn,label=name)=>{
  const el=document.createElement('button');el.type='button';el.className='sparkKey';
  el.style.setProperty('--xx',x+'%');el.style.setProperty('--yy',y+'%');
  el.setAttribute('aria-label',label);el.textContent=name;el.onclick=()=>fn(el);art.append(el);return el
 };
 function replay(note){
  art.querySelectorAll('.sparkKey').forEach(el=>el.disabled=true);
  tell(note+(grant('places',i)?' +5 stars':''));
  const b=document.createElement('button');b.textContent='Play again';panel.append(b);
  b.onclick=()=>{art.querySelectorAll('.sparkKey').forEach(el=>el.remove());panel.remove();landmarkPlay(i)}
 }
 if(i<4){
  const mission=[0,1,4,5][i];
  const [x,y]=[[66,44],[31,56],[65,68],[72,64]][i];
  put(x,y,'✧',()=>act('quest'+mission),'Play '+quests[mission][0]);
  tell('Tap the little star to play '+quests[mission][0]+'.');return
 }
 if(i===4){
  tell(has(0)||has(4)?'Ring the bells. Try small, large, then middle.':'Ring three bells. The treehouse holds a clue.');
  const seq=[2,0,1];let n=0;
  [[31,26],[52,23],[69,51]].forEach(([x,y],k)=>{
   put(x,y,['L','M','S'][k],el=>{
    if(!has(4)){el.classList.toggle('glint');act('bell'+k);return}
    bell(k);el.classList.toggle('glint');
    if(k!==seq[n]){n=0;tell('Start with the small bell.');return}
    if(++n===3)replay('A fourth bell rings beneath the hill.');else tell('Now ring the '+(n===1?'large':'middle')+' bell.')
   },['Large bell','Middle bell','Small bell'][k])
  });return
 }
 if(i===5){
  const chain=shuffled([['cat','hat','mat'],['bell','fell','sell'],['jam','ram','ham']])[0];
  let n=0;tell('Pick the apples in order. '+chain.join(' · '));
  shuffled(chain).forEach((w,j)=>{
   const [x,y]=[[17,22],[44,15],[80,26]][j];
   put(x,y,w,el=>{
    if(w!==chain[n]){tell('Look for “'+chain[n]+'”.'+(n<2?' Then find '+chain.slice(n+1).join(' and ')+'.':''));return}
    el.classList.add('picked');el.disabled=true;bell(n);
    if(++n===3)replay('Three rhymes in the basket!');else tell('In the basket · '+chain.slice(0,n).join(' · ')+'. Next find “'+chain[n]+'”.')
   })
  });return
 }
 if(i===6){
  const word=shuffled(['map','tap','mat','sat','sit'])[0],keys=shuffled([...word]);
  let step=0,playing=false;
  tell('Cross the water. Tap the sounds in “'+word+'” in order.');
  keys.forEach((k,j)=>{
   const [x,y]=[[22,84],[48,68],[71,56]][j];
   put(x,y,k,async el=>{
    if(playing)return;
    if(k!==word[step]){tell('Find “'+word[step]+'” next in “'+word+'”.');return}
    playing=true;el.classList.add('glint');el.disabled=true;
    try{
     ac??=new (window.AudioContext||window.webkitAudioContext)();await ac.resume();
     const node=ac.createBufferSource();
     node.buffer=await ac.decodeAudioData(Uint8Array.from(atob(previewClips[k]),c=>c.charCodeAt(0)).buffer);
     if(!art.isConnected)return;
     node.connect(ac.destination);await new Promise(resolve=>{node.onended=resolve;node.start()})
    }catch{bell(step)}
    if(!art.isConnected)return;
    playing=false;
    if(++step===word.length){replay('Across the water! Read it together · '+word);labReader.play([[{text:word}]],{owner:art,word:true})}
    else tell(word.slice(0,step).split('').join(' · ')+' … Keep going to spell “'+word+'”.')
   })
  });return
 }
 const pairs=shuffled([['hill','mill','will','wall'],['ball','fall','wall','bell'],['can','ran','man','mat']])[0];
 let left=2;tell('Light the two stones that rhyme with “'+pairs[0]+'”.');
 shuffled(pairs.slice(1)).forEach((w,j)=>{
  const [x,y]=[[18,41],[48,24],[81,45]][j];
  put(x,y,w,el=>{
   if(w===pairs[3]){tell('Listen for the end of “'+pairs[0]+'”.');return}
   el.disabled=true;el.classList.add('glint');bell(left);
   if(!--left)replay('The sun shines through the stones.');else tell('One more rhyme for “'+pairs[0]+'”.')
  })
 })
}

// A discovery is recorded on arrival. Its separate puzzle pays only on completion.
function gemChallenge(i,tools){
 const {get,btn,delay,token,cancel}=tools;
 const art=get('.spread .folioArt'),panel=get('.gemPlay'),id=relics[i][0];
 const names=['Follow the prints','Wake the fourth bell','Sail upstream','Light the stars'];
 const secrets=['A tiny print fits inside Rowan’s. It has the same bent toe.','The fourth chime comes from inside a shell.','Under the fold is a map of a shore Rowan has never seen.','The last star shines on a path across the sea.'];
 const icons=[
  '<path d="M11 31Q20 11 29 31Q31 38 20 35Q9 38 11 31"/><ellipse cx="8" cy="19" rx="3" ry="5"/><ellipse cx="16" cy="12" rx="3" ry="5"/><ellipse cx="24" cy="12" rx="3" ry="5"/><ellipse cx="32" cy="19" rx="3" ry="5"/>',
  '<path d="M5 30Q10 26 10 20Q10 8 18 8V4H22V8Q30 8 30 20Q30 26 35 30Z"/><circle cx="20" cy="33" r="4"/>',
  '<path d="M1 20L10 32H30L39 20L20 25ZM9 21L20 6V24ZM22 9V24L31 21Z"/>',
  '<path d="M20 1L25 15L39 20L25 25L20 39L15 25L1 20L15 15Z"/>'
 ];
 const points=[[[13,76],[36,48],[64,63],[86,24]],[[19,67],[49,24],[80,67]],[[16,78],[41,62],[62,39],[85,21]],[[12,62],[34,26],[54,74],[70,31],[88,60]]][i];
 const message=s=>get('.gemHint').textContent=s;
 const icon='<svg viewBox="0 0 40 40" aria-hidden="true">'+icons[i]+'</svg>';
 const solved=()=>p.gemWins?.includes(id);
 panel.innerHTML=btn('startGem',names[i]+(solved()?' · Replay':' · +10 stars'),'gold')+'<p class="gemHint" role="status"></p>';
 if(solved())message(secrets[i]);
 get('[data-g=startGem]').onclick=start;
 function start(){
  cancel();art.parentElement.querySelector('.tracePath')?.remove();
  art.classList.remove('awakened');
  panel.innerHTML='<p class="gemHint" role="status"></p><div class="gemTrack"></div>';
  const track=get('.gemTrack'),layer=document.createElement('div');
  layer.className='tracePath';art.after(layer);
  const chain=shuffled([['map','mat','sat','sit'],['cat','hat','hot','dot'],['hop','top','tap','map']])[0];
  const phrase=shuffled([['The','boat','sails','upstream.'],['A','fox','folds','paper.'],['The','river','runs','backward.']])[0];
  const rhyme=shuffled([['night','light','bright','sight','net','sat'],['ball','tall','wall','fall','bell','fill'],['red','bed','led','fed','rod','lid']])[0];
  const labels=[chain,['Low','Mid','High'],phrase,rhyme.slice(1)][i];
  const order=i===1?Array.from({length:4},()=>Math.floor(Math.random()*3)):i===3?[0,1,2]:[0,1,2,3];
  const spots=i===1?points:shuffled(points);
  const keys=labels.map((word,j)=>{
   const el=document.createElement('button');el.className='traceKey';el.innerHTML=icon+'<span>'+word+'</span>';
   el.style.left=spots[j][0]+'%';el.style.top=spots[j][1]+'%';el.onclick=()=>pick(j);
   layer.append(el);return el
  });
  let n=0;
  function hint(){
   message([n?'Change one sound. Find “'+chain[n]+'”.':'Start on “'+chain[0]+'”. Follow the prints one sound at a time.','Repeat the four chimes in order.','Tap the boats to build a sentence. Start with the capital letter.','Light three stars that rhyme with “'+rhyme[0]+'”.'][i])
  }
  async function model(){
   cancel();const stamp=token();n=0;track.textContent='';
   keys.forEach(k=>k.disabled=true);get('[data-g=ringAgain]').disabled=true;
   message('Watch the bells. Remember the order.');
   for(const j of order){
    await delay(260);if(!layer.isConnected||stamp!==token())return;
    keys[j].classList.add('litGem');bell(j);await delay(500);keys[j].classList.remove('litGem')
   }
   if(!layer.isConnected||stamp!==token())return;
   keys.forEach(k=>k.disabled=false);get('[data-g=ringAgain]').disabled=false;hint()
  }
  function pick(j){
   const key=keys[j];
   if(i===1)bell(j);
   if(i===3?j>2:j!==order[n]){
    if(i===1){model();return}
    message(i===0?'Look for “'+chain[n]+'”.':i===2?'Try “'+phrase[n]+'” next.':'Listen to the ending of “'+rhyme[0]+'”.');
    if(!calm())key.animate([{translate:'-50% -50%'},{translate:'-41% -50%'},{translate:'-50% -50%'}],{duration:240});return
   }
   if(i!==1){key.disabled=true;key.classList.add('litGem');bell(n%3)}
   const bit=document.createElement('span');bit.textContent=labels[j];track.append(bit);
   if(++n<order.length){hint();return}
   keys.forEach(k=>k.disabled=true);
   art.classList.add('awakened');layer.classList.add('traced');
   get('[data-g=ringAgain]')?.remove();
   const first=grant('gemWins',id);
   message((first?'+10 stars · ':'')+secrets[i]);
   panel.insertAdjacentHTML('beforeend','<div class="row">'+btn('againGem','Play again')+(p.gemWins.length===4?btn('openTide','The eighth shadow','gold'):'')+'</div>');
   get('[data-g=againGem]').onclick=()=>{layer.remove();start()};
   const tide=get('[data-g=openTide]');if(tide)tide.onclick=()=>{tools.dialog.close();paint('ending')}
  }
  hint();
  if(i===1){
   panel.insertAdjacentHTML('beforeend',btn('ringAgain','Show again'));
   get('[data-g=ringAgain]').onclick=model;model()
  }
 }
}
