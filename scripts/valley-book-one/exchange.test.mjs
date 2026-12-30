import {demoReceiver} from './exchange.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const ids=Array.from(readFileSync(new URL('book.js',import.meta.url),'utf8').matchAll(/id:'([^']+)'/g),m=>m[1]);
assert.equal(new Set(ids).size,4);
for(const passageId of ids){
 const {issue,receive,attempts}=demoReceiver(passageId,'demo-1');
 const base={schema:'reading-lab.v1',mode:'demo',passageId,contentVersion:'demo-1',launchRef:'a',attemptRef:'one'};
 let seq=0;
 function send(type,args={},status='accepted'){
  const e={...base,type,eventId:'e'+ ++seq,...args};
  assert.deepEqual(receive(e),{eventId:e.eventId,status});return e
 }
 issue('a','one');send('start');send('activity',{phase:'story',sentenceIndex:0});
 send('exit',{reason:'pause',checkpointRef:'checkpoint'});
 issue('b','one');base.launchRef='b';
 send('resume',{checkpointRef:'checkpoint',contentVersion:'old'},'rejected');
 send('resume',{checkpointRef:'other'},'rejected');
 send('resume',{checkpointRef:'checkpoint'});
 send('activity',{launchRef:'a',phase:'story'},'rejected');
 send('assistance',{kind:'wordSounds',source:'student',sentenceIndex:2});
 send('assistance',{kind:'wordSounds',source:'automatic',sentenceIndex:2});
 send('readingComplete',{evidence:'studentConfirmed'});
 function finish(reading){
  send('activity',{phase:'practice',questionsCorrect:2,questionAttempts:3,wordsCompleted:3});
  const practice={finalRetell:'studentConfirmed'};
  const original=send('practiceComplete',practice);
  assert.equal(receive(original).status,'duplicate');
  assert.equal(receive({...original,finalRetell:'changed'}).status,'rejected');
  send('practiceComplete',practice);
  const sticker={kind:'passageSticker',action:'addStar'};
  send('collectible',sticker);send('collectible',sticker);
  send('completion',{reading,practice:'complete'});send('exit',{reason:'returnToMap'});
  assert.equal(receive(original).status,'duplicate');
  const a=attempts.get(base.attemptRef);
  assert.deepEqual([a.stars,a.points,a.reading],[1,10,reading]);
 }
 finish('studentConfirmed');
 const a=attempts.get('one');assert.deepEqual([a.requested,a.modeled],[1,1]);
 issue('c','two');base.launchRef='c';base.attemptRef='two';
 send('reread',{previousAttemptRef:'one'});finish('unknown');
 send('start',{mode:'live'},'rejected');
 assert.equal(attempts.size,2);
 console.log(passageId,'passed')
}
