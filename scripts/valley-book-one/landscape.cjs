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
   await tap('tour');
   const stops=[3,3,7,3][i];
   for(let j=0;j<stops;j++){
    assert(await page.evaluate(([i,j])=>{
     const m=document.querySelector('.map').getBoundingClientRect();
     const b=document.querySelector('.mapWrap').getBoundingClientRect();
     const c=document.querySelector('.tour').getBoundingClientRect();
     const [x,y]=storyPlaces[i][j].slice(m.height>m.width?4:2);
     const X=m.left+m.width*x,Y=m.top+m.height*y;
     return X>b.left&&X<b.right&&Y>b.top&&Y<c.top&&document.querySelector('.near').dataset.stop===String(j)
    },[i,j]),'covered stop '+[width,i,j]);
    if(process.env.PREVIEW&&width===1366&&i===2)await page.screenshot({path:process.env.PREVIEW+'trip'+j+'.jpg'});
    await tap('nextStop')
   }
   assert(await page.locator('.peek').isVisible());
   await page.locator('.pullback').tap()
  }
  console.log(width,'all four landscape targets visible')
 }
 await tap("visit2");await tap("start2");await tap("finish");await tap("revisit2");
 await tap("nextStop");await tap("previousStop");assert.equal(await page.locator(".tour h3").innerText(),"Orchard cottage");
 await tap("nextStop");await page.setViewportSize({width:768,height:1024});
 assert.equal(await page.locator(".tour h3").innerText(),"The mill shop");
 await page.keyboard.press("Escape");assert.equal(await page.locator(".tour").count(),0);
 assert.equal(await page.evaluate(()=>count()),1);
 }finally{await browser.close()}
})()
