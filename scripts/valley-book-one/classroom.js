'use strict';
// Only the active MessagePort can update this attempt. Older reads have no
// reliable provenance. Preserve their awards, never infer a native finish.
const missionDone=r=>localEdition?!!r?.lab:!!r?.reads;
const skills=['Short vowels','Bonus letters and all','Glued sounds','Base words and suffixes'];
const guidance=['Say each sound. Now slide them together.','Look for a double letter at the end. Try one sound for the pair.','Keep the glued sounds together as you blend.','Look for an ending. Read the base first, then add the ending.'];
const measures=['help','questions','firstCorrect','eventualCorrect','responses','models','guided','comprehension','retell','assisted'];
function archiveAttempt(r){
 if(r.metrics){
  r.totals??={};
  for(const k of measures)r.totals[k]=(r.totals[k]||0)+r.metrics[k]
 }
 delete r.metrics;delete r.checkpoint
}
function lessonSession(r,b,port){
 const contentVersion=b.contentVersion;
 if(!r.checkpoint||r.checkpoint.contentVersion!==contentVersion||r.checkpoint.version!==1){
  archiveAttempt(r);r.attemptNo=(r.attemptNo||0)+1
 }
 const attempt=r.attemptNo;
 port.postMessage({event:'resume',id:b.id,version:1,attempt,contentVersion,state:r.checkpoint?.state,metrics:r.metrics});
 return data=>{
  const {state,metrics}=data;
  if(data.version!==1||data.attempt!==attempt||data.contentVersion!==contentVersion||!state||!metrics)return;
  if(!['warm','reader','practice'].includes(state.phase)||JSON.stringify(state).length>16384)return;
  if(!measures.every(k=>Number.isSafeInteger(metrics[k])&&metrics[k]>=0&&metrics[k]<1000000))return;
  if(metrics.firstCorrect>metrics.eventualCorrect||metrics.eventualCorrect>metrics.questions||metrics.questions>metrics.responses)return;
  r.checkpoint={version:1,attempt,contentVersion,state};
  r.metrics=Object.fromEntries(measures.map(k=>[k,metrics[k]]));save()
 }
}
function waypoint(r){
 const s=r?.checkpoint?.state;
 if(!s)return '';
 if(s.phase==='reader')return 'Sentence '+(s.line+1);
 if(s.phase==='warm')return 'Warm-up '+(s.stage+1);
 return 'Practice '+(s.task+1)
}
function reportRow(r){
 if(!r)return 'No activity yet';
 const total=k=>(r.totals?.[k]||0)+(r.metrics?.[k]||0);
 const text=['Full lessons '+(r.finishes??(r.lab?'✓':'0')),'Text only · '+(r.selfReads||0)+' self-reported'];
 if(waypoint(r))text.push('Resume · '+waypoint(r));
 if(r.legacyReads||r.reads&&!r.finishes)text.push('Earlier reading details unavailable');
 if(r.metrics||r.totals){
  const questions=total('questions');
  text.push('Help requests '+total('help')+' · '+(r.requested||[]).length+' distinct words',
   'Read-aloud attempts '+total('assisted')+' · Scoop models '+total('models'),
   'Guided practice completed '+total('guided')+' · Comprehension completed '+total('comprehension')+' · Retells confirmed '+total('retell'),
   questions?'First try '+total('firstCorrect')+'/'+questions+' · Eventually '+total('eventualCorrect')+'/'+questions+' · '+total('responses')+' responses':'Questions not attempted')
 }else text.push('Native help and answer details unavailable');
 if(r.attempts||r.help)text.push('Valley extras · '+r.help+' hints · '+r.correct+' correct in '+r.attempts+' responses');
 return text.join('<br>')
}

// Serialized into the reviewed native Book 1 documents only. Do not read
// unrelated storage or replay student actions to rebuild scores.
function checkpointBridge(port,launch){
 const {attempt,contentVersion,id,state:s}=launch;
 const metrics=launch.metrics||{help:0,questions:0,firstCorrect:0,eventualCorrect:0,responses:0,models:0,guided:0,comprehension:0,retell:0,assisted:0};
 const solved=new Set(s?.solved||[]);
 const practice=get('practice'),reader=get('reader'),next=get('continue46');
 let last='',finished=false;
 const phase=()=>!practice.hidden?'practice':!reader.hidden?'reader':'warm';
 const selected=()=>[...document.querySelectorAll('#activity .piece.used,#activity .scoop46.used')].length;
 function publish(){
  if(finished||reads>0)return;
  const state={phase:phase(),stage,page,line:lineIndex,task,furthest,tries,solved:[...solved],
   found:[...foundWords],rings:[...circled],bonus:[...bonusFound],bonusOn,modelUses,
   seen:[...seen],hidden:[...hiddenScenes],movie,colors,guided,score,earned:[...earned],
   suffix:!!document.querySelector("#activity .suffixTap.ring"),used:selected(),ready,layout:get('viewSize').value,mode:readChoice};
  const signature=JSON.stringify([state,metrics]);
  if(signature===last)return;
  last=signature;port.postMessage({event:'progress',version:1,id,attempt,contentVersion,state,metrics})
 }
 if(s){
  stage=s.stage;page=s.page;lineIndex=s.line;task=s.task;furthest=s.furthest;
  tries=s.tries;bonusOn=s.bonusOn;modelUses=s.modelUses;score=s.score;
  for(const [set,list] of [[earned,s.earned],[foundWords,s.found],[circled,s.rings],[bonusFound,s.bonus],[seen,s.seen],[hiddenScenes,s.hidden]]){
   set.clear();for(const value of list)set.add(value)
  }
  movie=s.movie;guided=s.guided;colors=s.colors;
  paintScore();
  const picker=get('viewSize');picker.value=s.layout;picker.dispatchEvent(new Event('change'));
  if(s.mode==='all')document.querySelector('#readMode button[value=all]').click();
  render();
  if(s.phase==='warm')warmup(stage);
  else{
   enterReader();
   if(s.phase==='practice'){
    openCheck();
    if(s.suffix)document.querySelector('#activity .suffixTap')?.click();
    // Partial sequences keep their native private index. Restore that index
    // with audio suppressed before attaching observation or award hooks.
    if(s.used&&(task<huntStep||task>=scoopStart&&task<questionStart)){
     const oldPrepare=prepare,oldEnglish=hasEnglish;
     try{
      prepare=()=>{throw Error('restoring')};hasEnglish=()=>false;
      Array.from(document.querySelectorAll('#activity .piece,#activity .scoop46')).slice(0,s.used).forEach(el=>el.click())
     }finally{prepare=oldPrepare;hasEnglish=oldEnglish}
    }
    if(s.ready&&task>=questionStart&&task<retellStart){
     const q=task-questionStart;
     document.querySelectorAll('#activity .answer').forEach((el,j)=>{
      el.disabled=j!==questions[q][2];el.classList.toggle('correct',!el.disabled)
     });
     allow('Next →')
    }
    if(task===finalStep&&s.ready){clearRetell();next.hidden=false;allow('I retold the story →')}
   }else{selectLine();followLine()}
  }
 }
 const help=recordHelp;
 recordHelp=function(...args){help(...args);metrics.help++;publish()};
 document.addEventListener('click',e=>{
  const answer=e.target.closest('#activity .answer');
  const q=task-questionStart,wasReady=ready,prior=task;
  if(answer&&!ready&&q>=0&&task<retellStart&&!solved.has(q)){
   if(!tries[q])metrics.questions++;
   metrics.responses++;
   if([...answer.parentElement.children].indexOf(answer)===questions[q][2]){
    if(!tries[q])metrics.firstCorrect++;
    solved.add(q);metrics.eventualCorrect++
   }
  }
  if(e.target===next&&wasReady){
   if(prior===questionStart-1)metrics.guided=1;
   if(prior===retellStart-1)metrics.comprehension=1;
   if(prior===finalStep){metrics.retell=1;publish();finished=true}
  }
 },true);
 const update=()=>{
  if(get('narrate').getAttribute('aria-pressed')==='true')metrics.assisted=1;
  metrics.models=modelUses;publish()
 };
 document.addEventListener('click',update);
 document.addEventListener('change',update);
 new MutationObserver(update).observe(get('lineCount'),{childList:true,subtree:true,characterData:true});
 new MutationObserver(update).observe(next,{attributes:true,attributeFilter:['hidden','disabled']});
 new MutationObserver(update).observe(get('narrate'),{attributes:true,attributeFilter:['aria-pressed']});
 publish();document.documentElement.dataset.resumed='yes'
}

function daily(){
 const i=next()<0?p.last:next(),r=record(i);
 const practice=view==='studio';
 const wordButtons=Object.entries(p.words||{}).filter(([w])=>/^[a-z]{2,20}$/.test(w))
  .map(([w,v],n)=>({w,v,n})).filter(({v})=>!v.easy).sort((a,b)=>a.v.tries-b.v.tries).slice(0,3);
 return '<section class="page dayStage"><article class="dayCard enter"><div class="dayArt art'+[1,2,0,3][i]+'"><i></i></div><section class="stack"><small>'+
 (practice?'Practice with Rowan':p.assigned===i?'Teacher pick':'Today’s adventure')+' · 1.'+(i+3)+'</small><h1>'+book[i].title+'</h1><p>'+
 (r.checkpoint?'Your place is saved. '+waypoint(r)+'. ':r.steps?.length?'We’ve practiced here before. ':'')+guidance[i]+'</p>'+
 (practice?button('coach'+i,'Teach Rowan','gold')+button('games'+i,'Play story games')+button('missions','Valley missions'):button('start'+i,r.checkpoint?'Continue my adventure':'Begin my adventure','gold'))+
 (wordButtons.length?'<h3>One quick word?</h3><div class="row">'+wordButtons.map(({w,n})=>button('review'+n,w,'light')).join('')+'</div>':'')+
 '<div class="row">'+(practice?button('pocket','All my words'):button('studio','Practice'))+button('map','Explore','light')+'</div>'+
 (practice?'<details><summary>Choose a skill</summary><div class="row">'+skills.map((label,k)=>button('coach'+k,label+(p.coached?.includes(k)?' ✓':''))).join('')+'</div></details>':'')+'</section></article></section>'
}
function reportWords(profile){
 const words=Object.entries(profile.words||{}).filter(([w])=>/^[a-z]{2,20}$/.test(w));
 return words.length?'<details><summary>My words · '+words.length+'</summary>'+words.map(([w,r])=>'<p><b>'+w+'</b> · '+(r.source!=null?'From 1.'+(r.source+3)+' · ':'')+r.tries+' turns · '+(r.easy?'Feels easier':r.tries?'Practice later':'Saved')+'</p>').join('')+'</details>':''
}

// Use exactly the same group boundaries as the story games.
let coaching;
function coachDeck(i){
 const focus=[/^[aeiou]$/,/^(ll|ff|all)$/,/^(am|an|all)$/,null][i];
 return deckFor(i)[0].map(word=>{
  const {parts,suffix}=splitCard(word,i);
  const target=i===3?(suffix?parts.length:-1):parts.findIndex(c=>focus.test(c));
  return {word,target,parts:suffix?[...parts,suffix]:parts}
 }).filter(card=>card.target>=0&&card.parts.length>1)
}
function coachPage(){
 const {i,cards,turn}=coaching,card=cards[turn];
 const prompt=['Which card has the short vowel?','Which card has two l’s or two f’s?','Which sounds stay glued together?','Which card is the suffix?'][i];
 return '<section class="page dayStage"><article class="dayCard enter"><div class="dayArt art'+[1,2,0,3][i]+'"><i></i></div><section class="stack"><small>Teach Rowan · '+skills[i]+'</small>'+
 (card?'<h1>'+card.word+'</h1><p id="coachPrompt" role="status">'+prompt+'</p><div class="row lessonTiles">'+card.parts.map((part,k)=>button('tile'+k,part,'light')).join('')+'</div><div class="row">'+button('modelCard','Hear the word')+'<button data-a="coachNext" class="gold" hidden>Next →</button></div><small>Word '+(turn+1)+' of '+cards.length+'</small>':'<h1>Thanks, partner!</h1><p>We practiced '+cards.length+' words. Let’s look for them in our story.</p>'+button('start'+i,'Open the story','gold')+button('coach'+i,'Play again'))+button('studio','Back to practice','light')+'</section></article></section>'
}
function coachAction(a,n){
 if(/^coach[0-3]$/.test(a)){
  const cards=shuffled(coachDeck(n)).slice(0,3);
  if(!cards.length){playValley('games'+n,n);return true}
  coaching={cards,turn:0,i:n};paint('teach');return true
 }
 if(view!=='teach')return false;
 const card=coaching.cards[coaching.turn];
 if(!card)return false;
 const hear=()=>labReader.play([[{text:card.word}]],{owner:game,word:true});
 if(a==='modelCard'){hear();return true}
 if(a.startsWith('tile')){
  const right=n===card.target;
  $('#coachPrompt').textContent=right?'That’s it! Now read the whole word.':guidance[coaching.i];
  if(right){
   $('.dayArt').classList.add('delighted');
   game.querySelectorAll('.lessonTiles button').forEach((el,i)=>{el.disabled=true;el.classList.toggle('hit',i===n)});
   $('[data-a=coachNext]').hidden=false;hear()
  }
  return true
 }
 if(a==='coachNext'&&!$('[data-a=coachNext]').hidden){
  if(++coaching.turn===coaching.cards.length)grant('coached',coaching.i);
  paint('teach');return true
 }
 return false
}
