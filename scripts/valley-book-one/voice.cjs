const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1024,height:768},hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.argv[2]);
  const tap=a=>page.locator('[data-a="'+a+'"]').first().tap();
  await page.evaluate(()=>{
   // Keep actual Web Audio. Supply deterministic speech boundary events for headless Chrome.
   window.lines=[];
   Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{lang:'en-US',localService:true}],
    speak:u=>{lines.push(u.text);window.currentLine=u;u.onstart()},
    cancel:()=>{window.currentLine=null}
   }});
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  });
  for(const a of ['continue','continue','pick','user0'])await tap(a);
  for(const [i,word,parts] of [[0,'cat','cat'],[1,'lip?','lip'],[2,'jam?','jam'],[3,'Nick','Nick']]){
   await tap('visit'+i);
   if(!i){
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(()=>lines.length),0);
    await page.waitForSelector('.phrase .lit',{timeout:2000});
    await page.evaluate(()=>currentLine.onboundary({name:'word',charIndex:19}));
    assert.equal(await page.locator('.lit').innerText(),'cat');
    await page.locator('.painting').tap();
    assert.equal(await page.locator('.painting.detail').count(),1)
   }
   await page.locator('.phrase').getByText(word,{exact:true}).tap();
   await page.waitForSelector('.tiles .sounding',{timeout:3000});
   assert.equal(await page.locator('.tiles').textContent(),parts);
   if(i===2)assert.equal(await page.locator('.glue').textContent(),'am');
   if(i===3)assert.equal(await page.locator('.tiles button').last().textContent(),'ck');
   if(!i&&process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+'cards.jpg'});
   await page.waitForFunction(w=>window.currentLine?.text===w,parts,{timeout:6000});
   await page.evaluate(()=>currentLine.onend());
   await page.locator('.tiles button').first().tap();
   await page.waitForSelector('.sounding',{timeout:2000});
   await page.keyboard.press('Escape');
   assert.equal(await page.evaluate(()=>count()+points()),0);
  }
  for(const a of ['options','narrate','map','visit0'])await tap(a);
  await page.waitForTimeout(1400);
  assert.equal(await page.evaluate(()=>lines.length),5);
  await page.locator('.listen').tap();
  await tap('start0');
  assert.equal(await page.evaluate(()=>window.currentLine),null);
  assert.deepEqual(errors,[]);
  console.log('All four clip sequences, word boundaries, image zoom, cancellation, autoplay and progress passed')
 }finally{await browser.close()}
})()
