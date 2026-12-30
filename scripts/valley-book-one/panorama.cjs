const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const [width,height,local] of [[1806,910,false],[1913,988,false],[1024,768,true],[768,1024,false],[820,1180,true],[390,844,false]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
  const act=k=>p.locator('[data-a="'+k+'"]').first().tap();
  const snap=async n=>{if(process.env.PREVIEW)await p.screenshot({path:process.env.PREVIEW+width+n+'.jpg'})};
  await p.goto(local?pathToFileURL(process.argv[3]).href:process.argv[2]);
  await act('pick');await act('user0');
  const checkArt=async()=>assert.deepEqual(await p.locator('.map').evaluate(async el=>{
   const image=new Image();image.src=getComputedStyle(el).backgroundImage.slice(5,-2);
   await image.decode();return [image.naturalWidth,image.naturalHeight]
  }),width>height?[3840,2162]:[2560,3200]);
  await checkArt();
  await snap('HD');
  assert.deepEqual(await p.locator('.mapWrap').boundingBox(),{x:0,y:0,width,height});
  const covered=await p.evaluate(()=>[...document.querySelectorAll('.panorama button')].filter(b=>{
   const r=b.getBoundingClientRect();return r.width&&!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }).map(b=>b.dataset.a));
  assert.deepEqual(covered,[],width+' hidden '+covered);
  if(width===1913&&await p.locator('[data-a=expand]').count()){
   await act('expand');await p.waitForFunction(()=>document.fullscreenElement!==null);
   await act('expand');await p.waitForFunction(()=>!document.fullscreenElement)
  }
  await act('scenery');assert(!await p.locator('.pin').first().isVisible());await act('scenery');
  await act('bus');await p.locator('.art0.ready').waitFor();await p.waitForTimeout(300);await snap('Bus');await act('scenery');assert(!await p.locator('.tour').isVisible());await act('scenery');
  await act('map');await act('visit0');await p.locator('.art1.ready').waitFor();await snap('Cat');
  await act('map');await act('missions');await checkArt();
  assert.deepEqual(errors,[]);console.log(width,'HD passed');await p.close()
 }
 }finally{await browser.close()}
})();
