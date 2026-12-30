// Fictional protocol test double only. No browser transport, account or persistence.
export function demoReceiver(passageId,contentVersion){
 const attempts=new Map(),seen=new Map(),activeLaunches=new Map();
 const issue=(launchRef,attemptRef)=>activeLaunches.set(launchRef,attemptRef);
 function receive(e){
  const ack=status=>({eventId:e?.eventId,status});
  if(!e||e.schema!=='reading-lab.v1'||e.mode!=='demo'||e.passageId!==passageId||
     e.contentVersion!==contentVersion||!e.launchRef||!e.attemptRef||
     activeLaunches.get(e.launchRef)!==e.attemptRef||!e.eventId)return ack('rejected');
  const payload=JSON.stringify(e,Object.keys(e).sort());
  if(seen.has(e.eventId))return ack(seen.get(e.eventId)===payload?'duplicate':'rejected');
  let state=attempts.get(e.attemptRef);
  if(['start','reread'].includes(e.type)){
   if(state||e.type==='reread'&&attempts.get(e.previousAttemptRef)?.phase!=='closed')return ack('rejected');
   state={reading:'unknown',practice:false,stars:0,requested:0,modeled:0,points:0,phase:'open',launch:e.launchRef};
   attempts.set(e.attemptRef,state);
  }else if(e.type==='resume'){
   if(state?.phase!=='paused'||state.launch===e.launchRef||state.checkpoint!==e.checkpointRef)return ack('rejected');
   state.launch=e.launchRef;state.phase='open';delete state.checkpoint;
  }else{
   if(state?.phase!=='open'||state.launch!==e.launchRef)return ack('rejected');
   switch(e.type){
    case 'exit':
     if(e.reason==='pause'&&e.checkpointRef){state.phase='paused';state.checkpoint=e.checkpointRef}
     else if(e.reason==='returnToMap')state.phase='closed';
     else return ack('rejected');
     break;
    case 'activity':
     if(!['story','practice'].includes(e.phase))return ack('rejected');
     state.lastPhase=e.phase;break;
    case 'assistance':
     if(e.source==='student')state.requested++;
     else if(e.source==='automatic')state.modeled++;
     else return ack('rejected');
     break;
    case 'readingComplete':
     if(e.evidence!=='studentConfirmed')return ack('rejected');
     state.reading='studentConfirmed';break;
    case 'practiceComplete':
     if(e.finalRetell!=='studentConfirmed')return ack('rejected');
     state.practice=true;state.points=10;break;
    case 'collectible':
     if(!state.practice||e.kind!=='passageSticker'||e.action!=='addStar')return ack('rejected');
     state.stars=1;break;
    case 'completion':
     if(e.reading!==state.reading||e.practice!=='complete'||!state.practice)return ack('rejected');
     break;
    default:return ack('rejected');
   }
  }
  seen.set(e.eventId,payload);return ack('accepted');
 }
 return {issue,receive,attempts};
}
