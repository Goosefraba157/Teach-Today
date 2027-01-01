// Use a standalone HTML path or a loopback copy of the owner build.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const p=await browser.newPage({viewport:{width:1280,height:900},hasTouch:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(7000);
  const errors=[];
  p.on('pageerror',e=>{console.log(e.message.slice(0,105));errors.push(e.name)});
  const url=process.argv[2].startsWith('http://127.0.0.1:')?new URL(process.argv[2]):pathToFileURL(process.argv[2]);
  await p.route(/^https?:/,r=>{
   if(new URL(r.request().url()).origin===url.origin)return r.continue();
   errors.push('network');return r.abort()
  });
  const f=p.frameLocator('iframe'),act=a=>p.locator('[data-a="'+a+'"]').first().tap();
  const tap=s=>f.locator(s).first().tap();
  const state=()=>p.evaluate(()=>[count(),record(0).reads,!!record(0).lab,Object.keys(p.words||{}).length,points()]);
  async function check(label,expected){
   const actual=await state();console.log(label,actual);assert.deepEqual(actual,expected)
  }
  async function open(){
   await act('visit0');await act('inside0');await act('start0');
   await f.locator('html[data-resumed]').waitFor({state:'attached'});
   assert.equal(await f.locator('#bookChoice').evaluate(el=>el.selectedIndex),0)
  }
  async function resume(selector){
   await act('map');await open();await f.locator(selector).first().waitFor()
  }
  await p.goto(url.href);
  await act('pick');await act('user0');await open();
  await act('map');await check('left before starting',[0,0,false,0,0]);
  await open();await tap('#forward');await f.locator('#practiceWord').waitFor();
  await p.waitForFunction(()=>record(0).steps?.includes('warm'));
  await resume('#practiceWord');await tap('#demo');await tap('#skipWarm');await check('modeled',[0,0,false,0,5]);
  const help=f.locator('#story .sentence .tap').first();
  const word=(await help.getAttribute('data-word')).toLowerCase();
  await help.tap();await p.waitForFunction(w=>Object.hasOwn(p.words||{},w),word);
  await help.tap();await act('map');await check('help twice then exit',[0,0,false,1,5]);
  await act('journal');await act('pocket');
  assert((await p.locator('.wordShelf').innerText()).toLowerCase().includes(word));
  await act('map');await open();
  await f.locator('#nextLine').waitFor();
  assert.equal(await p.evaluate(()=>record(0).metrics.help),2);
  for(let n=0;await f.locator('#forward').isVisible();n++){assert(n<25);await tap('#forward')}
  await check('retry after warmup',[0,0,false,1,5]);
  for(let n=0;await f.locator('#nextLine').isVisible();n++){assert(n<12);await tap('#nextLine')}
  const next=f.locator('#continue46');
  for(let n=0;n<6;n++){
   const cards=f.locator('#practice .piece');
   await cards.first().waitFor();
   if(!n){await cards.nth(1).tap();assert(await next.isDisabled())}
   for(const el of await cards.all())await el.tap();
   if(n===1){await resume('#activity .used');assert(await next.isEnabled())}
   await next.tap()
  }
  console.log('six blends passed');
  const targets=await f.locator('#targets button').evaluateAll(els=>els.map(el=>el.firstChild.textContent.toLowerCase()));
  assert.equal(targets.length,5);
  const items=f.locator('#practice p button[aria-pressed=false]');
  const matches=await items.evaluateAll((els,words)=>els.map((el,i)=>words.includes(el.textContent.toLowerCase())?i:-1).filter(i=>i>=0),targets);
  for(const i of matches.reverse())await items.nth(i).tap();
  await resume('#huntCount');assert(await next.isEnabled());await next.tap();console.log('hunt passed');
  for(let n=0;n<4;n++){
   const pieces=f.locator('.scoop46');await pieces.first().waitFor();
   for(const el of await pieces.all())await el.tap();
   await next.tap()
  }
  await tap('.answer');assert(await next.isDisabled());
  await resume('.answer');await f.locator('.answer').nth(1).tap();await next.tap();await tap('.answer');await next.tap();
  await check('questions with retry',[0,0,false,1,15]);
  assert.deepEqual(await p.evaluate(()=>{const m=record(0).metrics;return [m.responses,m.firstCorrect,m.eventualCorrect]}),[3,1,2]);
  for(let i=0;i<8;i++){if(i===3)await resume('#pictureGrid');await next.tap()}
  await f.locator('#pictureGrid').waitFor();assert(await next.isHidden());
  await next.waitFor({timeout:15000});await check('final retell awaiting confirmation',[0,0,false,1,15]);
  await resume('#pictureGrid');await next.tap();await f.locator('#prize').waitFor();await p.locator('[data-a=collect]').waitFor();
  await check('sticker before collect',[1,1,true,1,35]);
  await act('collect');await act('map');await check('back on map',[1,1,true,1,35]);
  assert(await p.locator('[data-a=visit0].done').count());
  await p.reload();await act('pick');await act('user0');await check('reloaded',[1,1,true,1,35]);
  await act('pick');await act('teacher');const report=await p.locator('.readbar').first().innerText();console.log(report);assert.match(report,/First try 1.2/);
  await act('pick');await act('user1');await check('other profile',[0,0,false,0,0]);
  assert.deepEqual(errors,[]);console.log('offline UI handoff passed')
 }finally{await browser.close()}
})()
