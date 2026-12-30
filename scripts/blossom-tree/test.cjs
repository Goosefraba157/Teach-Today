const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const [width,height] of [[375,667],[768,1024],[1366,768],[320,568]]){
      const p=await browser.newPage({viewport:{width,height},reducedMotion:width===320?'reduce':'no-preference'});
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
      p.setDefaultTimeout(3000);
      await p.goto(pathToFileURL(process.argv[2]).href);
      const click=async name=>{
        await p.locator('[data-do="'+name+'"]').first().click();
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
      };
      const seal=await p.locator('#seal').boundingBox();
      assert(seal.width>=44 && seal.y+seal.height<(await p.locator('.plaque button').boundingBox()).y);
      if(process.env.PREVIEW)await p.screenshot({path:process.env.PREVIEW+width+'.png',fullPage:true});
      if(width===320)assert(await p.locator('#motion').isDisabled());
      else await click('motion');
      for(const a of ['seal','read','larger','next','home','read'])await click(a);
      assert.match(await p.locator('small').innerText(),/2 OF 2/i);
      for(const a of ['finish','home','journal','quiz','pick0'])await click(a);
      assert((await p.locator('#hint').textContent()).length>0);
      for(const a of ['pick1','read','next','finish','pick0','read','next','finish'])await click(a);
      assert.match(await p.locator('#progress').textContent(),/3 readings · 2\/2 story clues · 20 points/);
      await p.reload();
      assert.match(await p.locator('#progress').textContent(),/^0 readings/);
      assert.deepEqual(errors,[]);
      console.log(width,'passed');
      await p.close();
    }
  }finally{await browser.close()}
})();
