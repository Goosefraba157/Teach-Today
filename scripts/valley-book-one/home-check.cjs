const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const [width,height] of [[1366,768],[768,1024]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true});
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,100))});
  p.setDefaultTimeout(13000);
  const tap=s=>p.locator(s).first().tap(),act=a=>tap('[data-a="'+a+'"]'),go=a=>tap('[data-g="'+a+'"]');
  const snap=async label=>{if(process.env.PREVIEW){await p.waitForTimeout(650);await p.screenshot({path:process.env.PREVIEW+width+label+'.jpg'})}};
  await p.goto('http://127.0.0.1:8805');await act('pick');await act('user0');
  assert.equal(await p.locator('.cabinPin').count(),0);
  const state=()=>p.evaluate(()=>JSON.stringify(localStorage));
  await act('pick');const before=await state();
  await act('walkthrough');await snap('Home');
  await act('den');await snap('Den');
  for(let i=0;i<7;i++){
   if(i)await tap('.den article [data-a=spot'+i+']');else await act('spot0');await tap('.den article [data-a=unfold'+i+']');
   if(i===3){await p.waitForTimeout(800);await snap('Boat')}
   if(i===6)await act('den')
  }
  assert.equal(await p.evaluate(()=>p.keepsakes.length),7);
  await act('map');await snap('Map');await act('cabin');
  for(let i=0;i<4;i++){
   await act('start'+i);
   const f=p.frameLocator('iframe');
   await f.locator('#skipWarm').click();
   await f.locator('#rowanRead').waitFor();
   assert.equal(await f.locator('#bookChoice').evaluate(el=>el.selectedIndex),i);
   if(!i)await snap('Read');
   await f.locator('#rowanRead').click();
   assert.equal(await f.locator('#readMode button[value=all]').getAttribute('aria-pressed'),'true');
   await tap('#skin');await f.locator('#rowanRead').waitFor({state:'hidden'});
   await tap('#skin');await act('map');await act('cabin')
  }
  await act('pick');assert.equal(await state(),before);
  await act('user0');
  await p.evaluate(()=>{
   book.forEach((_,i)=>Object.assign(record(i),{lab:true,reads:1,side:true}));
   p.gems=quests.map((_,i)=>i);p.gemWins=relics.map(r=>r[0]);p.calm=true;paint('map')
  });
  assert.equal(await p.locator('.cabinPin').count(),0);
  await act('collection');await go('beginBook');
  for(let i=0;i<8;i++)await go('nextLeaf');
  await go('lift');await go('buildHome');await act('den');await act('spot1');await tap('.den article [data-a=unfold1]');
  await p.reload();await act('pick');await act('user0');await act('cabin');await act('den');
  assert.deepEqual(await p.evaluate(()=>p.keepsakes),[1]);
  assert.deepEqual(errors,[]);await p.close();console.log('Passed',width)
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
