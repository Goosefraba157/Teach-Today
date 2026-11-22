/* Fresh synthetic contexts only. Never reads a teacher's browser profile. */
const assert=require('node:assert/strict');
const {chromium}=require(process.env.TT_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TT_TEST_BASE_URL||'http://127.0.0.1:8765';
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1024,height:768},hasTouch:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/TeachToday.html?stage=1&native=ipad',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>typeof ttHfwPractice!=='undefined'&&ttHfwPractice);
  await page.evaluate(()=>{document.querySelector('.teach-flow').hidden=false;document.body.classList.remove('home-mode');ttLesson={...ttLesson,substep:'4.2',highFrequencyWords:['WRS','STUDENT','FOURSUBSTEP'],sectionSevenHighFrequencyWords:['WRS','because']};window.beforeHfw=JSON.stringify(appState);window.beforeLesson=JSON.stringify(ttLesson);document.querySelector('[data-hfw-practice]').click();});
  assert.equal(await page.locator('.hfw-practice-dialog').evaluate(el=>el.open),true);
  assert.equal(await page.locator('.hfw-intro-cards .hfw-practice-card').count(),3);
  await page.locator('[data-view="wall"]').click();
  assert.equal(await page.locator('.hfw-practice-preview .hfw-practice-card').count(),14);
  const popup=page.waitForEvent('popup');await page.locator('[data-action="project"]').click();const student=await popup;student.on('pageerror',e=>errors.push(e.message));
  await student.waitForFunction(()=>document.querySelectorAll('.hfw-practice-card').length===14);
  await page.locator('[data-action="book"]').click();
  const count=await page.evaluate(()=>TeachTodayHfwPractice.words('1.3','6.4').length);
  await student.waitForFunction(count=>document.querySelectorAll('.hfw-practice-card').length===count,count);
  await page.locator('[data-field="order"]').selectOption('a');
  await student.waitForFunction(()=>document.querySelector('.hfw-practice-heading p').textContent.includes('Alphabetical'));
  for(const size of [{width:1920,height:1080},{width:1280,height:720},{width:834,height:1194},{width:390,height:844}]){
   await student.setViewportSize(size);await student.bringToFront();await student.waitForTimeout(200);
   const fit=await student.evaluate(()=>[...document.querySelectorAll('.hfw-practice-card')].every(el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1;}));
   if(!fit) console.log(await student.evaluate(()=>[...document.querySelectorAll('.hfw-practice-card')].filter(el=>{const r=el.getBoundingClientRect();return r.bottom>innerHeight+1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1;}).slice(0,3).map(el=>({word:el.textContent,rect:el.getBoundingClientRect().toJSON(),scroll:[el.scrollWidth,el.scrollHeight],client:[el.clientWidth,el.clientHeight],font:getComputedStyle(el).fontSize}))));
   assert(fit,'all book-one cards fit '+JSON.stringify(size));
  }
  await student.setViewportSize({width:1280,height:720});await student.waitForTimeout(200);await student.screenshot({path:'/tmp/hfw-book-wall.png'});
  await page.setViewportSize({width:1280,height:720});
  const projectedBefore=await page.evaluate(()=>JSON.stringify(ttHfwPractice.stagePayload()));
  await page.locator('[data-action="stage-view"]').click();
  assert.equal(await page.locator('.hfw-local-stage .hfw-practice-card').count(),count);
  assert.equal(await page.locator('.hfw-practice-controls').first().isVisible(),false);
  assert.equal(await page.locator('[data-action="exit-stage-view"]').isVisible(),true);
  assert.equal(await page.evaluate(()=>JSON.stringify(ttHfwPractice.stagePayload())),projectedBefore,'local Stage view leaves external projection selection unchanged');
  for(const size of [{width:1280,height:720},{width:834,height:1194},{width:390,height:844}]){
   await page.setViewportSize(size);await page.waitForTimeout(150);
   assert(await page.locator('.hfw-local-stage').evaluate(el=>el.clientWidth===innerWidth&&el.clientHeight===innerHeight),'local Stage fills viewport');
   assert(await page.locator('.hfw-local-stage').evaluate(el=>[...el.querySelectorAll('.hfw-practice-card')].every(card=>{const r=card.getBoundingClientRect();return r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&card.scrollWidth<=card.clientWidth+1;})),'local Stage fits complete card wall');
  }
  await page.setViewportSize({width:1280,height:720});await page.waitForTimeout(150);
  await page.screenshot({path:'/tmp/hfw-local-stage.png'});
  const touch=await context.newCDPSession(page);
  async function slide(dx,dy=0,cancel=false){
   const start={x:640-dx/2,y:340-dy/2};
   await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
   for(let i=1;i<=5;i++)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+dx*i/5,y:start.y+dy*i/5}]});
   await touch.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
  }
  const canonical=await page.evaluate(()=>TeachTodayHfwPractice.words('1.3','6.4','a').map(item=>item.word));
  const shown=()=>page.locator('.hfw-practice-preview .hfw-practice-card strong').textContent();
  await slide(-220);assert.equal(await shown(),canonical[0],'swiping from overview begins with first card');
  await slide(-220);assert.equal(await shown(),canonical[1],'left swipe advances exactly once');
  await student.waitForFunction(word=>document.querySelector('.hfw-practice-card strong')?.textContent===word,canonical[1]);
  await slide(220);assert.equal(await shown(),canonical[0],'right swipe returns to previous');
  await slide(10);assert.equal(await shown(),canonical[0],'small drag does not advance');
  await slide(10,180);assert.equal(await shown(),canonical[0],'vertical gesture does not advance');
  await slide(-220,0,true);assert.equal(await shown(),canonical[0],'cancelled touch does not advance');
  await page.keyboard.press('ArrowRight');assert.equal(await shown(),canonical[1]);
  await page.keyboard.press('ArrowLeft');assert.equal(await shown(),canonical[0]);
  await page.keyboard.press('ArrowLeft');assert.equal(await shown(),canonical.at(-1),'deck wraps backward');
  await slide(-220);assert.equal(await shown(),canonical[0],'deck wraps forward');
  await page.mouse.move(800,340);await page.mouse.down();await page.mouse.move(500,340,{steps:6});await page.mouse.up();
  assert.equal(await shown(),canonical[1],'mouse drag uses same navigation');

  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.hfw-practice-dialog').evaluate(el=>el.open),true,'Escape returns to practice controls first');
  assert.equal(await page.locator('[data-action="stage-view"]').evaluate(el=>document.activeElement===el),true);
  await page.locator('[data-action="stage-view"]').click();await page.locator('[data-action="exit-stage-view"]').click();
  assert.equal(await page.locator('.hfw-practice-controls').first().isVisible(),true);
  await page.setViewportSize({width:1024,height:768});

  await page.locator('[data-action="current"]').click();await page.locator('[data-field="order"]').selectOption('s');await page.locator('[data-view="card"]').click();
  await student.waitForFunction(()=>document.querySelectorAll('.hfw-practice-card').length===1);
  await page.locator('[data-action="cover"]').click();await student.waitForFunction(()=>document.querySelector('.hfw-practice-card strong').textContent==='?');
  await page.locator('[data-action="reveal"]').click();await student.waitForFunction(()=>document.querySelector('.hfw-practice-card strong').textContent==='never');
  await student.screenshot({path:'/tmp/hfw-one-card.png'});
  await page.locator('[data-action="close"]').click();
  await page.waitForFunction(()=>ttHfwPractice.stagePayload()===null);
  assert(await page.evaluate(()=>ttHfwPractice.stagePayload()===null));
  assert(await page.evaluate(()=>document.activeElement.hasAttribute('data-hfw-practice')));
  for(let i=1;i<3;i++){await page.evaluate(i=>document.querySelectorAll('[data-hfw-practice]')[i].click(),i);await page.keyboard.press('Escape');assert.equal(await page.locator('.hfw-practice-dialog').evaluate(el=>el.open),false);}
  assert(await page.evaluate(()=>JSON.stringify(appState)===beforeHfw&&JSON.stringify(ttLesson)===beforeLesson),'practice does not write evidence or lesson data');
  await page.evaluate(()=>document.querySelector('[data-display-mode="hfw"]').click());
  assert(await page.evaluate(()=>ttHfwPractice.stagePayload()?.cardDisplay.kind==='hfw-practice'),'Stage HFW control opens range practice');
  assert.equal(await page.locator('.hfw-practice-preview .hfw-practice-card').count(),14);
  await page.locator('[data-action="close"]').click();
  await page.waitForFunction(()=>ttHfwPractice.stagePayload()===null);

  const hfw=await page.evaluate(()=>{const lesson={...ttLesson,substep:'4.2',highFrequencyWords:['WRS','STUDENT']};ttFillWordRow(ttById('ttHfw'),hfwWordsForSubstep(lesson.substep,lesson));return {sentenceWords:[...ttById('ttHfw').children].map(el=>el.textContent),selected:ttVerifiedLessonHfw(ttLesson,'4.2'),payload:ttStudentDisplayPayload('hfw')};});
  assert.equal(hfw.sentenceWords.length,14);assert(!hfw.sentenceWords.includes('WRS'));assert.deepEqual(hfw.selected,['because']);assert.equal(hfw.payload.highFrequencyWords.length,14);
  await page.evaluate(()=>ttHfwPractice.open(document.querySelector('[data-hfw-practice]')));
  for(const width of [390,834,1280]){await page.setViewportSize({width,height:900});await page.locator('[data-action="book"]').click();assert(await page.locator('.hfw-practice-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'teacher dialog bounds');}
  await page.setViewportSize({width:1024,height:1000});await page.locator('[data-action="current"]').click();await page.locator('[data-view="intro"]').click();await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.hfw-intro-cards .hfw-practice-card').first().evaluate(el=>getComputedStyle(el).animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForTimeout(1100);await page.screenshot({path:'/tmp/hfw-teacher-intro.png'});
  assert.deepEqual(errors,[]);console.log('HFW browser checks pass: three section launchers, intro, complete range/order, Stage fit at four sizes, cover/reveal, focus/Escape, corrected saved projections, and classroom-data immutability.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
