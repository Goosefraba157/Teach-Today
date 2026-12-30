const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const [width,height,offline] of [[1366,768,false],[768,1024,true]]){
   const p=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'no-preference'});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const tap=k=>p.locator('[data-a="'+k+'"]').first().tap();
   await p.goto(offline?pathToFileURL(process.argv[3]).href:process.argv[2]);
   await tap('pick');await tap('user0');
   for(const i of [5,4,6,7]){
    if(offline){
     const xy=await p.evaluate(i=>landscapeStops[i-4].slice(2),i);
     await p.touchscreen.tap(xy[0]*width,xy[1]*height)
    }else await tap('visit'+i);
    await p.waitForTimeout(540);
    assert(await p.evaluate(()=>flight&&flight.map.getBoundingClientRect().width>1.6*flight.map.offsetWidth));
    if(process.env.PREVIEW)await p.screenshot({path:process.env.PREVIEW+width+'land'+i+'.jpg'});
    await p.waitForSelector('.scene',{timeout:2500});
    assert.deepEqual(await p.evaluate(()=>[place,view,points()]),[i,i===5?'home':'scene',0]);
    await tap('map')
   }
   await tap('visit4');await p.keyboard.press('Escape');await p.waitForTimeout(1190);
   assert(await p.evaluate(()=>!flight&&view==='map'));
   await tap('missions');await tap('quest2');await p.waitForSelector('dialog[open]');
   await p.locator('[data-g=close]').tap();assert(await p.evaluate(()=>!flight&&!document.querySelector('.map').inert));
   await p.emulateMedia({reducedMotion:'reduce'});await tap('map');await tap('visit5');
   assert.equal(await p.evaluate(()=>view),'home');
   assert.deepEqual(errors,[]);console.log(width,'landmark camera passed');await p.close()
  }
 }finally{await browser.close()}
})();
