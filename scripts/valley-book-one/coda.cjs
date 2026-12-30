const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const local of [false,true]){
  const p=await browser.newPage({viewport:local?{width:768,height:1024}:{width:1366,height:768},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,140))});
  p.setDefaultTimeout(5500);
  if(local)p.on('request',r=>{if(r.url().startsWith('http'))errors.push('external request')});
  await p.goto(local?pathToFileURL(process.argv[3]).href:process.argv[2]);
  const tap=s=>p.locator(s).first().tap(),act=a=>tap('[data-a="'+a+'"]'),go=a=>tap('[data-g="'+a+'"]');
  const snap=async label=>{if(process.env.PREVIEW){await p.waitForTimeout(300);await p.screenshot({path:process.env.PREVIEW+(local?'pad':'lap')+label+'.jpg'})}};
  await act('pick');await act('user0');
  assert.equal(await p.locator('[data-a=collection]').count(),0);
  for(let i=0;i<4;i++){
   await act('visit'+i);await act('start'+i);
   if(local){
    const f=p.frameLocator('iframe');
    await f.locator('#bookChoice').waitFor({state:'attached'});
    assert.equal(await f.locator('#bookChoice').evaluate(el=>el.selectedIndex),i);
    assert.equal(await p.evaluate(()=>count()),i);
    // Simulate only the lesson's final transition, keeping the native guard.
    await f.locator('body').evaluate(()=>{finishStory();award('warm1');award('warm2')});
    await p.waitForFunction(i=>record(i).steps?.length===1,i);
    assert.equal(await p.evaluate(()=>count()),i);
    await f.locator('body').evaluate(()=>{task=endStep;finishStory()});
    await p.waitForSelector('[data-a=collect]');await act('collect')
   }else await act('finish');
   await act('practice'+i);await act('pick'+[0,1,1,2][i]);
   await act('evidence');assert.equal(await p.locator('[data-a^=proof]').count(),3);
   const initial=await p.evaluate(()=>points());
   await act('proof1');assert.equal(await p.evaluate(()=>points()),initial);await act('proof0');
   assert.equal(await p.evaluate(()=>points()),initial+20);
   await act('map');console.log(local?'lesson':'sample',i,'passed')
  }
  await act('collection');await snap('Cover');await go('beginBook');
  for(let i=0;i<8;i++){
   assert(await p.locator('.chapterLines').isVisible());
   if(i===1||i===5)await snap('Page'+i);
   await go('nextLeaf')
  }
  await go('lift');await snap('Shore');await go('trials');await snap('Games');
  await go('trial0');for(let i=0;i<4;i++)await go('memory'+i);
  const score=await p.evaluate(()=>points());
  await go('retryTrial');for(let i=0;i<4;i++)await go('memory'+i);
  assert.equal(await p.evaluate(()=>points()),score);
  await go('other');await go('trial2');
  for(let j=0;j<3;j++){
   const answer=await p.evaluate(()=>document.querySelector('.cue').textContent.split('“')[1].split('”')[0][[...document.querySelectorAll('.alchemy span')].indexOf(document.querySelector('.alchemy .change'))]);
   await p.locator('[data-g=swap]').getByText(answer,{exact:true}).tap();
   await p.waitForFunction(()=>document.querySelector('[data-g=retryTrial], [data-g=swap]:enabled'))
  }
  await go('other');
  await p.evaluate(()=>{
   window.shown=[];
   new MutationObserver(entries=>{for(const {target} of entries)if(target.matches('.signal'))shown.push(target.dataset.g)}).observe(document.querySelector('dialog'),{attributes:true,attributeFilter:['class'],subtree:true})
  });
  await go('trial1');await p.waitForSelector('[data-g=knock0]:enabled');
  const taps=await p.evaluate(()=>shown);assert.equal(taps.length,4);
  for(const key of taps)await go(key);
  await p.waitForSelector('[data-g=retryTrial]');
  assert.equal(await p.evaluate(()=>p.trials.length),3);
  await go('returnBook');await go('secretMap');await snap('Gems');
  for(let i=0;i<4;i++){await act('relic'+i);if(!i)await snap('Secret');await go('returnGems');await p.waitForSelector('dialog',{state:'detached'})}
  assert.equal(await p.evaluate(()=>p.secrets.length),4);
  await act('map');await act('journal');await act('rewards');await act('scarf3');await act('map');
  for(const i of [4,5,6,7]){
   await act('visit'+i);await snap('Place'+i);assert.equal(await p.locator('.sparkKey').count(),3);
   const hint=await p.locator('.landmarkPlay p').innerText(),keys=p.locator('.sparkKey');
   const labels=await keys.allTextContents();
   const target=hint.split('“')[1]?.split('”')[0];
   const sequence=i===4?['S','L','M']:i===5?hint.split('. ')[1].split(' · '):i===6?[...target]:labels.filter(x=>x.endsWith(target.slice(1)));
   const before=await p.evaluate(()=>points());
   for(const [j,key] of sequence.entries()){
    await keys.nth(labels.indexOf(key)).tap();
    if(i===6)await p.waitForFunction(j=>!document.querySelector('.landmarkPlay p').textContent.startsWith('Cross')&&(document.querySelector('.landmarkPlay button')||document.querySelector('.landmarkPlay p').textContent.split(' …')[0].split(' · ').length>j),j)
   }
   if(i===6)await p.waitForSelector('.landmarkPlay button');
   assert.equal(await p.evaluate(()=>points()),before+5);
   if(i!==4)await tap('.landmarkPlay button');
   await act('map')
  }
  await p.reload();await act('pick');await act('user0');assert.equal(await p.evaluate(()=>p.scarf),3);
  await act('pick');await act('user1');assert.deepEqual(await p.evaluate(()=>[points(),count()]),[0,0]);
  assert.deepEqual(errors,[]);console.log('coda passed',local);await p.close()
 }
 }finally{await browser.close()}
})();
