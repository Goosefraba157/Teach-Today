const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const local of [false,true]){
  const page=await browser.newPage({viewport:local?{width:768,height:1024}:{width:1366,height:768},hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(3500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  if(local)page.on('request',r=>{if(r.url().startsWith('http'))errors.push('network')});
  await page.addInitScript(()=>{
   window.heard=[];
   Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{lang:'en-US',localService:false},{lang:'en-US',localService:true}],
    speak:u=>{heard.push(u);u.onstart?.();u.onend?.()},
    cancel:()=>{}
   }});
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  });
  await page.goto(local?pathToFileURL(process.argv[3]).href:process.argv[2]);
  const say=()=>page.evaluate(()=>heard.at(-1)?.text);
  const tap=s=>page.locator(s).first().tap();
  const act=a=>tap('[data-a="'+a+'"]');
  const point=async(s,word)=>page.locator(s).first().evaluate((el,w)=>{
   const tree=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
   while(tree.nextNode()){
    const n=tree.currentNode,i=n.data.indexOf(w);if(i<0)continue;
    const r=new Range();r.setStart(n,i);r.setEnd(n,i+w.length);
    const b=r.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]
   }
   throw Error('Missing word')
  },word);
  const device=await page.context().newCDPSession(page);
  const hold=async pos=>{
   if(local){
    await device.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pos[0],y:pos[1]}]});
    await page.waitForTimeout(620);
    await device.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForTimeout(120);return
   }
   await page.mouse.move(...pos);await page.mouse.down();await page.waitForTimeout(530);await page.mouse.up()
  };
  await tap('h1');assert.equal(await say(),'Blossom Valley');
  const pos=await point('.intro p','map');
  await page.touchscreen.tap(...pos);assert.equal(await say(),'One map.');
  await page.touchscreen.tap(...pos);assert.equal(await say(),'map');
  await hold(await point('.intro p','door'));assert.equal(await say(),'door');
  await hold(await point('[data-a=pick]','Skip'));assert.equal(await say(),'Skip intro');
  assert.equal(await page.locator('.intro').count(),1);
  await act('pick');await act('user0');
  await hold(await point('[data-a=journal]','Journal'));assert.equal(await say(),'Journal');
  await act('visit0');await page.waitForTimeout(180);
  await tap('.peek h2');assert.equal(await say(),'The Cat Got the Hat');
  await act('tour');await tap('.tour p');assert.equal(await say(),'Who is on the porch?');
  await act('previousStop');await act('games0');await tap('dialog h2');assert.equal(await say(),'Story games');
  await tap('[data-g=close]');await act('start0');
  const snapshot=()=>page.evaluate(()=>JSON.stringify([p,document.querySelector('.story').innerHTML,...Array.from(document.querySelectorAll('.story p'),el=>[el.offsetWidth,el.offsetHeight,getComputedStyle(el).fontSize])]));
  const before=await snapshot();
  const word=local?'red':'fell';
  await page.touchscreen.tap(...await point('.story p',word));
  assert.equal(await say(),await page.locator('.story p').first().evaluate(el=>el.textContent.split('.')[0]+'.'));
  await hold(await point('.story p',word));assert.equal(await say(),word);
  await hold(await point('[data-a=finish]','finished'));assert.equal(await say(),'I finished reading');
  assert.equal(await snapshot(),before);
  await tap('.line');assert(await page.locator('#wordhint').isVisible());
  await act('finish');await act('practice0');
  await hold(await point('[data-a=pick0]',(await page.locator('[data-a=pick0]').innerText()).split(' ')[0]));
  assert.equal(await say(),await page.locator('[data-a=pick0]').innerText());
  assert.equal(await page.evaluate(()=>record().attempts),0);
  assert(await page.evaluate(()=>heard.every(u=>u.voice.localService&&u.rate===.85)));
  assert.deepEqual(errors,[]);console.log(local?'offline':'sample','speech routing, unchanged text sizes, state and controls passed');
  await page.close()
 }
 }finally{await browser.close()}
})()
