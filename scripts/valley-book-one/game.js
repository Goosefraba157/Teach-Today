'use strict';
const $=s=>document.querySelector(s), game=$('#game'), canvas=$('#air'), ctx=canvas.getContext('2d');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const names=['Alex','Sam','Riley'];
const sites=[
 ['Blossom Tree',18,47,21,32,'room','0 0','“Master Morrocoy never marked a path in ink. Hold this paper to the light.”'],
 ['Whispering Fields',24,72,29,68,'path','0 0','“A ribbon tied to a signpost. Someone wanted us to find this.”'],
 ['Pebblebrook',51,66,47,59,'path','100% 0','“That boat is sailing upstream. Care to explain that?”'],
 ['Lantern Woods',81,32,58,28,'path','0 100%','“The lamps aren’t lit with fire. Look closer.”'],
 ['Windmill Hill',49,33,84,24,'room','100% 0','“Three bells, no wind. Let’s find out what wakes the mill.”'],
 ['Orchard',12,84,13,51,'path','100% 100%','“That little cottage is ours. What shall we grow?”'],
 ['Hidden Falls',84,54,72,42,'room','100% 100%','“A library behind a waterfall. Imagine the trouble they have keeping the books dry.”'],
 ['Sun Circle',73,83,78,81,'room','0 100%','“Seven stones cast shadows. An eighth shadow points to the falls.”']
];
const pinNames=['Treehouse','Fields','Bridge','Ballpark','Windmill','Orchard','Falls','Circle'];
const finds=['On the map, the bells are marked small, large, middle.','A silk ribbon carries the same sun as Rowan’s clasp.','Inside the boat is a ticket for a voyage that leaves tomorrow. It was stamped a hundred years ago.','Each lantern holds a tiny swarm of fireflies. Together they spell EAST.','A fourth bell answers from the stones beyond the bridge.','Someone has scratched the outline of a wave into the cottage door.','The book is open at a map of Treasure Cove. Under it are the words “You have been here before.”','The eighth shadow turns to gold. A door opens behind the falls.'];
const tasks=['Lift the map','Untie the ribbon','Unfold the boat','Inspect a lantern','','Inspect the door','Read the open book','Trace the shadow'];
const seal='<svg class="sun" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="37" fill="#7e441d" stroke="#f1c775" stroke-width="3"/><circle cx="40" cy="40" r="32" fill="#a06628" stroke="#ffdc8f"/>'+Array.from({length:12},(_,i)=>'<path transform="rotate('+i*30+' 40 40)" fill="#ffda81" d="M34 23L40 10L46 23Z"/>').join('')+'<circle cx="40" cy="40" r="18" fill="#ffc95b"/><circle cx="40" cy="40" r="11" stroke="#8b4c22" stroke-width="4" fill="#ffe6a6"/></svg>';
const localEdition=book.every(b=>b.local);
let directMission=localEdition?book.findIndex(b=>b.id===location.hash.slice(1)):-1;
const key='valley.book1.'+(localEdition?'reader':'sample')+'.v1.';
const empty=()=>({records:{},found:[],flowers:[],sound:false,calm:false,night:false,size:24,plain:false,mode:'Explore',last:0,assigned:null,seen:false,trail:0,solo:false});
let user=-1,p=empty(),view='intro',place=0,current=0,bells=[],saved=true,notice,frame,ac,fx=[],message='',intro=0;
function load(n){
 try{return {...empty(),...JSON.parse(localStorage.getItem(key+n)||'{}')}}catch{return empty()}
}
function save(){
 if(user<0||user===previewSlot)return;
 try{localStorage.setItem(key+user,JSON.stringify(p));saved=true}catch{saved=false;flash('Storage unavailable. Keep this tab open.')}
}
const record=(i=current)=>p.records[book[i].id]??={reads:0,attempts:0,help:0,correct:0,solved:false,open:false,step:0};
const count=()=>book.filter((_,i)=>missionDone(record(i))).length;
const points=()=>Object.values(rewards()).reduce((sum,n)=>sum+n,0);
const has=n=>p.found.includes(n);
const status=i=>record(i).open?'Resume':missionDone(record(i))?'Reread':'Start';
const next=()=>p.assigned??(record(p.last).open?p.last:book.findIndex((_,i)=>!missionDone(record(i))));
const calm=()=>reduced.matches||p.calm||p.mode==='Focus';
function button(id,label,cls=''){return '<button data-a="'+id+'" class="'+cls+'">'+label+'</button>'}
function flash(s){clearTimeout(notice);$('#toast').textContent=s;notice=setTimeout(()=>$('#toast').textContent='',3200)}
function bell(n){
 if(!p.sound)return;
 try{
  ac??=new (window.AudioContext||window.webkitAudioContext)(); ac.resume();
  for(const [mult,gain] of [[1,.12],[2.72,.025],[4.1,.009]]){
   const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;
   o.frequency.value=[355,554,806][n]*mult;
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+1.3);
   o.connect(g);g.connect(ac.destination);o.start();o.stop(t+1.31)
  }
 }catch{flash('Sound unavailable. The bell order also appears in words.')}
}
function flower(n){
 const color=['#ff8a9d','#ffcb3f','#9996ff','#fff4db'][n];
 return '<svg class="flower bloom" viewBox="0 0 70 82" aria-label="'+['Rose','Gold','Violet','Ivory'][n]+' flower"><path d="M35 80Q30 60 35 30 M34 69Q8 70 8 51Q29 51 34 69 M33 60Q55 60 62 45Q41 39 33 60" fill="#4e9448" stroke="#255943" stroke-width="3"/>'+Array.from({length:7},(_,i)=>'<ellipse transform="rotate('+i*360/7+' 35 31)" cx="35" cy="17" rx="10" ry="15" fill="'+color+'" stroke="#ad552955"/>').join('')+'<circle cx="35" cy="31" r="9" fill="#ef9325" stroke="#fff3a3"/></svg>'
}
function headerBar(){
 return '<header class="bar"><div class="logo">'+seal+'<div><small>Book I</small>Blossom Valley</div></div><nav>'+[['map','Map'],['journal','Journal'],['home','Sanctuary'],['options','Settings']].map(([id,label])=>button(id,label,view===id?'chosen':'')).join('')+'</nav>'+button('pick',(user===previewSlot?'God Mode':names[user])+' · Switch')+'</header>'
}
function arrival(){
 const lines=['Four stories. One map. A door that opens only when the valley answers.','“I’m Rowan. My teacher left me this map. The odd thing is, the ink is still wet.”','“Find the tree with the lights in its branches. We’ll start there.”'];
 return '<section class="intro"><div class="row"><div class="logo">'+seal+' Morrocoy School of Literacy Arts</div>'+button('pick','Skip intro')+'</div><div class="enter"><small>Reading Lab &nbsp; · &nbsp; Book I</small><h1>Blossom<br>Valley</h1><p>'+lines[intro]+'</p>'+button(intro===2?'pick':'continue',intro===0?'Begin the adventure':intro===1?'Meet Rowan':'Choose your name','gold')+'</div></section>'
}
function picker(){
 return '<section class="pick"><article class="stack enter"><div>'+seal+'<small>Blossom Valley &nbsp; / &nbsp; Book I</small></div><h1>Who’s exploring?</h1><p>'+(directMission>=0?'Main mission · '+book[directMission].title:'Choose a practice profile. Each has its own journal and garden.')+'</p><div class="profiles">'+names.map((name,n)=>button('user'+n,'<span class="portrait"></span><b>'+name+'</b><span class="sub">'+Object.values(load(n).records).filter(missionDone).length+' of 4 read</span>')).join('')+'</div><p class="sub">Fictional profiles · Saved in this browser only · '+(localEdition?(location.protocol==='file:'?'Local Reader edition':'Private Reading Lab'):'Sample stories')+'</p><nav style="justify-content:center">'+button('intro','Replay intro')+button('teacher','Guide for teachers')+(localEdition?button('walkthrough','God Mode · Teacher preview','gold'):'')+'</nav></article></section>'
}
function teacher(){
 return '<section class="page"><div class="box stack"><small>Preview · No student accounts</small><h1>Reading table</h1><p>Choose a starting story, then hand the device to your reader. The name picker is open to everyone on this device. Use only these fictional profiles. Help is a request, never a reading error. Answers count once per question per attempt. Retells are self-confirmed. Earlier sessions may lack details.</p>'+names.map((name,n)=>{
 const profile=load(n);
 return '<article class="paper"><h3>'+name+'</h3>'+book.map((b,i)=>{
 const r=profile.records[b.id];
 return '<div class="row readbar"><div><b>1.'+(3+i)+' AB · '+b.title+'</b><div class="sub">'+reportRow(r)+'</div></div>'+button('assign'+n+i,'Assign to '+name)+'</div>'
 }).join('')+reportWords(profile)+'</article>'
 }).join('')+button('pick','Back to names')+'</div></section>'
}
// Optional visual side story. It never creates a reading record or changes an assignment.
const stops=[
 {name:'A visitor in the grass',where:'Meadow',x:83,y:70,clue:'Look just past Rowan’s nose.',alt:'Rowan crouches beside a white flower in the meadow.',detail:'It took off just before Rowan sneezed. A trail of blue dust leads down to the stream.'},
 {name:'Under the bridge',where:'Stream',x:76,y:72,clue:'Look in the reflection below the outstretched paw.',alt:'Rowan dips a paw into the stream beside the old bridge.',detail:'The reflection flutters away. A moment later the butterfly follows. Which one was real?'},
 {name:'A very good hiding place',where:'Orchard',x:71,y:26,clue:'One of those ears has a visitor.',alt:'Rowan sleeps beneath an apple tree. A letter lies between its roots.',detail:'Rowan sleeps through the whole thing. Beneath a root lies a letter sealed with a tiny sun.'},
 {name:'The unfinished sketch',where:'The Golden Shell',alt:'A painted blue butterfly and a looping trail on a page sealed with a gold sun.',detail:'Someone drew the butterfly’s whole flight before we set out. The line ends at a little circle of stones. A single blue scale is still stuck to the wax.'}
];
let stopIndex=0;
function roaming(){return !p.solo&&p.mode!=='Focus'}
// Guidance is transient. Suggestions inspect progress without opening a record.
const companions=new Map();
function companion(){
 if(!companions.has(user))companions.set(user,{visits:0,after:0,ideas:0,mission:null});
 return companions.get(user)
}
function nextIdea(){
 if(view==='gems')return ['These stones remember the valley.','Read the whole story','collection'];
 const c=companion(),rec=i=>p.records[book[i].id]||{};
 const open=[p.last,0,1,2,3].find(i=>rec(i).open);
 const practice=book.findIndex((_,i)=>rec(i).reads&&!rec(i).solved);
 const unread=book.findIndex((_,i)=>!missionDone(rec(i)));
 const mission=c.mission??quests.findIndex((_,i)=>!gems().includes(i));
 const story=(i,line)=>[line+' '+book[i].title+(line.startsWith('Shall')?'?':'.'),rec(i).open?'Keep reading':'Visit '+pinNames[i],rec(i).open?'start'+i:'visit'+i];
 const task=()=>[c.mission===mission?'Want to try this one again?':'I spy a gem we can still find.',quests[mission][0],'quest'+mission];
 if(p.assigned==null&&open==null&&(c.ideas%3===1||(!c.ideas&&c.returning))){
  const i=p.notes?.at(-1),word=Object.keys(p.words||{}).find(w=>!p.words[w].easy&&/^[a-z]+$/.test(w));
  if(word)return ['Remember “'+word+'”? Let’s try it again.','My words','pocket'];
  if(i!=null&&seasons[i])return ['Remember our clue at the '+pinNames[i].toLowerCase()+'?','Look again','nature'+i];
  const fresh=book.findIndex((b,j)=>record(j).reads&&!p.notes?.includes(j));
  if(fresh>=0)return ['Something changed near the '+pinNames[fresh].toLowerCase()+'.','Show me','nature'+fresh]
 }
 if(open!=null&&rec(open).checkpoint&&c.ideas%2)return [guidance[open],'Continue at '+waypoint(rec(open)),'start'+open];
 if(p.assigned!=null)return story(p.assigned,'Your teacher picked');
 if(view==='missions'&&mission>=0)return task();
 if(open!=null)return story(open,'We left a bookmark in');
 if(c.mission!=null)return task();
 if(practice>=0)return ['Remember '+book[practice].title+'? Let’s look for a clue.','Try the question','practice'+practice];
 if(unread>=0)return story(unread,'Shall we explore');
 if(count()===4&&!p.secrets?.length)return ['The four pages fit together.','Read the whole story','collection'];
 if(p.trail<3)return ['I saw blue wings by the '+stops[p.trail].where.toLowerCase()+'.','Follow me','track'+p.trail];
 if(mission>=0)return task();
 const place=[4,5,6,7,0,1,2,3].find(i=>!p.found.includes(i));
 if(place!=null)return ['We still have a secret to find.','Visit '+pinNames[place],'visit'+place];
 return [['I have a story for you.','Read with me','finale'],['Shall we follow the clues again?','Open journal','journal'],['Let’s read a favorite together.','Bookshelf','shelf']][c.ideas%3]
}
function settleRowan(){
 const fox=$('.rowan');
 if(!fox||!fox.offsetWidth)return;
 const bounds=$('.map').getBoundingClientRect();
 const obstacles=[...game.querySelectorAll('.pin,.questPin,.bus,.mini,.wildSign,.cabinPin,.bar')].map(el=>el.getBoundingClientRect());
 const tall=bounds.height>bounds.width;
 const spots=tall?[[28,39],[45,68],[16,61],[49,76],[71,65],[25,73],[49,40],[62,48]]:
  [[38,67],[42,79],[16,84],[61,75],[69,43],[28,63],[50,52],[31,40]];
 fox.style.removeProperty('--left');fox.style.removeProperty('--top');
 for(let j=0;j<=spots.length;j++){
  if(j){
   const [x,y]=spots[(j+companion().visits-1)%spots.length];
   fox.style.setProperty('--left',x+'%');fox.style.setProperty('--top',y+'%')
  }
  const r=fox.getBoundingClientRect();
  if(r.left>=0&&r.right<=innerWidth&&!obstacles.some(b=>b.width&&r.left<b.right&&r.right>b.left&&r.bottom>b.top&&r.top<b.bottom))return
 }
}
function rowan(){
 if(!roaming())return '';
 const guide=p.trail>=3||view==='missions';
 const spot=guide?companion().visits++%3:p.trail;
 const action=guide?'askRowan':'track'+p.trail;
 const label=guide?'Ask Rowan where to go':'Find Rowan · '+stops[p.trail].where;
 // Small jointed fox. Ear flick and tail settle play independently of body motion.
 return '<button class="rowan spot'+spot+'" data-a="'+action+'" aria-label="'+label+'">'+
 '<svg viewBox="0 0 180 124" aria-hidden="true"><defs><linearGradient id="coat" x2="0" y2="1"><stop stop-color="#ffaf36"/><stop offset=".4" stop-color="#e96618"/><stop offset="1" stop-color="#9b3216"/></linearGradient></defs>'+
 '<ellipse cx="91" cy="111" rx="56" ry="6" fill="#362610" opacity=".46"/>'+
 '<g stroke="#612a1d" stroke-width="2" stroke-linejoin="round">'+
 '<g class="brush"><path fill="url(#coat)" d="M76 85Q58 90 40 67Q29 46 9 51Q21 56 14 76Q11 99 36 105L30 108Q69 115 82 94Z"/><path fill="#fff6d3" stroke="none" d="M12 52Q19 58 21 66L23 61L30 81L34 71L39 95L42 83L46 105Q11 101 15 76Q22 57 12 52"/></g>'+
 '<path fill="#482524" d="M87 76L91 106Q107 109 97 112H83L77 89M122 70L139 89L143 97L134 99L119 90L111 73"/>'+
 '<path fill="url(#coat)" d="M65 95Q57 78 75 69Q90 62 109 59L126 44Q143 71 120 88L116 108L106 108L105 83Q97 82 85 90L75 105L65 104Z"/>'+
 '<path fill="#fff5db" stroke="none" d="M99 66Q110 77 110 91L118 88L117 94Q135 76 131 60L112 56Z"/>'+
 '<path fill="#32202a" d="M64 93L76 99L74 105Q82 105 81 112H64ZM105 94L118 94L116 105Q126 104 124 112H105Z"/>'+
 '<g class="look"><path fill="#163d46" d="M130 29Q139 12 152 10L147 39Z"/>'+
 '<path fill="url(#coat)" d="M104 54L99 56L108 35L113 28Q148 15 154 45L170 52Q160 72 132 68L102 61L110 58Z"/>'+
 '<g class="ear"><path fill="#d9571b" d="M111 43Q98 35 94 6Q117 15 125 33"/><path fill="#42262a" stroke="none" d="M113 38L96 9Q111 17 119 35Z"/></g>'+
 '<path fill="#fff5db" stroke="none" d="M106 59L120 56L111 48Q127 47 139 55L155 50L167 54Q154 72 128 66Z"/>'+
 '<path class="blink" fill="#271f26" d="M132 40Q140 40 146 44Q138 51 132 40Z"/><circle cx="139" cy="43" r="1.4" fill="white" stroke="none"/><path fill="#2b2020" d="M162 50Q177 48 166 57Z"/><path d="M149 58Q154 61 162 58" fill="none" stroke-width="1.4"/></g>'+
 '<path fill="'+(scarves[p.scarf]||scarves[0])[2]+'" d="M110 61Q90 47 67 60L78 63L72 69Q89 62 106 71Q123 82 134 70L131 64Q116 68 110 61Z"/><circle cx="127" cy="71" r="6" fill="#ffda70"/></g></svg></button>'
}
function trailPage(){
 const s=stops[stopIndex],done=p.trail>stopIndex||stopIndex===3;
 const crop=['0 0','100% 0','0 100%','100% 100%'][stopIndex];
 const photo='<div class="butterflyScene" style="--crop:'+crop+'" role="img" aria-label="'+s.alt+'"></div>';
 const target=done?'':'<button class="wingTarget" data-a="wings" style="left:'+s.x+'%;top:'+s.y+'%" aria-label="Find the blue butterfly"></button>';
 const controls=done?'<p>'+s.detail+'</p>'+(stopIndex===2?button('track3','Open the letter','gold'):stopIndex===3?button('visit7','Visit the circle','gold'):button('map','Follow the trail','gold')): '<p>Can you spot the blue butterfly?</p><details class="trailHint"><summary>Show a hint</summary>'+s.clue+'</details>';
 return '<section class="scene encounter"><div class="visual"><div class="trailArt">'+photo+target+'</div></div><article class="page stack"><small>Rowan’s trail · '+s.where+'</small><h1>'+s.name+'</h1>'+controls+'<hr><div class="row">'+button('journal','Field journal','light')+(done&&stopIndex<2?'':button('map','Back to map','light'))+'</div></article></section>'
}
function trailNotes(){
 if(!roaming()&&!p.trail)return '';
 return '<h2>Rowan’s trail</h2><div class="row">'+stops.map((s,i)=>i<p.trail||(i===3&&p.trail===3)?button('track'+i,s.where,'light'):'').join('')+'</div>'+
 (roaming()&&p.trail<3?'<p>Look for Rowan by the '+stops[p.trail].where.toLowerCase()+'.</p>'+button('track'+p.trail,'Find Rowan'):'')
}
function note(locked,line){
 if(!roaming())return '';
 return '<details class="caption"><summary>Rowan’s thoughts</summary><p>'+(locked?'“There’s something behind the water.”':line)+'</p></details>'
}

function map(){
 const goal=next();
 return '<div class="mapWrap"><section aria-label="Explore Blossom Valley" class="map '+(p.night?'night':'')+'">'+sites.map(([name,x,y,u,v],i)=>{
 const done=i<4?missionDone(record(i)):has(i),active=i===goal;
 return '<button aria-label="'+name+' · '+(i<4?status(i)+' '+book[i].title:done?'Explored':'Explore')+'" class="pin '+(active?'current ':'')+(done?'done':'')+'" data-a="visit'+i+'" style="--x:'+x+'%;--y:'+y+'%;--u:'+u+'%;--v:'+v+'%"><i>'+(done?'✓':i<4?i+1:'◇')+'</i><span>'+pinNames[i]+'</span></button>'
 }).join('')+landmarks()+changes()+cabinPin()+rowan()+'</section></div><div class="bar bottom"><div><b>'+count()+'/4 read &nbsp; · &nbsp; <span class="totalStars">'+points()+'</span> points</b><div class="sub">'+(saved?(goal>=0?(p.assigned!==null?'Teacher pick · ':'')+book[goal].title:'Four pages found · Visit the falls'):'Tab only · No storage')+'</div></div><div class="row">'+button('missions','Missions')+button('finale','Rowan · '+count()+'/4')+button('arcade','Valley games')+button('night',p.night?'Sunrise':'Dusk')+button('shelf','Bookshelf')+(goal<0?(p.finalRead?button(homeReady()?'housewarming':'checklist',homeReady()?'Rowan’s home':'House checklist','gold'):button('collection','Whole story','gold')):button('visit'+goal,'Preview story '+(goal+1),'gold'))+'</div></div>'
}
// Keep the same map surface mounted during the push in and pull back.
const destinations=[
 {wide:[.243,.37],tall:[.22,.26],action:'Enter treehouse',sample:'A hat, a cat and the clink of a key. What was the cat keeping safe?',reader:'Tim’s red hat is missing. The only witness has whiskers.'},
 {wide:[.32,.79],tall:[.21,.77],action:'Walk the fields',sample:'Ben took a tumble on the hill. What can his friend do to help?',reader:'One leap from the path to a log. What happens when Bill loses his footing?'},
 {wide:[.334,.56],tall:[.76,.535],action:'Explore the bridge',sample:'A tiny visitor is stuck in a drop of jam. Pam has a plan.',reader:'Pam promised Dad some jam. What if the shop by the mill has none?'},
 {wide:[.865,.246],tall:[.623,.222],action:'Follow the lanterns',sample:'A crack of the bat. Can Nick make it home?',reader:'The score is tied. Nick steps up to bat as the fans call his name.'}
];
function aim(){
 const wrap=$('.mapWrap'),map=$('.map');
 if(!wrap||!wrap.classList.contains('near'))return;
 const w=map.offsetWidth,h=map.offsetHeight,portrait=h>w;
 focusPainting(wrap);
 const stop=storyPlaces[place][wrap.dataset.stop];
 const [x,y]=stop?stop.slice(portrait?4:2):destinations[place][portrait?'tall':'wide'];
 const right=place===3;
 wrap.classList.toggle('flip',right);
 // The low meadow needs a closer push to clear the portrait preview.
 const z=stop?3.15:portrait?(place===1?2.85:1.83):1.94;
 // Position the landmark in the visible space beside the story, and keep the painted edges out of view.
 const shift=(pos,target,length,gap)=>{
  const edge=Math.min((z-1)/2,Math.max(0,gap/(2*length)));
  return Math.round(length*Math.max(1-z+edge,Math.min(-edge,target-z*pos)));
 };
 map.style.transform='translate3d('+shift(x,stop?.5:portrait?.5:right?.685:place===2?.21:.315,w,wrap.clientWidth-w)+'px,'+shift(y,stop?.38:portrait?.285:.48,h,wrap.clientHeight-h)+'px,0) scale('+z+')';
}
function preview(i){
 if($('.near'))return;
 place=i;
 const wrap=$('.mapWrap'),map=$('.map'),b=book[i],d=destinations[i];
 hush();wrap.classList.add('near');
 $('header [data-a=map]').dataset.a='overview';
 map.inert=true;
 $('.bottom').inert=true;
 const card=document.createElement('section');
 card.setAttribute('aria-label','Story preview');
 card.className='peek';
 card.innerHTML='<button class="painting" aria-label="Look closer at the illustration" aria-pressed="false" style="--crop:'+['0 0','100% 0','0 100%','100% 100%'][i]+'"></button>'+
 '<article><small>'+sites[i][0]+' · '+(i+1)+' of 4</small>'+button('games'+i,'Play games','playTag')+'<h2>'+b.title+'</h2>'+(roaming()?'<div class="question"></div>':'<p>'+(b.local?d.reader:d.sample)+'</p>')+
 '<div class="choices">'+button('start'+i,localEdition?(record(i).checkpoint?'Resume · '+waypoint(record(i)):'Main mission'):'Read sample','gold')+button('inside'+i,d.action)+'</div></article>';
 wrap.append(card);
 const picture=card.querySelector('.painting');
 picture.onclick=()=>{
  const closer=picture.classList.toggle('detail');
  picture.setAttribute('aria-pressed',String(closer));
  picture.setAttribute('aria-label',closer?'Show full illustration':'Look closer at the illustration')
 };
 if(roaming())attachQuestion(card,i);
 const back=document.createElement('button');
 back.className='pullback';back.dataset.a='map';back.textContent='Full map';
 wrap.append(back);
 wrap.insertAdjacentHTML('beforeend',button('tour','Explore story places','tourStart'));
 aim();
 const title=card.querySelector('h2');title.tabIndex=-1;title.focus({preventScroll:true});
}
function pullBack(){
 endPreview();
 const map=$('.map');
 $('.tourStart').remove();$('.tour')?.remove();delete $('.near').dataset.stop;
 $('header [data-a=overview]').dataset.a='map';
 delete $('.near').dataset.frame;
 document.querySelectorAll('.closeArt').forEach(el=>{el.classList.remove('ready');setTimeout(()=>el.remove(),550)});
 $('.near').classList.remove('near','flip');
 $('.peek').remove();$('.pullback').remove();atmosphere();
 map.style.transform='';map.inert=false;$('.bottom').inert=false;
 const origin=map.parentElement.dataset.bus?map.querySelector('.bus'):map.querySelectorAll('.pin')[place];delete map.parentElement.dataset.bus;origin.focus({preventScroll:true});
}

function inspect(i){
 const [x,y]=[[56,81],[75,45],[78,81],[34,29],[53,27],[54,56],[53,13],[52,65]][i];
 const a=i===4?'bell0':i===7&&!has(4)?'visit4':'find';
 return has(i)||i===4?'':'<button data-a="'+a+'" aria-label="'+(a==='visit4'?'Visit windmill':tasks[i])+'" style="--xx:'+x+'%;--yy:'+y+'%"></button>'
}
function scene(i){
 const [title,,,,,image,pos,caption]=sites[i],locked=i===6&&!has(7);
 let content='';
 if(i<4)content='<small>Story '+(i+1)+' of 4 · '+(localEdition?'Reading Lab · 1.'+(i+3):'Sample edition')+'</small><h2>'+book[i].title+'</h2>'+button('start'+i,localEdition?(record(i).checkpoint?'Resume · '+waypoint(record(i)):'Main mission'):'Read sample','gold')+'<div class="row">'+button('echo'+i,'Echo reading')+(localEdition?button('sideQuest'+i,'Side quest','light'):'')+button('saveWord'+i,wordLabel(book[i].word),'light')+'</div>'+(record(i).reads?button('nature'+i,seasons[i][0]):'')+'<hr>';
 if(locked)content+='<p>The sun on the door has no shadow. A matching mark lies inside the stone circle.</p>'+button('visit7','Visit the circle');
 else if(i===7&&!has(4))content+='<p>Three empty grooves curve around the sun. A tiny windmill is carved into the rim.</p>'+button('visit4','Go to the windmill');
 else if(i===4&&!has(4)){
  content+='<p>'+(has(0)?finds[0]:'A map in the treehouse holds the order of the bells.')+'</p><div class="row">'+['Large','Middle','Small'].map((l,n)=>button('bell'+n,l)).join('')+'</div><p id="bellStatus" role="status">'+(message||bells.map(n=>['Large','Middle','Small'][n]).join(' · ')||'Ring three bells in order.')+'</p>'+button('visit0','Check the treehouse','light')
 }else if(!has(i))content+=button('find',tasks[i],'light');
 else content+='<div class="hint"><small>Journal discovery</small>'+finds[i]+'</div>'+([0,4,7].includes(i)?button('visit'+({0:4,4:7,7:6}[i]),'Follow the clue'):'');
 if(i===5)content+='<h3>My garden</h3><p>Each first read gives you a seed. Choose its color.</p><div class="row">'+(p.flowers.length<count()?['Rose','Gold','Violet','Ivory'].map((c,n)=>button('plant'+n,c,'light')).join(''):'Planted '+p.flowers.length+' of 4')+'</div>'+button('shelf','Visit the bookshelf');
 const mission=[0,1,4,5,7,1,2,8][i];
 content+=button('quest'+mission,quests[mission][0]);
 content+=i<4?button('games'+i,'Story games'):button('wild'+i,wildNames[i-4]);
 if(i===6&&count()===4&&has(6))content+=button('ending','Open the last page','gold');
 return '<section class="scene enter"><div class="visual"><div class="art" style="--bg:var(--'+(locked?'land':image)+');--pos:'+pos+';'+(locked?'background-size:290% auto;background-position:99% 49%':'')+'">'+(locked?'':inspect(i))+(i===5?'<div class="flowers">'+p.flowers.map(flower).join('')+'</div>':'')+'</div>'+note(locked,caption)+'</div><article class="page stack"><small>Blossom Valley</small><h1>'+title+'</h1>'+content+button('map','Back to map','light')+'</article></section>'
}
function page(html){return '<section class="page"><article class="sheet stack enter">'+html+'</article></section>'}
function treasure(i){
 return '<div class="treasure bloom" style="--xy:'+['0 0','100% 0','0 100%','100% 100%'][i]+'" role="img" aria-label="'+book[i].prize+'"></div>'
}
function library(){
 return '<section class="page"><div class="box stack"><small>'+(user===previewSlot?'God Mode':names[user])+' · '+points()+' points · '+count()+' of 4 read</small><h1>'+(view==='journal'?'Field journal':'My bookshelf')+'</h1>'+'<div class="row">'+button('today','Today’s adventure','gold')+button('studio','Practice')+button('checklist','Rowan’s home · Checklist')+'</div>'+'<div class="cols">'+book.map((b,i)=>{
 const r=record(i);
 return '<article class="paper">'+(missionDone(r)?treasure(i):'')+'<small>'+pinNames[i]+' · '+(missionDone(r)?'Completed':r.open?'In progress':'Unread')+'</small><h3>'+b.title+'</h3><p>'+(waypoint(r)?waypoint(r):missionDone(r)?'Collected · '+b.prize:'Main mission')+(r.selfReads?' · Text only ×'+r.selfReads:'')+(r.solved?' · Practice ✓':'')+'</p><div class="row">'+button('start'+i,localEdition?(r.checkpoint?'Resume':'Main mission'):status(i),'gold')+(r.reads?button('practice'+i,'Practice'):'')+'</div></article>'
 }).join('')+'</div>'+button('finale','Rowan’s story · '+count()+'/4')+button('missions','Missions · '+gems().length+'/9 gems')+completeButton()+button('pocket','My words')+button('rewards','My stars · '+points())+(localEdition?button('sides','Side quests'):'')+(view==='journal'?trailNotes()+'<h2>Hidden messages · '+(p.stamps||[]).length+'/32 stamps</h2>'+fragments.map((line,j)=>(p.stamps||[]).some(key=>j<4?key.startsWith(j+'-'):key==='place-'+(j-4))?'<details><summary>'+sites[j][0]+'</summary><p>'+line+'</p></details>':'').join('')+'<p>Finish any game at a place to find its message.</p><h2>Trail notes · '+p.found.length+'/8</h2>'+p.found.map(i=>'<div class="summary"><small>'+sites[i][0]+'</small>'+finds[i]+'</div>').join('')+(p.found.length?'':'Look for the folded map at the treehouse.')+'<h2>My words</h2>'+book.filter((_,i)=>missionDone(record(i))).map(b=>'<details><summary>'+b.word+'</summary>'+b.parts+' · '+b.meaning+'</details>').join('')+(count()?'':'Finish a story to add its word here.'):'<p>Read again for 5 bonus points once per story. Practice earns another 5. Hints are always free.</p>')+button('map','Explore the valley')+'</div></section>'
}
function readingLines(text,b){
 const sentences=text.match(/[^.!?]+[.!?]+[”’]?|[^.!?]+$/g)||[text];
 const chunks=[];
 for(let i=0;i<sentences.length;i+=3)chunks.push(sentences.slice(i,i+3).join('').trim());
 return chunks.map(t=>'<p>'+t.replace(new RegExp('\\b'+b.word+'\\b','gi'),v=>'<button class="line" data-a="help">'+v+'</button>')+'</p>').join('');
}
function reading(){
 const b=book[current],r=record(),text=b.local||b.demo;
 return page('<div class="row readbar"><small>'+(b.local?'Text only · Independent reading':'Original demo · Sample text')+'</small><div class="row">'+button('smaller','A−','light')+button('larger','A+','light')+button('help','Word help')+'</div></div><h1>'+b.title+'</h1><div class="story" style="--size:'+p.size+'px">'+readingLines(text,b)+'</div>'+'<div id="wordhint" class="hint" role="status" hidden></div>'+'<div class="row readbar">'+button('map','Save my place','light')+button('finish',localEdition?'Log my reading':'I finished reading','gold')+'</div><p class="sub">'+(localEdition?'Self-reported · Does not finish the lesson':r.reads+' reads')+' · '+(saved?'This browser keeps your place':'This tab only')+'</p>')
}
function practice(){
 const b=book[current],r=record();
 return page('<small>'+b.title+' · Check the story</small><h2>'+b.ask+'</h2><div class="list">'+b.options.map((o,i)=>button('pick'+i,o,'light')).join('')+'</div><p role="status" class="wrong">'+message+'</p><details><summary>Look back at the story</summary><p class="story" style="--size:'+p.size+'px">'+(b.local||b.demo).replaceAll('|',' ')+'</p></details><div class="row">'+button('retell','Retell instead')+button('journal','Visit journal','light')+'</div>')
}
function options(){
 return page('<small>'+(user===previewSlot?'God Mode':names[user])+' · Reading preferences</small><h1>Make it yours</h1><h3>Read aloud speed</h3>'+labReader.menu+'<h3>Reading style</h3><div class="row">'+['Today','Explore','Practice','Focus'].map(m=>button(m,m,m===p.mode?'chosen':'')).join('')+'</div><p>Today shows one story. Practice offers games and saved words. Focus opens your next story when you choose your profile and turns off motion. Rowan’s trail and thoughts stay hidden during Focus.</p>'+button('solo',p.solo?'Rowan’s trail · Off':'Rowan’s trail · On','light')+'<div class="row">'+button('narrate','Auto-read previews · '+(p.narrate===false?'Off':'On'))+button('ambience','Valley sounds · '+(p.ambience?'On':'Off'))+button('sound','Bell sounds · '+(p.sound?'On':'Off'))+button('calm',reduced.matches?'Motion off · System':p.mode==='Focus'?'Motion off · Focus':'Motion · '+(p.calm?'Off':'On'))+button('plain',p.plain?'Simple font':'Book font')+'</div><div class="row">'+button('smaller','A−')+button('larger','A+')+p.size+' px</div><p class="story" style="--size:'+p.size+'px">Rowan watched the river turn to gold.</p>'+button('map','Done','gold')+button('intro','Replay the introduction','light'))
}
function paint(name){
 roomWatcher?.disconnect();
 closeLesson();
 labReader.stop();
 endPreview();
 view=name;document.body.classList.toggle('plain',p.plain);
 document.documentElement.toggleAttribute('data-calm',calm());
 let html;
 switch(view){
 case 'independent':html=page('<small>Text only · Self-reported</small><h1>Reading saved</h1><p>Your main mission is still here. Your place and your stars are safe.</p>'+button('start'+current,'Continue the lesson','gold')+button('map','Map'));break;
 case 'trophy':html=trophy();break;
 case 'checklist':html=checklist();break;
 case 'housewarming':html=housewarming();break;
 case 'den':html=den();break;
 case 'intro':html=arrival();break;
 case 'pick':html=picker();break;
 case 'teacher':html=teacher();break;
 case 'teach':html=coachPage();break;
 case 'today':case 'studio':html=daily();break;
 case 'map':html=map();break;
 case 'missions':html=missionMap();break;
 case 'track':html=trailPage();break;
 case 'home':case 'scene':html=scene(place);break;
 case 'journal':case 'shelf':html=library();break;
 case 'nature':html=naturePage();break;
 case 'pocket':html=pocket();break;
 case 'wordPractice':html=wordPractice();break;
 case 'echo':html=echoPage();break;
 case 'asideStory':html=page('<small>Side quest · Alternate story</small><h1>'+book[current].title+'</h1><p class="story" style="--size:'+p.size+'px">'+book[current].demo+'</p>'+button('sideDone'+current,record().side?'Read ✓ · Checklist':'I read the side tale','gold')+'<div class="row">'+button('start'+current,'Main mission','gold')+button('inside'+current,'Back to '+pinNames[current])+'</div>');break;
 case 'lesson':html=lessonShell();break;
 case 'gems':html=gemMap();break;
 case 'evidence':html=showEvidence();break;
 case 'rewards':html=prizeRoom();break;
 case 'sides':html=page('<small>Extra reading</small><h1>Side quests</h1>'+book.map((b,i)=>'<details><summary>'+b.title+' · Alternate tale</summary><p class="story" style="--size:'+p.size+'px">'+b.demo+'</p>'+button('sideDone'+i,record(i).side?'Read ✓ · Checklist':'I read the side tale')+'</details>').join('')+button('map','Back to map'));break;
 case 'read':html=reading();break;
 case 'practice':html=practice();break;
 case 'retell':html=page('<small>Mind movie · Retell</small><h1>Picture the scene</h1><p class="story" style="--size:'+p.size+'px">'+book[current].retell+'</p><p>Tell it in your own words. What happened first, next and last?</p>'+button('told','I told the story','gold')+button('practice'+current,'Check the story','light'));break;
 case 'earned':html=page('<small>'+(user===previewSlot?'God Mode':names[user])+' · '+points()+' points</small>'+treasure(current)+'<h1>'+message+'</h1><p>'+book[current].prize+' · '+record().reads+' reads · '+count()+' of 4 stories finished</p><p>'+((p.flowers.length<count())?'A seed is waiting in your garden.':'Your garden is up to date.')+'</p><div class="row">'+chapterNotice(current)+button('revisit'+current,'Explore story places')+button('games'+current,'Story games')+button('practice'+current,'Practice','gold')+button('retell','Retell')+button('home','My garden','light')+button('map','Map','light')+'</div>'+(record().solved&&record().reads?button('evidence',record().evidence?'Review the clue':'Prove it · +20 stars','gold'):'')+completeButton()+(count()===4?button('visit6','Investigate the falls'):'') );break;
 case 'ending':html=page('<small>Book I · The eighth shadow</small><h1>The page that smells of salt</h1><button class="tideArt" aria-label="Enlarge Rowan’s map and the wave" aria-expanded="false"></button><p class="story" style="--size:'+p.size+'px">Rowan held the map to the lantern. A wave spread across the paper. On its crest sat a little boat.<br><br>“I know that boat,” Rowan whispered. “I folded it this morning.”<br><br>Under the wave was a line in Master Morrocoy’s careful hand.<br><br><em>Thank you for lending it to me all those years ago.</em></p><hr><small>Beyond the valley · Treasure Cove</small>'+button('journal','My discoveries','gold')+completeButton());break;
 default:html=options()
 }
 game.innerHTML=['intro','pick','teacher','lesson','den','housewarming'].includes(name)?html:'<div class="shell">'+headerBar()+html+'</div>';
 if($('.mapWrap')){
  $('.shell').classList.add('panorama');
  $('.shell').insertAdjacentHTML('beforeend',panoramaControls());updateFull();settleRowan()
 }
 if(name==='housewarming')addCardReader($('.hearth .row'),$('.hearth article'),'h1,p');
 if(name==='den'){inspectSpot(-1);roomWatcher=new ResizeObserver(follow);roomWatcher.observe($('.roomStage'))}
 if(name==='lesson')launchLesson();
 if(name==='teach'||name==='today'||name==='studio')addCardReader($('.dayCard .stack'),$('.dayCard'),'h1,p');
 if(name==='home'||name==='scene')landmarkPlay(place);
 if(name==='earned'&&homeReady())game.querySelector('.stack h1').insertAdjacentHTML('afterend',button('housewarming','Visit Rowan’s cottage','gold'));
 if(name==='options')labReader.settings();
 if(['trophy','checklist','asideStory','track','home','scene','rewards','retell','ending','practice','evidence','earned'].includes(name)){
  const card=game.querySelector('article.stack'),tag=card?.querySelector(':scope > small');
  if(tag){
   const bar=document.createElement('div');bar.className='listenRow';
   tag.before(bar);bar.append(tag);
   addCardReader(bar,card,':scope > h1,:scope > h2,:scope > h3,:scope > p,:scope > .hint,.list button,.unlock h3,.cols .paper')
  }
 }
 if(name==='ending'){
  const art=$('.tideArt');art.closest('.sheet').classList.add('lastWave');
  art.onclick=()=>{const on=art.classList.toggle('wide');art.setAttribute('aria-expanded',String(on));art.setAttribute('aria-label',on?'Return to the story':'Enlarge Rowan’s map and the wave')}
 }
 if(name==='nature')addCardReader($('.fieldSplit section'),$('.fieldSplit section'),'h1,p');
 atmosphere();
 if(name==='read')addCardReader($('.readbar .row'),game,'.sheet h1,.story p');
 if(name==='sides'||name==='journal')for(const item of game.querySelectorAll('details')){
  if(!item.querySelector('p'))continue;
  const bar=document.createElement('div');bar.className='listenRow';
  item.querySelector('summary').after(bar);addCardReader(bar,item,'summary,p')
 }
 window.scrollTo(0,0);
 const h=game.querySelector('h1,h2,.map');if(h){h.tabIndex=-1;h.focus({preventScroll:true})}
 animate();
}
function start(i){
 current=i;p.last=i;record().open=true;save();paint(localEdition?'lesson':'read')
}
function act(a){
 if(flight){
  if(a==='map')releaseCamera();
  return
 }
 fx=[];message='';
 const n=Number(a.slice(-1));
 if(coachAction(a,n))return;
 if(cottageAction(a,n))return;
 if(livingAction(a,n))return;
 if(a==='collection'||a.startsWith('relic')){
  if(count()===4)playValley(a==='collection'?a:'relic',n);return
 }
 if(a==='gems'&&count()!==4)return;
 if(a==='collect'&&view==='lesson'){message='Your lesson is complete!';paint('earned');return}
 if(a.startsWith('quick')){current=n;paint('read');return}
 if(a.startsWith('scarf')&&scarves[n]&&points()>=scarves[n][1]){p.scarf=n;save();paint('rewards');return}
 if(a.startsWith('proof')&&view==='evidence'){
  const r=record();
  if(n!==0){$('#proofNote').textContent='Which line supports your answer? Look back and try again.';return}
  if(!r.solved||!r.reads)return;
  message=r.evidence?'Clue found again!':'Evidence found · +20 stars';r.evidence=true;save();bell(2);paint('earned');return
 }
 if(a==='askRowan'){document.dispatchEvent(new Event('rowan-guide'));return}
 if(a==='bus'){preview(2);tourStop(3);$('.near').dataset.bus='yes';return}
 if(a==='expand'){toggleFull();return}
 if(a==='scenery'){
  const active=$('.panorama').classList.toggle('scenic');
  const b=$('[data-a=scenery]');
  b.setAttribute('aria-pressed',String(active));
  b.setAttribute('aria-label',b.title=active?'Show map controls':'Hide map controls');
  return
 }
 if(view==='missions'&&a.startsWith('quest')){
  const point=quests[n].slice(3,7).map(v=>v/100);
  approach(point,()=>playValley(a,n));return
 }
 if(a==='finale'||a.startsWith('chapter')||a.startsWith('quest')){playValley(a,n);return}
 if(a.startsWith('revisit')){paint('map');preview(n);tourStop(0);return}
 if(a==='tour'){tourStop(0);return}
 if(a==='previousStop'||a==='nextStop'){tourStop(Number($('.near').dataset.stop)+(a==='nextStop'?1:-1));return}
 if(a==='arcade'||a.startsWith('games')||a.startsWith('wild')){playValley(a,n);return}
 if(a.startsWith('track')&&n<=p.trail){stopIndex=n;paint('track');return}
 if(a==='wings'){
  if(view!=='track'||stopIndex!==p.trail||p.trail>=3)return;
  p.trail++;save();bell(2);paint('track');return
 }
 if(a==='map'&&$('.near')){pullBack();return}
 if((view==='map'||view==='missions')&&a.startsWith('visit')&&n<4){if(view==='missions')paint('map');preview(n);return}
 if(a.startsWith('inside')){place=n;paint('scene');return}
 if(a==='intro'){intro=0;paint('intro');return}
 if(a==='continue'){intro++;paint('intro');return}
 if(a==='pick'){p=empty();user=-1;paint('pick');return}
 if(a.startsWith('user')||a.startsWith('assign')){
  user=a.startsWith('assign')?Number(a.at(-2)):n;p=load(user);bells=[];save();
  companion().returning=!!(p.notes?.length||Object.keys(p.words||{}).length);
  const selected=directMission;directMission=-1;
  if(selected>=0&&!a.startsWith('assign')){start(selected);return}
  if(a.startsWith('assign')){p.assigned=n;save();paint('today');return}
  if(p.assigned!==null||p.mode==='Today'){paint('today');return}
  if(p.mode==='Practice'){paint('studio');return}
  if(p.mode==='Focus'&&next()>=0){start(next());return}
  paint('map');return
 }
 if(a.startsWith('visit')||a==='home'){
  const target=a==='home'?5:n;
  const enter=()=>{place=target;bells=[];paint(place===5?'home':'scene')};
  if(target>=4&&$('.map'))approach(landscapeStops[target-4],enter);
  else enter();
  return
 }
 if(a.startsWith('start')){start(n);return}
 if(a.startsWith('practice')){current=n;paint('practice');return}
 if(a.startsWith('pick')){
  const r=record();r.attempts++;
  if(n===book[current].answer){
   message=r.solved?'Good recall.':'Clue solved · +5 points';r.solved=true;r.correct++;bell(2);a='earned'
  }else{message='Try again. Open the story below to look for evidence.';a='practice'}
 }
 if(a.startsWith('bell')){
  bell(n);bells.push(n);
  const hint=s=>document.querySelectorAll('#bellStatus,.landmarkPlay p').forEach(el=>el.textContent=s);
  if(bells.length<3){hint(bells.map(k=>['Large','Middle','Small'][k]).join(' · '));return}
  if(bells.join('')!=='201'){hint('Try small, large, then middle.');bells=[];return}
  if(grant('places',4))flash('Fourth chime · +5 stars');
  a='find'
 }
 if(a==='find'){
  if(!has(place))p.found.push(place);
  a=place===5?'home':'scene';bell(1)
 }
 if(a.startsWith('plant')){
  if(p.flowers.length<count())p.flowers.push(n);
  a='home';bell(2)
 }
 if(a==='finish'&&view==='read'){
  const r=record();
  if(localEdition){r.selfReads=(r.selfReads||0)+1;save();paint('independent');return}
  r.reads++;r.open=false;
  if(p.assigned===current)p.assigned=null;
  message=['','First read · +10 points','Second read · +5 points'][r.reads]||'Another reading complete';
  a='earned';bell(1)
 }
 if(a==='help'){record().help++;keepWord(book[current].word.toLowerCase());const b=book[current];message=b.word+'  /  '+b.parts+' — '+b.meaning;save();const hint=$('#wordhint');hint.textContent=message;hint.hidden=false;hint.scrollIntoView({block:'nearest'});return}
 if(a==='told'){record().retells=(record().retells||0)+1;if(record().retells===1&&record().reads)flash('Retold · +5 stars');a='journal'}
 if(a==='night'){p.night=!p.night;a='map'}
 if(a==='smaller'||a==='larger'){p.size=Math.min(36,Math.max(18,p.size+(a==='larger'?2:-2)));a=view}
 if(a==='narrate'){p.narrate=p.narrate===false;a='options'}
 if(['sound','plain','calm','solo'].includes(a)){
  if(a==='calm'&&(p.mode==='Focus'||reduced.matches)){flash('Your current preferences keep motion off.');return}
  p[a]=!p[a];if(a==='sound')bell(0);a='options'
 }
 if(['Today','Explore','Practice','Focus'].includes(a)){p.mode=a;a='options'}
 save();paint(a)
}
game.addEventListener('click',e=>{const a=e.target.closest('button')?.dataset.a;if(a)act(a)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&user>=0&&!document.querySelector('dialog[open]'))act($('.scenic')?'scenery':'map')});
game.addEventListener('pointerdown',e=>{
 if(calm()||e.target.closest('button')||!e.target.closest('.map,.art'))return;
 fx.push({x:e.clientX,y:e.clientY,time:performance.now()});fx=fx.slice(-5)
});
function butterflies(t,rect){
 for(let k=0;k<3;k++){
  const x=rect.x+rect.width*(.20+.095*Math.cos(.54*t+k*2)),y=rect.y+rect.height*(.64+.06*Math.sin(t*.83+k)) + 8*Math.sin(2.7*t+k);
  ctx.save();ctx.translate(x,y);ctx.rotate(.48*Math.sin(t+k));
  for(const sign of [-1,1]){
   ctx.save();ctx.scale(sign*(.58+.39*Math.sin(14*t+k)),1);
   ctx.fillStyle=k===0?'#51cbff':'#ffd36c';ctx.strokeStyle='#39404e';ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(0,1);ctx.bezierCurveTo(3,-10,14,-11,8,-2);ctx.bezierCurveTo(12,7,1,7,0,1);ctx.fill();ctx.stroke();ctx.restore();
  }
  ctx.restore();
 }
}
function animate(){
 cancelAnimationFrame(frame);
 const scale=Math.min(1.5,devicePixelRatio),w=innerWidth,h=innerHeight;
 canvas.width=w*scale;canvas.height=h*scale;ctx.scale(scale,scale);
 if(calm()||document.hidden||!['map','intro','home','scene','earned','pick'].includes(view))return;
 const mapNode=$('.map'),sceneNode=$('.art');
 const sprites=Array.from({length:55},()=>[Math.random(),Math.random(),Math.random()]);
 const falls=Array.from({length:140},()=>[Math.random(),Math.random(),Math.random()]);
 let last=0;
 function light(x,y,r,color){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#ffbe4000');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)
 }
 function update(now){
  frame=requestAnimationFrame(update);
  if(now-last<33)return;
  last=now;const t=now/1000;ctx.clearRect(0,0,w,h);
  const rect=(mapNode||sceneNode)?.getBoundingClientRect()||{x:0,y:0,width:w,height:h};
  if(mapNode){
   const bounds=mapNode.parentElement.getBoundingClientRect();
   ctx.save();ctx.beginPath();ctx.rect(bounds.x,bounds.y,bounds.width,bounds.height);ctx.clip()
  }
  const cut=mapNode?.closest('.near')?.querySelector('.peek')?.getBoundingClientRect();
  if(cut){ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.rect(cut.x,cut.y,cut.width,cut.height);ctx.clip('evenodd')}
  const X=x=>rect.x+rect.width*x,Y=y=>rect.y+rect.height*y;
  ctx.save();ctx.beginPath();ctx.rect(rect.x,rect.y,rect.width,rect.height);ctx.clip();
  const tall=rect.width<rect.height;
  if(mapNode){
   if(!mapNode.parentElement.querySelector('.closeArt.ready')){
   for(const [a,b,c] of falls){
    const q=(b+t*(.76+c*.47))%1,side=a>.5;
    const x=X((tall?side?.802:.682:side?.902:.792)+.033*((a*2)%1-.5)-q*.021);
    const y=Y((tall?.31:.342)+q*q*(tall?.15:.212));
    ctx.fillStyle='rgba(230,252,255,'+(.15+c*.34)+')';ctx.fillRect(x,y,1+c,1+q*9);
    if(c>.53){ctx.fillStyle='rgba(255,255,231,'+(.35+.33*Math.sin(t*4+a*53))+')';ctx.fillRect(X((tall?.61:.65)+.18*a),Y((tall?.48:.57)+b*.042),2+4*c,1.5)}
   }
   if(has(7))light(X(tall?.74:.847),Y(tall?.39:.452),38+8*Math.sin(t*2),'#ffeb72');
   if(p.night)for(const xy of (tall?[[.2,.24],[.37,.25],[.81,.18]]:[[.18,.36],[.25,.32],[.82,.19],[.93,.17]]))light(X(xy[0]),Y(xy[1]),26+4*Math.sin(t*3),'#ffd45fcc');
  }
  }
  for(const [a,b,c] of sprites){
   const fire=mapNode?(a>.54||p.night):sceneNode&&[3,7,6,4].includes(place);
   if(fire){
    const x=X(a)+12*Math.sin(t*1.4+b*28),y=Y(b)+16*Math.cos(t+c*45);
    ctx.globalAlpha=.55+.44*Math.sin(t*2+c*31);light(x,y,6+c*6,'#ffdf7b');ctx.fillStyle='#ffffbc';ctx.fillRect(x-1,y-1,2,2);ctx.globalAlpha=1;
   }else{
    const y=(b+t*(.026+c*.042))%1;
    const x=(a+y*.35+.026*Math.sin(4*y+t+a*63))%1;
    ctx.save();ctx.translate(X(x),Y(y));ctx.rotate(t*c*3+a*27);ctx.scale(1,.2+.8*Math.abs(Math.sin(t*1.5+13*b)));
    ctx.fillStyle=c>.3?'#ffc8d9e3':'#fff0d8cb';ctx.beginPath();ctx.ellipse(0,0,3+c*4,1+c*2,0,0,Math.PI*2);ctx.fill();ctx.restore()
   }
  }
  if((mapNode&&!p.night)||(sceneNode&&[1,5].includes(place)))butterflies(t,rect);
  fx=fx.filter(f=>now-f.time<1200);
  for(const f of fx){
   const t=(now-f.time)/1200;
   ctx.strokeStyle='rgba(255,245,181,'+(1-t)+')';ctx.lineWidth=2;
   for(let j=0;j<3;j++){ctx.beginPath();ctx.ellipse(f.x,f.y,12+t*50+j*8,5+t*20+j*3,0,0,Math.PI*2);ctx.stroke()}
  }
  ctx.restore();if(cut)ctx.restore();if(mapNode)ctx.restore()
 }
 frame=requestAnimationFrame(update)
}
window.addEventListener('resize',()=>{aim();if(flight)frameStop();else if(!$('.near'))settleRowan();animate()});
game.addEventListener('click',e=>{
 if($('.scenic')&&!e.target.closest('button')){act('scenery');return}
 if(flight||view!=='map'||e.target.closest('button,.peek,.tour'))return;
 if($('.near')&&e.target.closest('.mapWrap')){pullBack();return}
 if(!e.target.closest('.map'))return;
 const r=$('.map').getBoundingClientRect();
 const i=destinations.findIndex(d=>{
  const [x,y]=d[r.height>r.width?'tall':'wide'];
  return Math.hypot((e.clientX-r.left)/r.width-x,(e.clientY-r.top)/r.height-y)<.092
 });
 if(i>=0){preview(i);return}
 const stop=locationAt((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,r.height>r.width);
 if(stop>=0)act('visit'+(stop+4))
});document.addEventListener('visibilitychange',animate);reduced.addEventListener('change',animate);
paint(directMission>=0?'pick':'intro')
