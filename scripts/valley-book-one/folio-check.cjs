const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const [width,height] of [[1812,987],[768,1024]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true});
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,100))});
  p.setDefaultTimeout(13000);
  const tap=s=>p.locator(s).first().tap(),act=a=>tap('[data-a="'+a+'"]'),go=a=>tap('[data-g="'+a+'"]');
  const snap=async label=>{if(process.env.PREVIEW){await p.waitForTimeout(650);await p.screenshot({path:process.env.PREVIEW+width+label+'.jpg'})}};
  await p.goto(process.argv[2]||'http://127.0.0.1:8805');
  await act('pick');await act('walkthrough');
  if(width===1812&&!process.argv[2]){
   const art=/\/(folio|foxwalk|buddy)\.png|\/hd1\.jpg/;
   await p.route(art,r=>r.abort());
   await act('start0');
   const f=p.frameLocator('iframe');
   await f.locator('#warm .rowanPaw').waitFor();
   for(const id of ['warm','reader']){
    if(id==='reader')await f.locator('#skipWarm').tap();
    assert.equal(await f.locator('#'+id).evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 241, 207)');
    await snap('Blocked'+id)
   }
   await p.unroute(art);await act('map');await act('cabin')
  }
  for(const i of [1,0,2,3]){
   await act('start'+i);
   const f=p.frameLocator('iframe'),item=s=>f.locator(s);
   await item('#warm .rowanPaw').waitFor();
   await item('html[data-folio][data-picture][data-foxwalk][data-buddy]').waitFor({state:'attached'});
   for(const [selector,pseudo,prop] of [['#warm','::before','borderImageSource'],['#warm .vignette',null,'backgroundImage'],['#warm .rowanPaw','::before','backgroundImage']]){
    assert(await item(selector).evaluate((el,[pseudo,prop])=>getComputedStyle(el,pseudo)[prop].includes('data:image/'),[pseudo,prop]))
   }
   if(!i)await snap('Cat');
   if(i===1)await snap('Warm');
   await item('#warm .rowanPaw').tap();
   await item('#warm .wave').waitFor();
   await item('#skipWarm').tap();
   await item('#reader .rowanPaw').waitFor();
   if(i<2)await snap('Read'+i);
   await item('#reader .rowanPaw').tap();
   assert.equal(await item('#bookChoice').evaluate(el=>el.selectedIndex),i);
   console.log(width,i,await item('body').evaluate(el=>[el.scrollWidth,el.clientWidth]));
   await tap('#skin');await item('#layout #panel').waitFor({state:'attached'});
   await tap('#skin');await item('.folioScene #panel').waitFor({state:'attached'});
   await act('map');await act('cabin')
  }
  assert.deepEqual(errors,[]);await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
