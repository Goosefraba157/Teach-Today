const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const reduce of [false,true]){
   const p=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:reduce?'reduce':'no-preference'});
   const act=id=>p.locator('[data-a="'+id+'"]').first().click();
   const scale=()=>p.locator('.map').evaluate(el=>el.getBoundingClientRect().width/el.offsetWidth);
   await p.goto(process.argv[2]);await act('pick');await act('user0');
   const map=p.locator('.map');
   const b=await map.boundingBox();
   await p.mouse.click(b.x+b.width*.216,b.y+b.height*.342);
   await p.waitForTimeout(320);
   const mid=await scale();
   assert(reduce?mid>1.92:mid>1&&mid<1.93);
   await p.waitForTimeout(940);assert(await scale()>1.92);
   await p.setViewportSize({width:768,height:1024});
   await p.waitForTimeout(1300);assert(Math.abs(await scale()-1.83)<.01);
   await act('map');await p.waitForTimeout(1300);
   assert(Math.abs(await scale()-1)<.01);
   assert.equal(await p.evaluate(()=>document.activeElement.dataset.a),'visit0');
   assert.equal(await p.locator('.bottom b').textContent().then(t=>t.startsWith('0/4')),true);
   console.log('reduced motion',reduce,'midpoint',mid,'rotation and return passed');
   await p.close()
  }
 }finally{await browser.close()}
})();
