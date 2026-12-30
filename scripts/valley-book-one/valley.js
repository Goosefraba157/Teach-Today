'use strict';
// Illustrated badges are only for game results. The map itself contains the scenery.
const landmarkNames=['The little red hat','The fallen log','Jam shop','Baseball field'];
function miniature(i){
 return '<span class="diorama" style="--crop:'+['0 0','100% 0','0 100%','100% 100%'][i]+'"></span>'
}
function landmarks(){
 return '<button class="bus" data-a="bus" aria-label="Explore the yellow bus" style="--x:46%;--y:42.7%;--u:33.2%;--v:49.5%"></button>'+destinations.map(({wide:[x,y],tall:[u,v]},i)=>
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

// Each close-up replaces a ~quarter-width portion of the overview.
// Coordinates give the subject's horizontal position for narrow tablet crops.
const viewsHD=[
 [[1,67],[1,50],[1,33]],
 [[2,35],[2,49],[2,61]],
 [[4,39],[5,51],[4,78],[0,50],[6,57],[0,50],[4,40]],
 [[3,49],[3,50],[3,51]]
];
function focusPainting(wrap){
 const tour=wrap.dataset.stop!==undefined;
 const [key,x]=viewsHD[place][tour?Number(wrap.dataset.stop):[0,1,4,1][place]];
 const id=key+'-'+x+'-'+(tour?wrap.dataset.stop:'intro');
 if(wrap.dataset.frame===id)return;
 wrap.dataset.frame=id;
 const scene=document.createElement('div');
 scene.className='closeArt art'+key;
 scene.style.setProperty('--subject',x+'%');
 scene.style.setProperty('--high',tour&&place===3?['22%','91%','54%'][wrap.dataset.stop]:'50%');
 scene.setAttribute('aria-hidden','true');
 wrap.prepend(scene);
 const img=new Image();
 img.src=getComputedStyle(scene).backgroundImage.slice(5,-2);
 img.decode().then(()=>{
  if(!scene.isConnected||wrap.dataset.frame!==id)return;
  const old=wrap.querySelector('.closeArt.ready');
  scene.classList.add('ready');
  if(old&&old!==scene){
   old.classList.remove('ready');
   setTimeout(()=>old.remove(),600)
  }
 }).catch(()=>scene.remove());
 wrap.querySelectorAll('.closeArt:not(.ready)').forEach(el=>{if(el!==scene)el.remove()})
}
function panoramaControls(){
 const icon=(a,label,path)=>'<button class="lens" data-a="'+a+'" aria-label="'+label+'" title="'+label+'" aria-pressed="false"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" aria-hidden="true">'+path+'</svg></button>';
 const full=document.fullscreenEnabled||document.webkitFullscreenEnabled;
 return '<div class="lenses">'+icon('scenery','Hide map controls','<path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3.4"/>')+
 (full?icon('expand','Full screen','<path d="M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15"/>'):'')+'</div>'
}
function updateFull(){
 const b=$('[data-a=expand]');
 if(!b)return;
 const active=!!(document.fullscreenElement||document.webkitFullscreenElement);
 b.setAttribute('aria-pressed',String(active));
 b.setAttribute('aria-label',b.title=active?'Exit full screen':'Full screen')
}
document.addEventListener('fullscreenchange',updateFull);
document.addEventListener('webkitfullscreenchange',updateFull);
async function toggleFull(){
 try{
  const root=document.documentElement;
  if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
  else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root)
 }catch{flash('Use your browser’s full screen control.')}
}

// Render the overview once at 2x per axis (four pixels per source pixel).
// Four-tap reconstruction at quarter-pixel offsets retains more edge contrast
// than browser bilinear scaling. Work in short slices and reuse one surface.
let valleySurface,paintingSource='';
async function paintTerrain(){
 const map=$('.panorama .map');
 if(!map)return;
 const src=getComputedStyle(map).backgroundImage.slice(5,-2);
 if(src===paintingSource){
  if(valleySurface)map.prepend(valleySurface);
  return
 }
 paintingSource=src;valleySurface=null;
 const img=new Image();img.src=src;
 try{
  await img.decode();
  if(src!==paintingSource)return;
  const w=img.naturalWidth,h=img.naturalHeight;
  const surface=document.createElement('canvas');
  surface.width=w*2;surface.height=h*2;surface.className='terrain';surface.setAttribute('aria-hidden','true');
  const c=surface.getContext('2d',{alpha:false});
  c.drawImage(img,0,0);
  const input=c.getImageData(0,0,w,h).data,output=c.createImageData(2*w,2*h),data=output.data;
  const row=w*4,tmp=new Uint8ClampedArray(row*2*h);
  const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
  let stamp=performance.now();
  for(let pass=0;pass<2;pass++){
   const a=pass?tmp:input,b=pass?data:tmp;
   const step=pass?row*2:4,limit=pass?h:w;
   // Horizontal pass fills a double-width buffer, vertical fills the canvas.
   for(let y=0;y<h;y++){
    if(performance.now()-stamp>7){await pause();stamp=performance.now();if(src!==paintingSource)return}
    for(let j=0;j<(pass?row*2:row);j++){
     const x=pass?y:j>>2,k=pass?y*row*2+j:y*row+j;
     const q=pass?y*row*4+j:y*row*2+(j>>2)*8+(j&3);
     const m=x?k-step:k,n=x+1<limit?k+step:k;
     const l=x>1?m-step:m,r=x+2<limit?n+step:n;
     b[q]=(116*a[k]+30*a[m]-13*a[n]-5*a[l])/128;
     b[q+step]=(116*a[k]+30*a[n]-13*a[m]-5*a[r])/128
    }
   }
  }
  if(src!==paintingSource)return;
  c.putImageData(output,0,0);
  valleySurface=surface;
  $('.panorama .map')?.prepend(surface)
 }catch{if(src===paintingSource)paintingSource=''} // Original painting stays visible.
}
