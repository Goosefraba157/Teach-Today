'use strict';
// Original story. Each panel belongs to the corresponding AB passage ID.
// Recognition words are read whole. The mentor is never shown or heard.
const pagesOfRowan=[
 {title:'The red dot',lines:['I am Rowan.|I am a red fox.','I had a map|in my red bag.','A red dot|was on the map.','I did not|put it there.','Who did?'],extra:'Rowan am my put there who',focus:'dot',meaning:'A small round mark.',ask:'What was new on the map?',choices:['A red dot','A rip','A wet spot'],retell:'Show where the dot was. Why did it surprise Rowan?'},
 {title:'The silent bell',lines:['I ran up|the hill.','By the mill,|a bell hung|on a wall.','I hit the bell.|Not a sound!','I hit it|with a rock.','Still not a sound.'],extra:'ran by hung sound still',focus:'wall',meaning:'A row of stones built up high.',ask:'What was odd about the bell?',choices:['It made no sound','It fell off','It was red'],retell:'Where was the bell? Tell what Rowan tried twice.'},
 {title:'The tin can',lines:['I had a look|in the bell.','A tin can|was in it!','The can|was in a jam.','I had to tug|and tug.','Out it came|with a big bang!'],extra:'look to out came bang',focus:'jam',meaning:'Here, a jam means something is stuck.',ask:'What was stuck inside the bell?',choices:['A tin can','A fan','A rock'],retell:'How did Rowan get the can out? What changed?'},
 {title:'The second dot',lines:['I tip the can.|Out pops a boat.','It hits my paw|and tips on its side.','It has|a red dot.','The bell rings.|The dot on my map|is gone!','I know this boat.|I made it|this morning.','So how did it get|in a can|I hid as a kit?'],extra:'boat out paw has its side rings my is gone know made morning so how as',focus:'pops',meaning:'Comes out suddenly.',ask:'Why does the boat puzzle Rowan?',choices:['She made it long after hiding the can','It has no dot','She lost her map'],retell:'Tell the story from the first red dot to the last. What is still a mystery?'}
];
const openPage=i=>!!book[i]&&missionDone(p.records[book[i].id]);
function chapterNotice(i){
 const b=pagesOfRowan[i];
 return '<div class="unlock">'+chapterImage(i)+'<div><small>Rowan’s story · '+(i+1)+' of 4</small><h3>'+b.title+'</h3>'+button('chapter'+i,record(i).reads===1?'Read the new page':'Read again')+'</div></div>'
}
function chapterImage(i){
 return '<div class="chapterArt" role="img" aria-label="'+pagesOfRowan[i].title+'" style="--crop:'+['0 0','100% 0','0 100%','100% 100%'][i]+'"></div>'
}
function tellRowan(start,tools){
 const {dialog,get,all,btn,cancel,say,clip,delay,token,tell}=tools;
 dialog.classList.add('storyBook');
 dialog.setAttribute('aria-label','Rowan and the silent bell');
 function contents(){
  cancel();
  dialog.innerHTML='<div class="arcSky"><button data-g="close">Close</button><small>Book I · Final story</small><h2>Rowan and the Silent Bell</h2></div><div class="arcBody"><p class="cue">Each first read opens its matching page.</p><div class="gameGrid">'+pagesOfRowan.map((b,i)=>btn('leaf'+i,(openPage(i)?chapterImage(i):'<span class="sealGem">◆</span>')+'<span>1.'+(3+i)+' · '+(openPage(i)?b.title:'Read '+book[i].title)+'</span>','gameTile')).join('')+'</div></div>';
  if(count()===4){
   get('.arcBody').insertAdjacentHTML('afterbegin','<div class="arcRow">'+btn('collected','Read the whole story','gold')+btn('hiddenMap','Story gems')+'</div>');
   get('[data-g=collected]').onclick=()=>coda('collection',0,tools);
   get('[data-g=hiddenMap]').onclick=()=>{dialog.close();act('gems')}
  }
  all('.gameTile').forEach((el,i)=>el.onclick=()=>{
   if(openPage(i))chapter(i);else{dialog.close();act('start'+i)}
  })
 }
 function chapter(i){
  if(!openPage(i))return contents();
  cancel();
  const b=pagesOfRowan[i],whole=new Set(('i a and the his was '+b.extra).toLowerCase().split(' '));
  const terms=b.lines.flatMap(line=>line.split('|'));
  const prose=b.lines.map(line=>'<p>'+line.split('|').map(s=>
   '<span class="phraseUnit">'+s.split(' ').map(w=>btn('term',w,'term')).join(' ')+'<button data-g="curve" aria-label="Hear this phrase"><svg viewBox="0 0 100 18" preserveAspectRatio="none"><path d="M1 1C12 20 83 20 99 1"/></svg></button></span>').join(' ')+'</p>').join('');
  dialog.innerHTML='<div class="bookHead">'+btn('contents','‹ Pages')+'<b>Rowan · 1.'+(3+i)+'</b>'+btn('close','Close')+'</div><div class="arcBody chapter"><div>'+chapterImage(i)+'<h3>'+b.title+'</h3><div class="arcRow">'+btn('readPage','Hear page')+btn('pausePage','Stop')+'</div><p class="cue" role="status">Tap a word or a curve.</p><div class="blendPane"></div></div><div class="prose" style="--size:'+p.size+'px">'+prose+'</div></div><div class="review"><details><summary>Word study · '+b.focus+'</summary><p>'+b.meaning+'</p><p>Extra words · '+b.extra+'</p></details><details><summary>Mind movie & retell</summary><p>'+b.retell+'</p></details><details><summary>Check the story</summary><p>'+b.ask+'</p><div class="arcRow">'+shuffled(b.choices).map(c=>btn('checkLeaf',c)).join('')+'</div><p role="status" class="leafResult"></p></details><div class="arcRow">'+btn('turn',openPage(i+1)?'Next page →':i===3&&count()===4?'The last clue':'All pages','gold')+'</div></div>';
  dialog.scrollTop=0;
  const cards=get('.blendPane'),groups=all('.phraseUnit');
  function stop(){
   cancel();cards.replaceChildren();all('.lit').forEach(el=>el.classList.remove('lit'));
   tell('Tap a word or a curve.');return token()
  }
  get('[data-g=contents]').onclick=contents;
  get('[data-g=pausePage]').onclick=stop;
  get('[data-g=turn]').onclick=()=>{
   if(openPage(i+1))chapter(i+1);
   else if(i===3&&count()===4){dialog.close();paint('ending')}
   else contents()
  };
  all('[data-g=checkLeaf]').forEach(el=>el.onclick=()=>{
   get('.leafResult').textContent=el.textContent===b.choices[0]?'Yes. Show where you found the clue.':'Look back at the story. Try again.'
  });
  get('[data-g=readPage]').onclick=()=>{
   const id=stop();
   const rows=all('.prose p').map(row=>[...row.querySelectorAll('.phraseUnit')].map(el=>({text:terms[groups.indexOf(el)],el})));
   tools.narrate(rows,id,'lit')
  };
  all('[data-g=curve]').forEach((el,n)=>el.onclick=()=>tools.narrate([[{text:terms[n],el:groups[n]}]],stop(),'lit'));
  all('.term').forEach(el=>el.onclick=async()=>{
   const id=stop();
   const w=el.textContent.toLowerCase().replace(/[^a-z]/g,'');
   el.classList.add('lit');
   const suffix=i===3&&['pops','hits','tips','rings'].includes(w);
   const stem=suffix?w.slice(0,-1):w;
   const parts=whole.has(w)?[]:splitCard(stem,i).parts;
   cards.innerHTML=parts.map(k=>btn('phoneme',k,/^(am|an|all)$/.test(k)?'glue':/^[aeiou]$/.test(k)?'vowel':'consonant')).join('')+
    (suffix?btn('suffix','s','ending'):'');
   async function blend(turn=id){
    if(suffix){await say(stem,turn);await delay(350)}
    if(turn===token())await say(w,turn);
    if(turn===token())el.classList.remove('lit')
   }
   const tiles=all('[data-g=phoneme]');
   tiles.forEach((tile,j)=>tile.onclick=()=>{
    cancel();all('.sounding').forEach(t=>t.classList.remove('sounding'));clip(parts[j],token())
   });
   if(suffix)get('.ending').onclick=()=>{cancel();blend(token())};
   for(const [j,k] of parts.entries()){
    if(id!==token())return;
    tiles[j].classList.add('sounding');await clip(k,id);tiles[j].classList.remove('sounding')
   }
   if(parts.length){
    tiles.forEach(t=>t.classList.add('joined'));await delay(220);
    tiles.forEach(t=>t.classList.remove('joined'))
   }
   if(id===token())await blend()
  })
 }
 if(start==null)contents();else chapter(start)
}
