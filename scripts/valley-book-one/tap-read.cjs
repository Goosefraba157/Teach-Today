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
   const timer=window.setTimeout;
   window.setTimeout=(fn,ms,...args)=>{
    if(ms===28000)window.idleTip=fn;
    return timer(fn,ms,...args)
   };
   Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{lang:'en-US',localService:false},{lang:'en-US',localService:true}],
    speak:u=>{heard.push(u);u.onstart?.();if(!window.manual)u.onend?.()},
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
  await page.touchscreen.tap(...pos);assert.equal(await say(),await page.locator('.intro p').textContent());
  await page.touchscreen.tap(...pos);assert.equal(await say(),'map');
  await hold(await point('.intro p','door'));assert.equal(await say(),'door');
  await hold(await point('[data-a=pick]','Skip'));assert.equal(await say(),'Skip intro');
  assert.equal(await page.locator('.intro').count(),1);
  await act('pick');await act('user0');
  const idle=()=>page.evaluate(()=>window.idleTip());
  const tips=page.locator('.readingTip');
  const prior=await page.evaluate(()=>heard.length);
  await idle();assert.equal(await tips.count(),1);
  assert.equal(await page.evaluate(()=>heard.length),prior);
  if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+(local?'pad':'lap')+'tip.jpg'});
  await tips.tap();assert.match(await say(),/Tap a sentence/);
  await hold(await point('.readingTip','listen'));assert.equal(await say(),'listen');
  await act('missions');assert.equal(await tips.count(),0);
  await idle();assert.equal(await tips.count(),0);
  await act('map');
  await act('missions');await act('quest0');await tap('[data-g=accept]');
  await idle();assert.equal(await tips.count(),0);
  const prompt=await page.locator('.cue').textContent();
  assert.match(prompt,/Change the glowing sound\. Which letter/);
  await page.evaluate(()=>window.manual=true);
  const size=()=>page.locator('.cue').evaluate(el=>[el.innerHTML,el.offsetWidth,el.offsetHeight]);
  const original=await size();
  await page.touchscreen.tap(...await point('.cue','letter'));
  assert.equal(await say(),prompt);
  assert.equal(await page.evaluate(()=>heard.at(-1).rate),.5);
  const highlighted=()=>page.evaluate(()=>[...CSS.highlights.values()].flatMap(h=>[...h].map(r=>r.toString())).join('').trim());
  await page.evaluate(()=>heard.at(-1).onboundary({charIndex:0,name:'word'}));
  assert.equal(await highlighted(),'Change the glowing sound.');
  await page.evaluate(()=>{const u=heard.at(-1);u.onboundary({charIndex:u.text.indexOf('Which'),name:'word'})});
  assert.equal(await highlighted(),prompt.slice(prompt.indexOf('Which')));
  assert.deepEqual(await size(),original);assert(await page.locator('dialog .readingTrace i').count());
  if(process.env.PREVIEW&&!local)await page.screenshot({path:process.env.PREVIEW+'cue.jpg'});
  await tap('[data-g=close]');assert.equal(await highlighted(),'');
  await page.evaluate(()=>window.manual=false);
  await act('map');await act('options');
  for(const [label,rate] of [['Steady',.78],['Brisk',1.15],['Slow',.5]]){
   await page.locator('#pace button').getByText(label).tap();
   await tap('h1');
   assert.equal(await page.evaluate(()=>heard.at(-1).rate),rate);
   assert.equal(await page.locator('#pace [aria-pressed=true]').innerText(),label);
  }
  await act('map');
  await hold(await point('[data-a=journal]','Journal'));assert.equal(await say(),'Journal');
  await act('visit0');await page.waitForTimeout(180);
  await tap('.peek h2');assert.equal(await say(),'The Cat Got the Hat');
  await page.evaluate(()=>window.manual=true);
  await hold(await point('.peek h2','Cat'));
  assert.equal(await say(),'Cat');
  assert.equal(await page.evaluate(()=>[...CSS.highlights.get('labpink')].map(r=>r.toString()).join('')),'a');
  await page.evaluate(()=>{heard.at(-1).onend();window.manual=false});
  assert.equal(await highlighted(),'');
  await act('tour');await tap('.tour p');assert.equal(await say(),'Who is on the porch?');
  await act('previousStop');await act('games0');await tap('dialog h2');assert.equal(await say(),'Story games');
  await tap('[data-g=close]');await act('start0');if(local)await act('quick0');
  await idle();assert.equal(await tips.count(),0);
  const snapshot=()=>page.evaluate(()=>JSON.stringify([p,document.querySelector('.story').innerHTML,...Array.from(document.querySelectorAll('.story p'),el=>[el.offsetWidth,el.offsetHeight,getComputedStyle(el).fontSize])]));
  const before=await snapshot();
  const word=local?'red':'fell';
  await page.touchscreen.tap(...await point('.story p',word));
  assert.equal(await say(),await page.evaluate(()=>deckFor(0)[3][0][0].trim()));
  assert.equal(await page.evaluate(()=>heard.at(-1).pitch),1.035);
  await page.waitForFunction(()=>heard.at(-1).text===deckFor(0)[3][0][1].trim());
  await hold(await point('.story p',word));assert.equal(await say(),word);
  await hold(await point('[data-a=finish]','finished'));assert.equal(await say(),'I finished reading');
  assert.equal(await snapshot(),before);
  await tap('.line');assert(await page.locator('#wordhint').isVisible());
  await act('finish');await act('practice0');
  await hold(await point('[data-a=pick0]',(await page.locator('[data-a=pick0]').innerText()).split(' ')[0]));
  assert.equal(await say(),await page.locator('[data-a=pick0]').innerText());
  assert.equal(await page.evaluate(()=>record().attempts),0);
  assert(await page.evaluate(()=>heard.every(u=>u.voice.localService&&[.50,.78,.85,1.15].includes(u.rate))));
  await act('map');
  await page.evaluate(()=>{const now=Date.now();Date.now=()=>now+600000});
  await idle();assert.equal(await tips.count(),0);
  assert.deepEqual(errors,[]);console.log(local?'offline':'sample','speech routing, unchanged text sizes, state and controls passed');
  await page.close()
 }
 }finally{await browser.close()}
})()
