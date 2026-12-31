'use strict';
// A disposable walkthrough in the owner's edition. Never a roster identity.
const previewSlot=3;
function walkthrough(){
 user=previewSlot;companions.delete(user);directMission=-1;saved=true;
 const ids=list=>list.map((_,i)=>i);
 p={...empty(),seen:true,trail:3,found:ids(sites),notes:ids(book),gems:ids(quests),
  trials:[0,1,2],secrets:relics.map(r=>r[0]),gemWins:relics.map(r=>r[0]),finalRead:true,
  stamps:book.flatMap((_,i)=>['0','1','build','3','4','5'].map(j=>i+'-'+j).concat('place-'+i))};
 book.forEach((b,i)=>Object.assign(record(i),{reads:1,lab:true,solved:true,evidence:true,side:true,steps:['warm','check','hunt']}));
 paint('housewarming')
}
function hearthSteps(){
 return [
  ...book.map((b,i)=>[localEdition?record(i).lab:record(i).reads,'start'+i,b.title,'Main mission']),
  ...book.map((b,i)=>[record(i).side,'sideQuest'+i,pinNames[i],'Side tale']),
  ...quests.map(([title],i)=>[gems().includes(i),'quest'+i,title,'Valley mission']),
  ...relics.map(([id,title],i)=>[p.gemWins?.includes(id),'relic'+i,title,'Story gem']),
  [p.finalRead,'collection','Rowan and the Silent Bell','Whole book · Lift the note']
 ]
}
const homeReady=()=>hearthSteps().every(([done])=>done);
function checklist(){
 const steps=hearthSteps(),left=steps.filter(([done])=>!done);
 return page('<small>Building Rowan’s home · '+(steps.length-left.length)+' / '+steps.length+'</small><h1>'+(left.length?'One plank at a time':'The last step is in place')+'</h1>'+
 (left.length?'<p>Finish the stories, missions and gem puzzles. Read Rowan’s whole book and lift the note in the sand.</p>':button('housewarming','Visit Rowan’s home','gold'))+
 '<div class="list">'+left.map(([,a,title,kind])=>count()<4&&(/^(relic|collection)/.test(a))?'<span>'+title+' · Find all four pages first</span>':button(a,kind+' · '+title,'light')).join('')+'</div>'+button('map','Map'))
}
function cabinPin(){
 return homeReady()?button('cabin','<span>Rowan’s home</span>','cabinPin'):''
}
function housewarming(){
 return '<section class="hearth"><header>'+button('map','‹ Map')+(user===previewSlot?button('pick','Exit God Mode'):'')+'</header>'+
 '<div class="hearthArt" role="img" aria-label="At sunset Rowan fits the last wooden step to a cottage with a star under its curling roof."></div>'+
 '<article><small>Blossom Valley &nbsp; · &nbsp; Homecoming</small><h1>The house we built</h1><p>Rowan set the last step in place. “I made a reading nook for two. Come see.”</p><div class="row">'+button('den','Open the door','gold')+'</div></article>'+
 '<nav aria-label="Read again with Rowan">'+book.map((b,i)=>button('start'+i,'<small>1.'+(3+i)+'</small>'+b.title)).join('')+'</nav></section>'
}
const treasures=[
 [62,74,'The red satchel','Open the seam','A red pencil','The pencil pokes through a hole in the lining. Each time I ran, it tapped the folded map. So that’s how the red dot got there!'],
 [75,83,'The wooden fox','Turn it over','My first set of tracks','Dad carved my little paws into the wheels. See the bent toe? Those tiny tracks in the bark were mine. I used to race this fox up the branch.'],
 [89,39,'The brass telescope','Look east','A light across the sea','Three short flashes. A long one. That’s the signal Mum taught me for “I’m safe.” Who else knows it?'],
 [52,48,'The paper boat','Unfold the bow','A lesson in folds','I kept getting the last fold wrong. Then a note slid under my door. “Bring the corners together like ears.” It was signed with a little shell.'],
 [14,85,'Two cups of tea','Lift the little cup','A seat by the fire','Every night I set out a second cup. By dawn it’s empty. Last night I left a biscuit, too. Someone took exactly half.'],
 [10,18,'The star wheel','Turn the wheel','The missing chime','The wheel winds a cord that runs under the valley. Tug it and a shell at the stone circle rings. I built that fourth bell with Dad.'],
 [90,76,'The sea chest','Lift the latch','A ticket home','A return ticket from Treasure Cove. The passenger drew a fox instead of signing a name. I drew like that when I was six. But I’ve never been to sea.']
];
let focusSpot=-1,roomWatcher;
function den(){
 focusSpot=-1;
 return '<section class="den"><div class="roomStage"><div class="roomPlane">'+treasures.map(([x,y,label],i)=>'<button class="spark" aria-label="'+label+'" data-a="spot'+i+'" style="left:'+x+'%;top:'+y+'%"></button>').join('')+'</div></div><header>'+button('housewarming','‹ Outside')+button('map','Map')+'</header><article></article></section>'
}
function follow(){
 const stage=$('.roomStage'),plane=$('.roomPlane');
 if(!stage)return;
 const w=stage.clientWidth,h=stage.clientHeight,zoom=focusSpot>=0;
 const width=zoom?Math.max(w*1.95,h*2.7):Math.min(w,h*1672/941),height=width*941/1672;
 const [x,y]=treasures[focusSpot]||[50,50];
 const pan=(space,size,at)=>size<=space?(space-size)/2:Math.min(0,Math.max(space-size,space/2-size*at/100));
 plane.style.transform='translate3d('+pan(w,width,x)+'px,'+pan(h,height,y)+'px,0) scale('+width/1672+')';
 plane.style.setProperty('--pinScale',1672/width)
}
function inspectSpot(i,open=false){
 labReader.stop();focusSpot=i;
 const found=p.keepsakes||[],total=treasures.length;
 const [,,label,verb,title,text]=treasures[i]||[];
 const hint=found.length===total?'A slip of paper falls from the ceiling. “Pack two cups. The tide turns at dawn.”':'Tap a glint to follow Rowan. Look inside each treasure.';
 const panel=$('.den article');
 panel.innerHTML='<small>Rowan’s keepsakes · '+found.length+' / '+total+'</small><h1>'+(i<0?'The star room':open?title:label)+'</h1>'+
 (i<0||open?'<p>'+(i<0?hint:text)+'</p>':'')+'<div class="row">'+(i>=0&&!open?button('unfold'+i,verb,'gold'):'')+
 (i>=0?button('den','Whole room'):'')+button('spot'+((i+1)%total),i<0?'Follow Rowan':'Next keepsake →',open?'gold':'')+'</div>';
 game.querySelectorAll('.spark').forEach((el,j)=>{
  el.classList.toggle('known',found.includes(j));el.hidden=open||(i>=0&&i!==j);
  el.dataset.a=i===j?'unfold'+j:'spot'+j
 });
 addCardReader(panel.querySelector('.row'),panel,'h1,p');follow();
 panel.querySelector('h1').tabIndex=-1;panel.querySelector('h1').focus({preventScroll:true})
}
function cottageAction(a,n){
 if(a==='walkthrough'&&view==='pick'&&localEdition){walkthrough();return true}
 if(a.startsWith('sideDone')){
  record(n).side=true;save();paint(homeReady()?'housewarming':'checklist');return true
 }
 if(a==='checklist'){paint(a);return true}
 if(!homeReady())return false;
 if(a==='cabin'){approach([.355,.735,.695,.846],()=>paint('housewarming'));return true}
 if(a==='housewarming'||a==='den'){paint(a);return true}
 if(view==='den'&&a.startsWith('spot')){inspectSpot(n);return true}
 if(view==='den'&&a.startsWith('unfold')){
  grant('keepsakes',n);
  inspectSpot(n,true);return true
 }
 return false
}
