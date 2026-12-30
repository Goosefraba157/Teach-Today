const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 const page=await browser.newPage({hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(2000);
 await page.goto(process.argv[2]);
 const tap=a=>page.locator('[data-a="'+a+'"]').first().tap();
 await tap('pick');await tap('user0');
 for(const [width,height] of [[1366,768],[768,1024],[1024,768],[820,1180],[1180,820]]){
  await page.setViewportSize({width,height});
  for(let i=0;i<4;i++){
   const target=page.locator('.mini').nth(i);
   assert.equal(await target.locator('img,span,svg').count(),0);
   await target.tap();
   const visible=await target.evaluate(el=>{
    const a=el.getBoundingClientRect(),card=document.querySelector('.peek').getBoundingClientRect(),box=document.querySelector('.mapWrap').getBoundingClientRect();
    return a.left>=box.left&&a.right<=box.right&&a.top>=box.top&&a.bottom<=box.bottom&&
      (a.right<card.left||a.left>card.right||a.bottom<card.top)
   });
   if(process.env.PREVIEW&&width!==820)await page.screenshot({path:process.env.PREVIEW+width+'stop'+i+'.jpg'});
   assert(visible,width+' landmark covered '+i);
   await page.locator('.pullback').tap()
  }
  console.log(width,'all four landscape targets visible')
 }
 }finally{await browser.close()}
})()
