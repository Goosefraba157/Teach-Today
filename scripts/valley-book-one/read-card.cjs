const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const local of [false,true]){
  const page=await browser.newPage({viewport:local?{width:768,height:1024}:{width:1366,height:768},hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(3500);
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
  await act('pick');await act('user0');
  await page.evaluate(()=>{book.forEach((b,i)=>record(i).reads=1);act('gems');window.manual=true});
  const button='dialog .readAll';
  const end=()=>page.evaluate(()=>heard.at(-1).onend());
  for(const i of [2,0,1,3]){
   await act('relic'+i);
   const prior=await page.evaluate(()=>points());
   await tap(button);
   assert.equal(await say(),await page.evaluate(i=>relics[i][1],i));
   assert.equal(await page.locator(button).innerText(),'Stop');
   if(i===2){
    await end();await page.waitForFunction(()=>heard.at(-1).text==='Against the stream');
    await end();await page.waitForFunction(()=>heard.at(-1).text.startsWith('Every fall'));
    assert.equal(await say(),await page.locator('.spread section > p').textContent());
    await page.evaluate(()=>heard.at(-1).onboundary({charIndex:heard.at(-1).text.indexOf('It sails')}));
    assert.match(await page.evaluate(()=>[...CSS.highlights.get('valleyGlow')].map(r=>r.toString()).join('')),/It sails up the stream/);
    if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+(local?'pad':'lap')+'Blue.jpg'});
    await end();await page.waitForFunction(()=>!labReader.busy());
    assert.equal(await page.locator(button).innerText(),'Read all');
    await tap(button)
   }
   await tap(button);
   assert.equal(await page.locator('.readingTrace').count(),0);
   assert.equal(await page.evaluate(()=>points()),prior);
   await tap(button);await tap('[data-g=returnGems]');
   await page.waitForSelector('dialog',{state:'detached'});
   assert.equal(await page.evaluate(()=>labReader.busy()),false)
  }
  await act('map');await act('visit4');await tap('.listenRow .readAll');
  assert.equal(await say(),'Windmill Hill');await act('quest7');
  await tap(button);assert.equal(await say(),await page.locator('dialog h2').innerText());
  if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+(local?'pad':'lap')+'Invite.jpg'});
  await tap('[data-g=close]');await act('map');await act('collection');await tap('[data-g=beginBook]');
  assert.equal(await page.locator(button).count(),0);
  assert.deepEqual(errors,[]);console.log(local?'offline':'sample','card order, cues, stop, replay and no extra points passed');
  await page.close()
 }
 }finally{await browser.close()}
})()
