'use strict';
// Illustrated badges are only for game results. The map itself contains the scenery.
const landmarkNames=['The little red hat','The fallen log','Jam shop','Baseball field'];
function miniature(i){
 return '<span class="diorama" style="--crop:'+['0 0','100% 0','0 100%','100% 100%'][i]+'"></span>'
}
function landmarks(){
 return destinations.map(({wide:[x,y],tall:[u,v]},i)=>
 '<button class="mini" data-a="visit'+i+'" aria-label="'+landmarkNames[i]+' · '+book[i].title+'" style="--x:'+100*x+'%;--y:'+100*y+'%;--u:'+100*u+'%;--v:'+100*v+'%"></button>').join('')
}

// The two paintings have different compositions. Each stop uses normalized
// coordinates in both, so turning the tablet keeps the same story moment.
const storyPlaces=[
 [
  ['The treehouse','Who is on the porch?',.256,.375,.256,.265],
  ['The rug','What could fit inside the red bag?',.223,.395,.22,.27],
  ['The bedroom','What can you see beside the bed?',.195,.38,.174,.265]
 ],
 [
  ['The meadow path','Follow the path with your finger. Where does it lead?',.287,.88,.19,.802],
  ['The log','What might trip someone here?',.323,.794,.206,.776],
  ['The stone wall','Where could two people sit and rest?',.366,.754,.21,.72]
 ],
 [
  ['Orchard cottage','What would you bring home for someone you love?',.121,.783,.155,.62],
  ['The mill shop','What do you see under the blue awning?',.57,.247,.9,.17],
  ['The bench','What might you ask a friend here?',.21,.861,.155,.665],
  ['The bus','Where might the bus take you?',.46,.427,.332,.495],
  ['The big shop','Can you spot the jars by the bridge?',.35,.586,.78,.535],
  ['The ride back','What would you carry on the bus?',.46,.427,.332,.495],
  ['Back home','Tell the trip in order. Where did it start?',.121,.783,.155,.62]
 ],
 [
  ['The stands','Who has the best view of the game?',.859,.201,.657,.197],
  ['Home plate','Where does the batter stand?',.865,.26,.625,.237],
  ['Around the bases','Trace the way around the diamond.',.86,.245,.618,.223]
 ]
];
function tourControls(){
 return '<section class="tour" aria-label="Story places">'+button('previousStop','‹ Back')+
 '<div aria-live="polite" aria-atomic="true"><small></small><h3></h3><p></p></div>'+
 button('nextStop','Next ›','gold')+'</section>'
}
function tourStop(n){
 const path=storyPlaces[place],wrap=$('.near'),card=$('.peek');
 if(n<0||n>=path.length){
  delete wrap.dataset.stop;
  $('.tour').remove();card.inert=false;aim();
  $('.tourStart').focus({preventScroll:true});return
 }
 if(!$('.tour')){
  card.stopQuestion?.();card.inert=true;
  wrap.insertAdjacentHTML('beforeend',tourControls())
 }
 wrap.dataset.stop=n;
 $('.tour small').textContent='Story '+(place+1)+' · Place '+(n+1)+' of '+path.length;
 $('.tour h3').textContent=path[n][0];$('.tour p').textContent=path[n][1];
 $('.tour [data-a=previousStop]').textContent=n?'‹ Back':'Story';
 $('.tour [data-a=nextStop]').textContent=n===path.length-1?'Story':'Next ›';
 aim();
 if(!$('.tour').contains(document.activeElement))$('.tour .gold').focus({preventScroll:true})
}
