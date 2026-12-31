const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const [width,height] of [[1366,768],[768,1024]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true});
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,100))});
  p.setDefaultTimeout(13000);
  const tap=s=>p.locator(s).first().tap(),act=a=>tap('[data-a="'+a+'"]'),go=a=>tap('[data-g="'+a+'"]');
  const snap=async label=>{if(process.env.PREVIEW){await p.waitForTimeout(650);await p.screenshot({path:process.env.PREVIEW+width+label+'.jpg'})}};
  await p.addInitScript(()=>{
   // Drop the first end event and deliver it late after the player advances.
   window.utterances=[];
   Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{lang:'en-US',localService:true}],
    speaking:false,pending:false,
    speak(u){
     this.speaking=true;utterances.push(u);u.onstart?.();
     const dropped=window.drop;window.drop=false;
     setTimeout(()=>{this.speaking=false;if(!dropped)u.onend?.();else setTimeout(()=>u.onend?.(),700)},60)
    },cancel(){this.speaking=false}
   }});
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  });
  const origin='http://127.0.0.1:8805';
  await p.goto(origin);await act('pick');await act('user0');
  assert(await p.evaluate(()=>localEdition));
  for(let i=0;i<4;i++){
   await act('visit'+i);await act('start'+i);
   const f=p.frameLocator('iframe');
   await f.locator('#forward').waitFor();
   assert.equal(await f.locator('#bookChoice').evaluate(el=>el.selectedIndex),i);
   await act('map')
  }
  console.log(width,'opened four main missions');
  await p.evaluate(()=>{book.forEach((_,i)=>record(i).reads=1);paint('journal')});
  const before=()=>p.evaluate(()=>{window.drop=true;utterances.length=0});
  const verify=async n=>{
   await p.waitForFunction(()=>!labReader.busy());assert.equal(await p.evaluate(()=>utterances.length),n)
  };
  await act('finale');await go('leaf0');
  await before();await go('readPage');await verify(await p.locator('.phraseUnit').count());
  await go('readPage');await go('pausePage');assert(await p.evaluate(()=>!labReader.busy()));await go('close');
  await act('map');await act('visit0');await act('games0');await go('play5');
  await p.locator('.dividerLine button').nth(1).tap();await go('compare');
  await before();await go('listen0');await verify(await p.locator('.take').first().locator('span').count());
  await go('listen1');await go('vote0');await go('close');await act('map');
  await p.evaluate(()=>paint('ending'));await snap('Ending');await before();await tap('.readAll');await verify(2);
  await act('gems');
  for(const i of [0,1,2,3]){
   await act('relic'+i);await go('startGem');await snap('Gem'+i);
   if(i===1){
    await p.waitForSelector('.traceKey:enabled');
    await p.evaluate(()=>{
     window.notes=[];new MutationObserver(entries=>{for(const {target} of entries)if(target.matches('.traceKey.litGem'))notes.push([...document.querySelectorAll('.traceKey')].indexOf(target))}).observe(document.querySelector('.tracePath'),{attributes:true,attributeFilter:['class'],subtree:true})
    });
    await go('ringAgain');await p.waitForSelector('.traceKey:enabled');
    const notes=await p.evaluate(()=>notes);assert.equal(notes.length,4);
    for(const n of notes)await p.locator('.traceKey').nth(n).tap()
   }else for(let j=0;j<(i===3?3:4);j++)await p.locator('.traceKey').nth(j).tap();
   await p.waitForSelector('[data-g=againGem]');await go('againGem');
   if(i===0)for(let j=0;j<4;j++)await p.locator('.traceKey').nth(j).tap();
   await go('returnGems');await p.waitForSelector('dialog',{state:'detached'})
  }
  assert.deepEqual(await p.evaluate(()=>[p.gemWins.length,points()]),[4,100]);
  await act('map');await act('journal');await act('pocket');await act('saveWord0');await snap('Word');
  await act('hearWord');await p.waitForFunction(()=>!labReader.busy());
  assert.match(await p.locator('#wordTip').textContent(),/Your turn/);
  assert.deepEqual(errors,[]);console.log(width,'dropped events, read page, Hear A and B, gems, replay, word feedback passed');await p.close()
 }
 }finally{await browser.close()}
})()
