const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const offline of [false,true]){
  const page=await browser.newPage({viewport:offline?{width:820,height:1180}:{width:1366,height:768},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(4000);
  page.on('request',r=>{if(offline&&r.url().startsWith('http'))errors.push('network')});
  const click=s=>page.locator(s).first().click();
  const act=a=>click('[data-a="'+a+'"]'),go=a=>click('[data-g="'+a+'"]');
  const snap=async n=>{if(process.env.PREVIEW&&!offline)await page.screenshot({path:process.env.PREVIEW+n+'.jpg'})};
  await page.goto(offline?pathToFileURL(process.argv[3]).href:process.argv[2]);
  await act('pick');await act('user0');await snap('landmarks');
  const counts=await page.evaluate(async()=>{
   const ctx=new AudioContext(),keys=new Set();
   const counts=book.map((b,i)=>{
    const d=deckFor(i);
    if(d[3].flat().join(' ').toLowerCase().match(/[a-z]+/g).join()!==(b.local||b.demo).toLowerCase().match(/[a-z]+/g).join())throw Error('Text mismatch '+i);
    for(const word of d[0]){
     const {parts,suffix}=splitCard(word,i);
     if(parts.join('')+suffix!==word.toLowerCase())throw Error('Split');
     for(const k of parts)keys.add(/^(ll|ff|ss)$/.test(k)?k[0]:k)
    }
    return d.map(list=>list.length)
   });
   for(const k of keys)await ctx.decodeAudioData(Uint8Array.from(atob(previewClips[k]),c=>c.charCodeAt(0)).buffer);
   await ctx.close();return counts
  });
  console.log(offline?'Local':'Demo',counts);
  for(let i=0;i<4;i++){
   await click('.mini[data-a=visit'+i+']');
   if(i===3)await snap('field');
   await act('games'+i);if(!i){await page.waitForTimeout(500);await snap('play')}
   await go('play0');await page.waitForSelector('.wordCard .now');
   if(!i)await snap('sprint');
   await go('next');await go('menu');
   for(const k of [1,2,4]){await go('play'+k);await go('menu')}
   await go('play5');await click('.dividerLine button');await go('example');await go('menu');
   await go('play3');
   assert(await page.locator('[data-g=next]').isDisabled());
   if(!i)await snap('scoop');
   for(const chip of await page.locator('.scoop').all())await chip.click();
   await go('next');await page.keyboard.press('Escape');
   await page.waitForSelector('dialog',{state:'detached'});
   assert.equal(await page.locator('.near').count(),1);
   await click('.pullback')
  }
  await act('arcade');
  for(const j of [0,1,2,3]){
   await go('play'+j);
   if(j===0)await page.waitForSelector('.lamp:enabled');
   if(j===1)await go('fruit');
   if(j===2)for(const el of (await page.locator('.river button').all()).map((_,i)=>i+1))await page.locator('.river').getByText(String(el),{exact:true}).click();
   if(j===3){
    for(let turn=0;turn<3;turn++){
     for(const el of await page.locator('[data-g=symbol]').all()){
      await el.click();if(await page.locator('[data-g=next]').count())break
     }
     await go('next')
    }
    assert.equal(await page.locator('.fragment').count(),1)
   }
   await go('menu')
  }
  await go('close');assert.equal(await page.evaluate(()=>points()+count()),0);assert.deepEqual(errors,[]);
  await page.close()
 }
 }finally{await browser.close()}
})()
