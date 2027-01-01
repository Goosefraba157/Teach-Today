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
  await p.goto('http://127.0.0.1:8805');await act('pick');await act('teacher');await act('assign00');await snap('Assign');
  await act('studio');await snap('Practice');
  for(let i=0;i<4;i++){
   if(i){await tap('.dayCard summary')}
   await act('coach'+i);
   await p.locator('#coachPrompt').waitFor();
   if(i===1)await snap('Teach');
   while(await p.locator('#coachPrompt').count()){
    const n=await p.evaluate(()=>coaching.cards[coaching.turn].target);
    await act('tile'+n);await act('coachNext')
   }
   await act('studio')
  }
  assert.equal(await p.evaluate(()=>points()),20);
  await act('map');await act('pick');await act('walkthrough');await act('den');await act('shellPrize');await snap('Prize');
  assert.deepEqual(errors,[]);await p.close();console.log(width,'passed')
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
