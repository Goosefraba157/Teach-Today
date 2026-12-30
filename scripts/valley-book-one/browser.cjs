const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
const browser=await chromium.launch({channel:'chrome'});
try{
for(const [width,height,local] of [[1366,768,false],[1024,768,false],[768,1024,false],[1180,820,true],[820,1180,true],[390,844,false]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:width!==1366,reducedMotion:local?'reduce':'no-preference'});
 p.setDefaultTimeout(2400);
 const errors=[];p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
 p.on('request',r=>{if(local&&r.url().startsWith('http'))errors.push('network')});
 const snap=async label=>{if(process.env.PREVIEW&&!local)await p.screenshot({path:process.env.PREVIEW+width+label+'.jpg',animations:'disabled'})};
 const act=async a=>{await p.locator('[data-a="'+a+'"]').first().click();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow at '+a)};
 const go=async(...actions)=>{for(const a of actions){await act(a);if(local&&/^(start|assign)/.test(a))await act("quick"+a.at(-1))}};
 await p.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{const css=document.createElement('style');css.textContent='*{transition:none!important;animation:none!important}';document.head.append(css)}));
 await p.goto(local?pathToFileURL(process.argv[3]).href:process.argv[2]);await snap('intro');
 await go('continue','continue','pick','user0');await snap('map');
 const pins=await p.locator('.pin').evaluateAll(ns=>ns.map(n=>{const {x,y,right,bottom}=n.getBoundingClientRect();return {x,y,right,bottom}}));
 assert.equal(pins.length,8);
 for(const [i,a] of pins.entries()){
  assert(a.x>=0&&a.right<=width,JSON.stringify([width,i,a]));
  for(const b of pins.slice(i+1))assert(a.right<=b.x||b.right<=a.x||a.bottom<=b.y||b.bottom<=a.y,'overlap '+width+' '+i)
 }
 const surface=await p.locator('.map').elementHandle();
 await act('visit0');
 await p.locator('.painting').evaluate(async el=>{
  const img=new Image();img.src=getComputedStyle(el,'::before').backgroundImage.slice(5,-2);await img.decode();
 });
 await snap('peek');
 assert(await surface.evaluate(node=>node===document.querySelector('.map')&&node.inert&&node.getBoundingClientRect().width>1.7*node.offsetWidth));
 assert.equal(await p.locator('.peek h2').textContent(),'The Cat Got the Hat');
 await p.keyboard.press('Escape');
 assert.equal(await p.locator('.near').count(),0);
 await go('visit0','inside0');await snap('tree');
 await go('find','visit4','bell1','bell1','bell0','bell2','bell0','bell1','visit7','find','visit6','find','map');
 for(let i=0;i<4;i++){
  await go('visit'+i,'start'+i,'help','larger');
  assert.equal(await p.locator('.story').count(),1);
  await go('map','visit'+i,'start'+i,'finish','practice'+i,'pick'+[1,0,0,0][i],'pick'+[0,1,1,2][i],'retell','told','home','plant'+i,'map');
 }
 assert.match(await p.locator('.bottom').innerText(),/4\/4 read/);
 await go('visit6','ending','journal','options','sound','plain','calm','map','night','pick','user1');
 assert.match(await p.locator('.bottom').innerText(),/0\/4 read/);
 await p.reload();await go('pick','user0');
 assert.match(await p.locator('.bottom').innerText(),/4\/4 read/);
 await go('pick','teacher','assign23','finish','map');
 assert.match(await p.locator('.bottom').innerText(),/1\/4 read/);
 assert.deepEqual(errors,[]);console.log(width,'passed');await p.close()
}
}finally{await browser.close()}
})()
