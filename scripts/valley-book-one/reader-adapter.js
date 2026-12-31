'use strict';
// Provide the lesson reader with its own story and playbar elements without
// wrapping any visible text. Each line is a sentence of one or more phrases.
const labReader=(()=>{
 const menu=/*pace*/null;
 const ui=document.createElement('div');
 ui.innerHTML=menu+'<div id="story"></div><div id="playbar"></div><div id="voiceWarning"></div><div id="warm" hidden></div>';
 const get=id=>ui.querySelector('#'+id),story=get('story');
 const rates=[...get('pace').querySelectorAll('button')];
 const fallback=rates.find(el=>el.getAttribute('aria-pressed')==='true');
 const choice=()=>rates.find(el=>el.dataset.rate===p.readPace)||fallback;
 let speed=Number(fallback.dataset.rate),scope,playing,spoken,narrating,turn=0,timer,lineIndex=0;
 const page=3,readChoice='all',tour=false,selectLine=()=>{},award=()=>{};
 let job=null;
 function finish(success){
  clearTimeout(timer);turn++;playing=null;narrating=false;
  const old=job;job=null;
  if(!old)return;
  clearInterval(old.watch);old.utterance=null;
  old.clear?.();old.resolve(success);
  if(old.speaking)window.speechSynthesis.cancel()
 }
 function stop(){if(job?.started)finish(false);else turn++}
 function setNarrating(on){narrating=on;if(!on)finish(true)}
 // Only the imported player's inter-phrase timer uses this local alias.
 // Keep the lesson rate, voice, phrase boundaries and relative punctuation.
 const setTimeout=(fn,ms)=>window.setTimeout(fn,Math.round(ms*.32));
 const speechSynthesis={speak(u){
  const current=job,native=window.speechSynthesis;
  current.started=true;current.speaking=true;current.utterance=u;
  const end=u.onend,error=u.onerror;
  const part=playing?current.lines[playing.i][playing.j]:current.lines[0][0];
  const active=()=>job===current&&current.utterance===u;
  let started=false,idle=0,last=performance.now();
  function done(failed=false){
   if(!active())return;
   clearInterval(current.watch);current.utterance=null;current.speaking=false;
   if(failed){error?.();if(job===current)finish(false)}else end()
  }
  current.show?.(part,u);
  if(!active())return;
  u.onstart=()=>{started=true;last=performance.now()};
  u.onboundary=e=>{if(active()){started=true;last=performance.now();current.boundary?.(part,e)}};
  u.onend=()=>done();
  u.onerror=()=>done(true);
  // Keep a strong reference through playback. On devices that drop the end
  // event, wait for a stable idle engine. Late callbacks cannot advance twice.
  const limit=Math.max(4600,1800+u.text.length*130/u.rate);
  current.watch=setInterval(()=>{
   if(!active())return;
   const elapsed=performance.now()-last;
   if(native.speaking===true){started=true;idle=0}
   else if(native.speaking===false&&!native.pending&&started&&++idle>=3){done();return}
   if(elapsed>limit){
    const wasPlaying=started;
    current.speaking=false;done(!wasPlaying);
    native.cancel()
   }
  },100);
  try{if(native.paused)native.resume();native.speak(u)}catch{done(true)}
 }};
 /*lesson playback*/
 function play(lines,opts={}){
  finish(false);
  if(!window.speechSynthesis?.getVoices().some(v=>v.localService&&v.lang.startsWith('en'))){
   opts.unavailable?.();return Promise.resolve(false)
  }
  choice().click();
  story.replaceChildren();
  for(const line of lines){
   const row=document.createElement('div');row.className='sentence';
   for(const item of line){
    const el=document.createElement('span');el.className='phrase';el.textContent=item.text;row.append(el)
   }
   story.append(row)
  }
  return new Promise(resolve=>{
   job={...opts,lines,resolve};
   if(opts.word)whole(lines[0][0].text,()=>finish(true),opts.rate,()=>finish(false));
   else readFrom(0,lines.length===1?"sentence":"story")
  })
 }
 function settings(){
  const nav=document.querySelector('#pace');
  if(!nav)return;
  const buttons=[...nav.querySelectorAll('button')];
  function show(){buttons.forEach(el=>el.setAttribute('aria-pressed',el.dataset.rate===choice().dataset.rate))}
  buttons.forEach(el=>el.onclick=()=>{p.readPace=el.dataset.rate;save();show()});
  show()
 }
 // A hold shows the lesson's own letter groups only for words the decks
 // classify as decodable. Never guess sound groups for general vocabulary.
 function colors(word){
  const key=word.toLowerCase();
  if(!book.some((_,i)=>deckFor(i)[0].some(w=>w.toLowerCase()===key)))return [];
  const groups=chunks(key).map(part=>[part,cardColor(part)]);
  if(ending(key))groups.push([ending(key),'ending']);
  return groups
 }
 return {play,menu,settings,colors,stop:owner=>{if(!owner||job?.owner===owner)finish(false)},busy:()=>!!job};
})();
