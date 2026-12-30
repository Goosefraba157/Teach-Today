const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const [width,height,local] of [[1366,768,false],[768,1024,false],[1024,768,true],[820,1180,true],[390,844,false]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:local?'reduce':'no-preference'});
 p.setDefaultTimeout(3500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const act=async(...keys)=>{for(const k of keys)await p.locator('[data-a="'+k+'"]').first().tap()};
 const absent=async sel=>assert.equal(await p.locator(sel).count(),0,sel);
 await p.goto(local?pathToFileURL(process.argv[3]).href:process.argv[2]);
 await act('pick','user0');
 if(local)assert.equal(await p.locator('.rowan').evaluate(el=>el.getAnimations({subtree:true}).length),0);
 for(let i=0;i<3;i++){
  const overlaps=await p.locator('.rowan').evaluate(el=>{
   const a=el.getBoundingClientRect();
   return [...document.querySelectorAll('.pin')].filter(pin=>{
    const b=pin.getBoundingClientRect();
    return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
   }).map(pin=>pin.textContent)
  });
  assert.deepEqual(overlaps,[],width+' spot '+i+' overlaps '+overlaps);
  await act('track'+i);
  await p.locator('.trailHint summary').tap();
  await p.locator('.butterflyScene').evaluate(async el=>{let img=new Image();img.src=getComputedStyle(el).backgroundImage.slice(5,-2);await img.decode()});
  if(process.env.PREVIEW&&!local)await p.screenshot({path:process.env.PREVIEW+width+'track'+i+'.jpg'});
  await act('wings');
  if(i<2)await act('map');
 }
 await act('track3','map');
 assert.equal(await p.locator('.rowan[data-a=askRowan]').count(),1);
 await act('askRowan');await p.locator('.foxNote .quietClose').tap();
 assert.match(await p.locator('.bottom').innerText(),/0\/4 read.*0 points/);
 await p.reload();await act('pick','user0','journal','track3','pick','user1','options','solo','map');
 await absent('.rowan');
 await act('visit0','inside0');await absent('.caption');
 await act('options','solo','Focus','map');await absent('.rowan');
 await act('options','Explore','map','visit0','inside0');await absent('.caption[open]');
 await p.locator('.caption summary').tap();
 await act('map','visit0','start0');await absent('.rowan,.caption,.trailArt');assert.deepEqual(errors,[]);
 console.log(width,'trail passed');await p.close()
 }
 }finally{await browser.close()}
})();
