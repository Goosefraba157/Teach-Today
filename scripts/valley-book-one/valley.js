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
