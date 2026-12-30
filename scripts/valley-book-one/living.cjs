const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const local of [false,true]){
  const page=await browser.newPage({viewport:local?{width:768,height:1024}:{width:1366,height:768},hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  if(local)page.on('request',r=>{if(r.url().startsWith('http'))errors.push('network')});
  await page.addInitScript(()=>{
   window.heard=[];
   const timer=window.setTimeout;
   window.setTimeout=(fn,ms,...args)=>{
    if(ms===28000)window.idleTip=fn;
    return timer(fn,ms,...args)
   };
   Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{lang:'en-US',localService:false},{lang:'en-US',localService:true}],
    speak:u=>{heard.push(u);u.onstart?.();if(!window.manual)u.onend?.()},
    cancel:()=>{}
   }});
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  });
  await page.goto(local?pathToFileURL(process.argv[3]).href:process.argv[2]);
  const say=()=>page.evaluate(()=>heard.at(-1)?.text);
  const tap=s=>page.locator(s).first().tap();
  const act=a=>tap('[data-a="'+a+'"]');
  const snap=async label=>{if(process.env.PREVIEW){await page.waitForTimeout(350);await page.screenshot({path:process.env.PREVIEW+(local?'pad':'lap')+label+'.jpg'})}};
  await act('pick');await act('user0');await act('options');await act('ambience');await act('map');
  assert(await page.evaluate(()=>p.ambience&&!!ac));
  for(let i=0;i<4;i++){
   await act('visit'+i);await act('inside'+i);
   if(!i)await snap('Tree');
   if(local){
    await act('sideQuest'+i);
    assert.equal(await page.evaluate(()=>count()),0);
    await act('start'+i);
    const frame=page.frameLocator('iframe');
    await frame.locator('#bookChoice').waitFor({state:'attached'});
    assert.equal(await frame.locator('#bookChoice').evaluate(el=>el.selectedIndex),i);
    await page.waitForFunction(()=>document.querySelector('iframe').isConnected);
    await frame.locator('body').evaluate(()=>{award('warm0')});
    await page.waitForFunction(i=>record(i).steps?.length,i);
    await frame.locator('body').evaluate(()=>recordHelp('the','hfw'));
    await page.waitForFunction(()=>p.words?.the);
    await act('map');await act('visit'+i);await act('inside'+i)
   }
   await act('echo'+i);await act('modelEcho');
   await page.waitForFunction(()=>document.getElementById('turnHint').textContent.startsWith('Your turn'),null,{timeout:15000});
   assert(await page.evaluate(i=>heard.slice(-deckFor(i)[3][0].length).map(u=>u.text).join(' ')===deckFor(i)[3][0].map(t=>t.trim()).join(' '),i));
   await act('nextEcho');await act('map')
  }
  assert.equal(await page.evaluate(()=>count()),0);
  await page.evaluate(()=>{book.forEach((_,i)=>Object.assign(record(i),{reads:1,open:false}));save();paint('map')});await snap('Changed');
  for(let i=0;i<4;i++){
   await act('nature'+i);await act('uncover'+i);if(!i)await snap('Bloom');
   await act('keep'+i);await act('hearWord');await act(i?'easyWord':'againWord');if(i===3)await snap('Pocket');await act('map')
  }
  assert.equal(await page.evaluate(()=>points()),local?60:40); // Four native warm-up signals in the offline test.
  await page.reload();await act('pick');await act('user0');
  assert(await page.evaluate(()=>nextIdea()[2]==='pocket'&&p.notes.length===4&&p.words.bloom.tries===1&&p.words.seal.easy));
  await act('pick');await act('user1');assert(await page.evaluate(()=>!p.words&&!p.notes&&!p.ambience));
  if(local){
   const hash=await page.evaluate(()=>book[0].id);
   await page.goto(pathToFileURL(process.argv[3]).href+'#'+hash);await page.reload();
   await act('user0');await page.frameLocator('iframe').locator('#bookChoice').waitFor({state:'attached'})
  }
  assert.deepEqual(errors,[]);console.log(local?'offline':'sample','echo, routes, ambience, discoveries, growth and isolation passed');
  await page.close()
 }
 }finally{await browser.close()}
})()
