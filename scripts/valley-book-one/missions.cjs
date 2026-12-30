const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const offline of [false,true]){
  const page=await browser.newPage({viewport:offline?{width:768,height:1024}:{width:1366,height:768},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
  page.setDefaultTimeout(4000);
  page.on('request',r=>{if(offline&&r.url().startsWith('http'))errors.push('network')});
  const click=s=>page.locator(s).first().click(),act=a=>click('[data-a="'+a+'"]'),go=a=>click('[data-g="'+a+'"]');
  const snap=async n=>{if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+(offline?'pad':'lap')+n+'.jpg'})};
  await page.goto(offline?pathToFileURL(process.argv[3]).href:process.argv[2]);
  await page.evaluate(()=>{
   window.spoken=[];window.sounds=[];
   Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{lang:'en-US',localService:true}],cancel(){},speak(u){spoken.push(u.text);u.onend?.()}}});
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
    for(const [k,v] of gameBuffers)v.then(b=>{if(b===this.buffer)sounds.push(k)});
    this.playbackRate.value=10;return start.apply(this,args)
   }
  });
  await act('pick');await act('user0');await act('missions');await page.waitForTimeout(350);await snap('map');
  const pins=await page.locator('.questPin').evaluateAll(list=>list.map(el=>el.getBoundingClientRect().toJSON()));
  assert.equal(pins.length,9);
  for(const [i,a] of pins.entries())for(const b of pins.slice(i+1))assert(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,'Overlap '+i);
  for(let i=0;i<9;i++){
   await act('quest'+i);if(i===1)await snap('invite');await go('accept');
   for(let step=0;step<7;step++){
    if(await page.locator('.gemPrize').count())break;
    if(!step&&i===8){
     assert.equal(await page.locator('.memoryStill').count(),3);
     await page.locator('.memoryStill').first().evaluate(async el=>{
      const image=new Image();image.src=getComputedStyle(el).backgroundImage.slice(5,-2);
      await image.decode()
     });
    }
    if(!step&&[1,2,4,7,8].includes(i))await snap('game'+i);
    if(i===2){
     await page.waitForSelector('.inputs button:enabled');
     const seq=await page.evaluate(n=>sounds.slice(-n),step+2);
     for(const k of seq)await page.locator('.inputs').getByText(k,{exact:true}).click()
    }else if(i===6){
     for(let j=0;j<3;j++){
      await click('.lights button:enabled');
      const word=await page.evaluate(()=>spoken.at(-1));
      await page.locator('.inputs').getByText(word,{exact:true}).click()
     }
    }else{
     await page.evaluate(()=>{
      for(let j=0;j<10&&!document.querySelector('[data-g=advance]');j++)
       for(const b of [...document.querySelectorAll('.inputs button:enabled,.hunt button:enabled')])if(b.isConnected)b.click()
     })
    }
    await go('advance')
   }
   assert.equal(await page.locator('.gemPrize').count(),1,'game '+i);await go('rematch');await go('close')
  }
  assert.deepEqual(await page.evaluate(()=>[gems().length,count(),points()]),[9,0,90]);
  await act('map');
  for(const i of [2,0,1,3]){
   await act('visit'+i);await act('start'+i);if(offline)await act('quick'+i);await act('finish');await act('chapter'+i);
   assert.equal(await page.locator('.chapter h3').innerText(),await page.evaluate(i=>pagesOfRowan[i].title,i));
   if(i===2)assert.deepEqual(await page.evaluate(()=>[0,1,2,3].map(openPage)),[false,false,true,false]);
   await go('curve');await go('readPage');await go('pausePage');
   const word=await page.evaluate(i=>pagesOfRowan[i].focus,i);
   await page.locator('.term').filter({hasText:new RegExp('^'+word+'[.?!]?$','i')}).first().click();
   await page.waitForTimeout(550);await snap('page'+i);
   if(i===3)assert.equal(await page.locator('.ending').count(),1);
   if(i===2)assert.equal(await page.locator('.blendPane .glue').count(),1);
   await go('close');await act('map')
  }
  await act('finale');await snap('book');await go('leaf3');await go('turn');
  assert.equal(await page.locator('h1').innerText(),'The page that smells of salt');
  await page.reload();await act('pick');await act('user0');
  assert.deepEqual(await page.evaluate(()=>[count(),gems().length]),[4,9]);
  await act('pick');await act('user1');assert.deepEqual(await page.evaluate(()=>[count(),gems().length]),[0,0]);
  assert.deepEqual(errors,[]);console.log(offline?'offline':'demo','all nine missions, replay, chapters, profile isolation passed');await page.close()
 }
 }finally{await browser.close()}
})()
