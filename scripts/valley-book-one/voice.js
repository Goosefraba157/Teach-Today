'use strict';
// Original questions, shared by the sample and offline editions.
const questions=[
 'I wonder what this cat is up to?',
 'What can help a cut lip?',
 'What will Pam do with the jam?',
 'Can Nick get the win?'
];
const soundParts={cat:['c','a','t'],up:['u','p'],cut:['c','u','t'],lip:['l','i','p'],
 Pam:['P','am'],jam:['j','am'],Nick:['N','i','ck'],get:['g','e','t'],win:['w','i','n']};
let endPreview=()=>{};
function attachQuestion(card,i){
 const line=questions[i],synth=window.speechSynthesis;
 const words=Array.from(line.matchAll(/\w+\??/g));
 const panel=card.querySelector('.question');
 panel.innerHTML='<div class="speaker"><button class="listen">Hear Rowan</button><div class="tiles"></div></div>'+
 '<div class="phrase">'+words.map(([token])=>'<button>'+token+'</button>').join(' ')+'</div>';
 const listen=panel.querySelector('.listen'),tiles=panel.querySelector('.tiles');
 const buttons=[...panel.querySelectorAll('.phrase button')];
 const buffers=new Map();
 let serial=0,source,speech,timer,active=false;
 const mark=n=>buttons.forEach((el,j)=>el.classList.toggle('lit',n===j));
 const hint=()=>{tiles.textContent='Tap a word'};
 function stop(keep=false){
  serial++;clearTimeout(timer);
  if(source){source.onended=null;source.stop();source=null}
  if(speech){speech.onend=speech.onerror=speech.onboundary=null;synth.cancel();speech=null}
  mark(-1);active=false;listen.classList.remove('busy');listen.textContent='Hear Rowan';
  if(!keep)hint();else for(const tile of tiles.children)tile.classList.remove('joined')
 }
 function start(){
  stop();active=true;listen.classList.add('busy');listen.textContent='Stop';return serial
 }
 function speak(text,n,id){
  const local=synth?.getVoices().filter(v=>v.localService&&/^en\b/i.test(v.lang))||[];
  const voice=local.find(v=>v.lang==='en-US')||local[0];
  if(!voice){
   // A device without offline speech can still follow the question and play recorded sounds.
   let j=n??0;
   function step(){
    if(id!==serial)return;
    if(j===buttons.length||(n!=null&&j>n)){stop(n!=null&&tiles.children.length>0);return}
    mark(j++);timer=setTimeout(step,500)
   }
   step();if(!tiles.children.length)tiles.textContent='No local voice';return
  }
  const u=speech=new SpeechSynthesisUtterance(text);
  u.voice=voice;u.lang=voice.lang;u.rate=.85;
  // Some offline voices omit word boundaries. Cancel the paced guide on the first real word.
  let guide;
  u.onstart=()=>{
   if(id!==serial)return;
   mark(n??0);
   if(n!=null)return;
   function advance(j){
    if(id!==serial||j>=words.length)return;
    guide=setTimeout(()=>{
     if(id!==serial)return;
     mark(j);advance(j+1)
    },180+words[j-1][0].length*46)
   }
   advance(1)
  };
  u.onboundary=e=>{
   if(id!==serial||n!=null||e.name==='sentence')return;
   if(e.charIndex>0)clearTimeout(guide);
   mark(words.filter(w=>w.index<=e.charIndex).length-1)
  };
  u.onend=()=>{if(id===serial)stop(n!=null&&tiles.children.length>0)};
  u.onerror=()=>{if(id===serial){stop();tiles.textContent='Tap to retry'}};
  timer=setTimeout(()=>{if(id===serial)stop()},10000);
  synth.speak(u)
 }
 function read(){speak(line,null,start())}
 function show(parts){
  tiles.replaceChildren(...parts.map(part=>{
   const el=document.createElement('button');
   el.className=part==='am'?'glue':/^[aeiou]$/.test(part)?'vowel':'consonant';
   el.textContent=part;el.setAttribute('aria-label','Hear '+part);
   return el
  }))
 }
 async function tap(n,only){
  const restore=only!=null&&tiles.children[only]===document.activeElement;
  const id=start(),word=words[n][0].replace('?',''),parts=soundParts[word];
  mark(n);
  if(!parts){speak(word,n,id);return}
  show(parts);
  if(restore)tiles.children[only].focus({preventScroll:true});
  [...tiles.children].forEach((el,k)=>el.onclick=()=>tap(n,k));
  try{
   ac??=new (window.AudioContext||window.webkitAudioContext)();
   await ac.resume();
   const sounds=await Promise.all(parts.map(part=>{
    const key=part.toLowerCase();
    if(!buffers.has(key)){
     const bytes=Uint8Array.from(atob(previewClips[key]),ch=>ch.charCodeAt(0));
     buffers.set(key,ac.decodeAudioData(bytes.buffer))
    }
    return buffers.get(key)
   }));
   function play(k){
    if(id!==serial)return;
    if(k===parts.length){
     [...tiles.children].forEach(el=>el.classList.add('joined'));
     timer=setTimeout(()=>speak(word,n,id),220);return
    }
    const el=tiles.children[k];el.classList.add('sounding');
    source=ac.createBufferSource();source.buffer=sounds[k];source.connect(ac.destination);
    source.onended=()=>{
     if(id!==serial)return;
     source=null;el.classList.remove('sounding');
     if(only==null)play(k+1);
     else stop(true)
    };
    source.start()
   }
   play(only??0)
  }catch{
   if(id===serial){stop();tiles.textContent='Sound unavailable'}
  }
 }
 buttons.forEach((el,n)=>{
  if(soundParts[words[n][0].replace('?','')])el.className='decode';
  el.onclick=()=>tap(n)
 });
 card.stopQuestion=stop;hint();listen.onclick=()=>active?stop():read();
 const hide=()=>{if(document.hidden)stop()};
 document.addEventListener('visibilitychange',hide);
 endPreview=()=>{stop();document.removeEventListener('visibilitychange',hide);endPreview=()=>{}};
 synth?.getVoices();
 if(p.narrate!==false)timer=setTimeout(read,calm()?80:1180)
}
