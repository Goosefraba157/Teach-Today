const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const [width,height,local] of [[1806,910,false],[1024,768,true],[768,1024,false],[820,1180,true],[390,844,false]]){
   const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
   page.setDefaultTimeout(3500);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{
    const timer=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>{
     if(ms===19000)window.idlePath=fn;
     return timer(fn,ms,...args)
    };
    window.spoken=[];
    Object.defineProperty(window,'speechSynthesis',{value:{
     getVoices:()=>[{localService:true,lang:'en-US'}],speak:u=>spoken.push(u),cancel(){}
    }});
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
   });
   const idle=()=>page.evaluate(()=>idlePath());
   const tap=s=>page.locator(s).first().tap(),act=a=>tap('[data-a="'+a+'"]');
   const note=page.locator('.foxNote');
   const snap=async n=>{if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+width+n+'.jpg'})};
   const check=async()=>assert.deepEqual(await page.evaluate(()=>{
    const obstacles=[...document.querySelectorAll('.pin,.questPin,.mini,.bus,.bar')];
    return [...document.querySelectorAll('.rowan,.foxNote')].flatMap(el=>{
     const a=el.getBoundingClientRect();
     return obstacles.filter(n=>{const b=n.getBoundingClientRect();return b.width&&b.left<a.right&&b.right>a.left&&b.bottom>a.top&&b.top<a.bottom}).map(n=>n.className)
    })
   }),[]);
   await page.goto(local?pathToFileURL(process.argv[3]).href:process.argv[2]);
   await act('pick');await act('user0');
   await page.locator('.map').evaluate(async el=>{
    const img=new Image();img.src=getComputedStyle(el).backgroundImage.slice(5,-2);await img.decode()
   });
   await idle();
   assert.equal(await note.count(),1);await check();await snap('Guide');
   assert.equal(await page.evaluate(()=>spoken.length),0);
   await page.evaluate(()=>Object.defineProperty(CSS,'highlights',{value:undefined}));
   await tap('.foxNote p');assert.equal(await page.locator('.readingTrace i').count()>0,true);
   await tap('.quietClose');assert.equal(await page.locator('.readingTrace').count(),0);await idle();assert.equal(await note.count(),0);
   await page.evaluate(()=>{p.trail=3;record(2).open=true;p.last=2;paint('map')});
   await act('askRowan');assert.match(await note.innerText(),/bookmark/);
   await tap('.goThere');assert.equal(await page.evaluate(()=>current),2);
   await act('map');await act('missions');await check();await act('askRowan');await check();await snap('Quest');
   await tap('.quietClose');await act('quest2');await tap('[data-g=accept]');await tap('[data-g=close]');
   await act('askRowan');assert.match(await note.innerText(),/Echo Cave/);
   await tap('.quietClose');
   await page.evaluate(()=>{p.assigned=1});await act('askRowan');assert.match(await note.innerText(),/teacher/);
   await tap('.goThere');assert.equal(await page.locator('.near').count(),1);
   await act('map');
   await page.evaluate(()=>{
    p.assigned=null;p.gems=quests.map((_,i)=>i);p.found=sites.map((_,i)=>i);
    for(let i=0;i<4;i++)Object.assign(record(i),{reads:1,open:false,solved:true});
    companion().mission=null;paint('map')
   });
   await act('askRowan');assert.equal(await note.count(),1);
   await tap('.quietClose');await act('scenery');await idle();assert.equal(await note.count(),0);
   assert.deepEqual(errors,[]);console.log(width,'companion passed');await page.close()
  }
 }finally{await browser.close()}
})();
