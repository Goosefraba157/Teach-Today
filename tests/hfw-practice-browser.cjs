/* Fresh synthetic contexts only. Never reads a teacher's browser profile. */
const assert=require('node:assert/strict');
const {chromium}=require(process.env.TT_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TT_TEST_BASE_URL||'http://127.0.0.1:8765';
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1024,height:768},hasTouch:true});
  await context.addInitScript(()=>localStorage.setItem('teachToday.tourDone','1'));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/TeachToday.html?stage=1&native=ipad',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>typeof ttHfwPractice!=='undefined'&&ttHfwPractice);
  await page.locator('#ttLoginContinue').click();
  await page.locator('#ttLoginScreen.tt-hidden').waitFor({state:'attached'});
  await page.evaluate(async()=>{
   document.querySelector('.teach-flow').hidden=false;
   document.querySelector('#ttHomeScreen').hidden=true;
   document.body.classList.remove('home-mode');
   ttActiveGroup().substep = '4.2';
   ttLesson={...ttBuildLesson(),substep:'4.2',highFrequencyWords:['WRS','STUDENT','FOURSUBSTEP'],sectionSevenHighFrequencyWords:['WRS','because']};
   ttRender();
   ttSection4ExitOverride = true; // This synthetic session starts at Sentence Reading.
   await ttTogglePresentation(true,{fullscreen:false});
   ttStudentDisplayMode='sentence';
   window.beforeHfw=JSON.stringify(appState);
   window.beforeLesson=JSON.stringify(ttLesson);
   document.querySelector('#section5').scrollIntoView();
  });
  const toolbar=page.locator('.hfw-stage-toolbar');
  const dialog=page.locator('.hfw-practice-dialog');
  const stageButton=page.locator('#ttPresentDisplayTray [data-display-mode="hfw"]');
  const stageSettings=page.locator('#ttPresentDisplayTray [data-hfw-stage-controls]');
  await page.locator('#section5').evaluate(el=>el.scrollIntoView({behavior:'instant',block:'start'}));
  const lessonPosition=await page.locator('#section5').evaluate(el=>el.getBoundingClientRect().top);
  await page.locator('#ttDockDisplay').click();
  const popup=page.waitForEvent('popup');
  await stageButton.click();
  const student=await popup;student.on('pageerror',e=>errors.push(e.message));
  await student.waitForFunction(()=>document.querySelectorAll('.hfw-practice-card').length===14);
  assert.equal(await stageButton.getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#ttPresentDisplayTray').isVisible(),false);
  assert(await toolbar.isVisible(),'Stage HFW opens the same inline toolbar as the lesson section');
  assert(await toolbar.locator('[data-hfw-toggle]').evaluate(el=>el===document.activeElement),'focus enters the opened controls');
  assert.equal(await dialog.evaluate(el=>el.open),false,'Stage HFW never opens a teacher modal');
  await page.bringToFront();
  assert.equal(await page.locator('#section5').evaluate(el=>el.getBoundingClientRect().top),lessonPosition,'Stage shortcut preserves lesson scroll position');
  if(process.env.TT_HFW_SCREENSHOT_DIR){
   const dir=process.env.TT_HFW_SCREENSHOT_DIR;
   await page.screenshot({path:dir+'/hfw-teacher.png'});
   await student.setViewportSize({width:1024,height:768});
   await student.bringToFront();
   await student.screenshot({path:dir+'/hfw-student.png'});
   await page.bringToFront();
  }
  const presetBefore=await page.evaluate(()=>JSON.stringify(ttHfwPractice.stagePayload()));
  await toolbar.locator('[data-hfw-hide]').click();
  assert.equal(await toolbar.isVisible(),false);
  await page.locator('#ttDockDisplay').click();
  await stageSettings.click();
  assert(await toolbar.isVisible(),'separate HFW controls open the inline toolbar');
  assert.equal(await page.evaluate(()=>JSON.stringify(ttHfwPractice.stagePayload())),presetBefore,'opening controls preserves projection');
  await toolbar.locator('[data-hfw-preset="taught"]').click();
  await student.waitForFunction(()=>document.querySelector('.hfw-practice-heading h2')?.textContent==='1.3–4.2');
  await toolbar.locator('[data-hfw-preset="current"]').click();
  await student.waitForFunction(()=>document.querySelectorAll('.hfw-practice-card').length===14);
  await toolbar.locator('summary').click();
  await toolbar.locator('[data-hfw-field="from"]').selectOption('4.1');
  await toolbar.locator('[data-hfw-field="through"]').selectOption('4.3');
  await toolbar.locator('[data-hfw-field="order"]').selectOption('a');
  await student.waitForFunction(()=>document.querySelector('.hfw-practice-heading h2')?.textContent==='4.1–4.3' && document.querySelector('.hfw-practice-heading p').textContent.includes('Alphabetical'));
  await page.locator('#ttDockDisplay').click();
  await stageButton.click();
  await student.waitForFunction(()=>document.querySelector('.sentence-stage'));
  assert.equal(await stageButton.getAttribute('aria-pressed'),'false');
  assert.equal(await page.evaluate(()=>localStorage.getItem('teachToday.studentDisplayMode')),'sentence');
  await page.locator('#ttDockDisplay').click();
  await stageButton.click();
  await student.waitForFunction(()=>document.querySelector('.hfw-practice-heading h2')?.textContent==='4.1–4.3' && document.querySelector('.hfw-practice-heading p').textContent.includes('Alphabetical'));
  await toolbar.locator('[data-hfw-preset="book"]').click();
  const count=await page.evaluate(()=>TeachTodayHfwPractice.words('1.3','6.4').length);
  await student.waitForFunction(count=>document.querySelectorAll('.hfw-practice-card').length===count,count);
  await toolbar.locator('[data-hfw-preview]').click();
  assert.equal(await dialog.evaluate(el=>el.open),true);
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
  await dialog.locator('[data-action="close"]').click();
  assert(await page.evaluate(()=>ttHfwPractice.stagePayload()),'closing optional practice keeps projection active');
  await toolbar.locator('[data-hfw-hide]').click();
  assert.equal(await toolbar.isVisible(),false);
  assert(await page.evaluate(()=>ttHfwPractice.stagePayload()),'hiding controls keeps projection active');
  for(const section of ['section3','section5','ttSection7Hfw']){
   await page.evaluate(id=>document.querySelector('#'+id+' [data-hfw-practice]').click(),section);
   assert(await toolbar.isVisible());
   assert.equal(await dialog.evaluate(el=>el.open),false);
  }
  await toolbar.locator('[data-hfw-toggle]').click();
  await student.waitForFunction(()=>document.querySelector('.sentence-stage'));
  assert(await page.evaluate(()=>JSON.stringify(appState)===beforeHfw&&JSON.stringify(ttLesson)===beforeLesson),'practice does not write evidence or lesson data');

  await page.evaluate(()=>{
   document.documentElement.dataset.teachTodayNative='ipad';
   window.testStageMessages=[];
   window.testProjectionModes=[];
   window.webkit={messageHandlers:{
    teachTodayStage:{postMessage:payload=>testStageMessages.push(payload)},
    teachTodayProjectionMode:{postMessage:({mode})=>testProjectionModes.push(mode)}
   }};
   document.querySelectorAll('[data-native-projection-mode="mirror"]').forEach(button=>button.hidden=false);
   ttPullout={groupId:ttActiveGroup().id,lessonId:ttLesson.id,studentId:'synthetic',date:ttAttendanceKey()};
   ttStudentDisplayWindow=null;
   window.testOriginalOpen=window.open;
   window.open=()=>{throw new Error('Native Stage must not open a browser tab');};
  });
  const mirror=page.locator('#ttPresentDisplayTray [data-native-projection-mode="mirror"]');
  await page.locator('#ttDockDisplay').click();
  page.once('dialog',async dialog=>{assert.match(dialog.message(),/student names, scores, notes/);await dialog.dismiss();});
  await mirror.click();
  assert.deepEqual(await page.evaluate(()=>testProjectionModes),[],'cancelling sends no mirror request');
  page.once('dialog',async dialog=>{await dialog.accept();});
  await mirror.click();
  assert.equal(await page.evaluate(()=>ttCurrentPullout()?.studentId),'synthetic');
  assert.deepEqual(await page.evaluate(()=>testProjectionModes),['mirror'],'explicit approval works in an individual lesson');
  assert.equal(await page.locator('#ttPresentDisplayTray').isVisible(),false);
  await page.evaluate(()=>{ttShowLessonSessionPicker(ttActiveGroup(),ttLesson);});
  await page.locator('#ttLessonSessionPicker [data-session-cancel]').click();
  assert.deepEqual(await page.evaluate(()=>testProjectionModes),['mirror','stage'],'private student picker returns to safe Stage');
  await page.locator('#ttDockDisplay').click();
  page.once('dialog',async dialog=>{await dialog.accept();});
  await mirror.click();
  await page.locator('#ttDockDisplay').click();
  await stageButton.click();
  assert.deepEqual(await page.evaluate(()=>testProjectionModes),['mirror','stage','mirror','stage'],'HFW replaces Mirror with sanitized Stage');
  assert(await toolbar.isVisible(),'native Stage shortcut opens the inline controls');
  assert(await page.evaluate(()=>testStageMessages.at(-1).cardDisplay?.kind==='hfw-practice'));
  await page.evaluate(()=>{ttPullout=null;});
  await toolbar.locator('[data-hfw-preset="taught"]').click();
  assert(await page.evaluate(()=>testStageMessages.at(-1).cardDisplay.variant.startsWith('1.3:4.2')));
  await toolbar.locator('[data-hfw-toggle]').click();
  assert(await page.evaluate(()=>testStageMessages.at(-1).mode==='sentence'));
  const mini=page.locator('#ttSection7Hfw');
  const jump=page.locator('[data-hfw-mini-jump]');
  const current=toolbar.locator('[data-hfw-preset="current"]');
  await current.click();
  await toolbar.locator('[data-hfw-hide]').click();
  assert.equal(await page.locator('#section7 #ttPart7Hfw').count(),0,'existing spelling cards moved to the mini section');
  assert.equal(await page.locator('#section7 .next-link').getAttribute('href'),'#ttSection7Hfw');
  assert.equal(await mini.locator('.next-link').getAttribute('href'),'#section8');
  await jump.click();
  await page.waitForFunction(()=>{
   const section=document.querySelector('#ttSection7Hfw').getBoundingClientRect();
   return section.top>=0 && section.top<220;
  });
  assert(await mini.isVisible());
  assert.equal(await mini.locator('[data-section-done]').count(),0);
  const local=mini.locator('[data-hfw-local]');
  const messageCount=await page.evaluate(()=>testStageMessages.length);
  await local.click();
  assert.equal(await dialog.locator('.hfw-practice-card').count(),14,'teacher can display current cards without an external screen');
  assert.equal(await dialog.locator('[data-action="exit-stage-view"]').textContent(),'← Back to lesson');
  assert.equal(await page.evaluate(()=>testStageMessages.length),messageCount,'local view sends no Stage message');
  if(process.env.TT_HFW_SCREENSHOT_DIR)await page.screenshot({path:process.env.TT_HFW_SCREENSHOT_DIR+'/local-hfw-cards.png'});
  await dialog.locator('[data-action="exit-stage-view"]').click();
  await dialog.waitFor({state:'hidden'});
  assert.equal(await local.evaluate(el=>document.activeElement===el),true);
  if(process.env.TT_HFW_SCREENSHOT_DIR)await page.screenshot({path:process.env.TT_HFW_SCREENSHOT_DIR+'/section-7-hfw.png'});
  await mini.locator('[data-hfw-project]').click();
  const stageVariant=await page.evaluate(()=>testStageMessages.at(-1).cardDisplay.variant);
  await page.locator('#ttDockDisplay').click();
  await page.locator('#ttPresentDisplayTray [data-hfw-stage-local]').click();
  assert.deepEqual(
   await dialog.locator('.hfw-practice-card strong').allTextContents(),
   await page.evaluate(variant=>TeachTodayHfwPractice.decode(variant).list.map(item=>item.word),stageVariant),
   'iPad and external screens use the same selected card list'
  );
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>ttHfwPractice.stagePayload().cardDisplay.variant),stageVariant);
  await mini.locator('[data-hfw-project]').click();
  await page.evaluate(()=>{
   document.body.classList.add('lesson-type-group','group-day-1');
   ttInitSectionCompletion();
  });
  assert.equal(await jump.isVisible(),false,'7 HFW follows Section 7 visibility on Day 1');
  assert.equal(await mini.isVisible(),false);
  await page.evaluate(()=>{
   document.body.classList.remove('lesson-type-group','group-day-1');
   ttInitSectionCompletion();
  });
  assert(await jump.isVisible());
  assert(await page.evaluate(()=>!('ttSection7Hfw' in (ttLesson.completedSections||{}))));
  await page.evaluate(()=>document.querySelector('#section3 [data-hfw-practice]').click());

  await page.evaluate(()=>{delete window.webkit;window.open=testOriginalOpen;});
  for(const size of [{width:834,height:1194},{width:390,height:844}]){
   await page.setViewportSize(size);
   assert(await toolbar.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'inline controls wrap without horizontal scrolling');
  }

  const hfw=await page.evaluate(()=>{const lesson={...ttLesson,substep:'4.2',highFrequencyWords:['WRS','STUDENT']};ttFillWordRow(ttById('ttHfw'),hfwWordsForSubstep(lesson.substep,lesson));return {sentenceWords:[...ttById('ttHfw').children].map(el=>el.textContent),selected:ttVerifiedLessonHfw(ttLesson,'4.2'),payload:ttStudentDisplayPayload('hfw')};});
  assert.equal(hfw.sentenceWords.length,14);assert(!hfw.sentenceWords.includes('WRS'));assert.deepEqual(hfw.selected,['because']);assert.equal(hfw.payload.highFrequencyWords.length,14);
  await page.evaluate(()=>ttHfwPractice.open(document.querySelector('[data-hfw-practice]')));
  for(const width of [390,834,1280]){await page.setViewportSize({width,height:900});await page.locator('[data-action="book"]').click();assert(await page.locator('.hfw-practice-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'teacher dialog bounds');}
  await page.setViewportSize({width:1024,height:1000});await page.locator('[data-action="current"]').click();await page.locator('[data-view="intro"]').click();await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.hfw-intro-cards .hfw-practice-card').first().evaluate(el=>getComputedStyle(el).animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForTimeout(1100);await page.screenshot({path:'/tmp/hfw-teacher-intro.png'});
  assert.deepEqual(errors,[]);console.log('HFW browser checks passed: inline controls, stage restore and remembered range/order, native bridge, responsive layout, swipe practice and classroom data.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
