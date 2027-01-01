const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const [width,height] of [[1366,768]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:"reduce"});
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,100))});
  p.setDefaultTimeout(13000);
  const tap=s=>p.locator(s).first().tap(),act=a=>tap('[data-a="'+a+'"]'),go=a=>tap('[data-g="'+a+'"]');
  const snap=async label=>{if(process.env.PREVIEW){await p.waitForTimeout(650);await p.screenshot({path:process.env.PREVIEW+width+label+'.jpg'})}};
  await p.goto(process.argv[2]||'http://127.0.0.1:8805');
  await act('pick');await act('teacher');await act('assign00');await snap('Today');await act('start0');
  const f=p.frameLocator('iframe'),item=s=>f.locator(s);
  const ready=()=>item('html[data-resumed]').waitFor({state:'attached'});
  await ready();await act('quick0');await act('finish');
  assert.deepEqual(await p.evaluate(()=>[p.assigned,count(),points(),record(0).selfReads]),[0,0,0,1]);
  await act('map');
  for(const i of (process.env.LAST?[3]:[1,2,3])){
   const open=async()=>{await p.evaluate(i=>start(i),i);await ready()};
   const exit=async()=>{await act('map');await open()};
   await open();
   await item('#forward').tap();await exit();await item('#practiceWord').waitFor();
   await item('#skipWarm').tap();await item('#nextLine').tap();
   const current=()=>item('#lineCount').textContent();
   const line=await current();await exit();assert.equal(await current(),line);
   await item('#next').tap();
   const step=item('#continue46');
   const hit=async loc=>loc.evaluate(el=>el.click());
   for(let t=0;t<40;t++){
    const cards=item('#activity .piece,#activity .scoop46');
    if(await cards.count()){
     if(await item('.suffixTap').count())await hit(item('.suffixTap'));
     if(t===0){await hit(cards.first());await exit();assert.equal(await item('#activity .used').count(),1)}
     for(const el of await cards.all())await hit(el)
    }else if(await item('#huntCount').count()){
     await item('#activity').evaluate(el=>{
      const words=[...el.querySelectorAll('#targets button')].map(b=>b.firstChild.textContent.toLowerCase());
      for(const b of el.querySelectorAll('p button[aria-pressed=false]'))if(words.includes(b.textContent.toLowerCase()))b.click()
     })
    }else if(await item('#activity .answer').count()){
     for(const option of await item('#activity .answer').all())if(await step.isDisabled())await hit(option)
    }else if(await item('#practice.finalOnly').count()){
     await exit();await step.waitFor({timeout:18000});await step.tap();break
    }
    assert(await step.isEnabled(),'Blocked '+i+' step '+t);await hit(step)
   }
   await p.locator('[data-a=collect]').waitFor();await act('collect');await act('map');
   assert.equal(await p.evaluate(()=>count()),process.env.LAST?1:i);console.log(width,'Lesson passed',i)
  }
  await p.evaluate(()=>{
   book.forEach((b,i)=>Object.assign(record(i),{reads:1,lab:true}));p.assigned=null;paint('map')
  });
  await act('cabin');await act('den');await snap('FirstHome');
  assert(await p.locator('.sealed').count()>0);await act('spot0');await tap('.den article [data-a=unfold0]');
  await act('map');await act('journal');await act('studio');await snap('Studio');
  assert.deepEqual(errors,[]);await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
