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
  old.clear?.();old.resolve(success);
  if(old.speaking)window.speechSynthesis.cancel()
 }
 function stop(){if(job?.started)finish(false);else turn++}
 function setNarrating(on){narrating=on;if(!on)finish(true)}
 const speechSynthesis={speak(u){
  const current=job;
  current.started=true;current.speaking=true;
  const end=u.onend,error=u.onerror;
  const part=playing?current.lines[playing.i][playing.j]:current.lines[0][0];
  // Some device voices omit start events. Apply the cue when queued.
  current.show?.(part,u);
  u.onstart=()=>{};
  u.onboundary=e=>{if(job===current)current.boundary?.(part,e)};
  u.onend=()=>{if(job===current){current.speaking=false;end()}};
  u.onerror=()=>{if(job===current){current.speaking=false;error()}};
  window.speechSynthesis.speak(u)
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
