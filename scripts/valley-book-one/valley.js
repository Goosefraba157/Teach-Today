'use strict';
// Each miniature travels with the painted map, including during camera moves.
const landmarkNames=['The little red hat','The fallen log','Jam shop','Baseball field'];
function miniature(i){
 return '<span class="diorama" style="--crop:'+['0 0','100% 0','0 100%','100% 100%'][i]+'"></span>'
}
function landmarks(){
 return [[25,35,22,22],[34,67,32,66],[56,50,49,51],[85,15,52,15]].map(([x,y,u,v],i)=>
 '<button class="mini" data-a="visit'+i+'" aria-label="'+landmarkNames[i]+' · '+book[i].title+'" style="--x:'+x+'%;--y:'+y+'%;--u:'+u+'%;--v:'+v+'%">'+miniature(i)+'</button>').join('')
}
