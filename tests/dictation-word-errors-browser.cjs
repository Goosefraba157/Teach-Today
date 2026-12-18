/* Synthetic classroom only. Never loads a teacher's browser profile. */
const assert = require('node:assert/strict');
const {chromium} = require(process.env.TT_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TT_TEST_BASE_URL || 'http://127.0.0.1:8765';
const blocks = [
  {label:'5 sounds', values:['ă','an','old','ck','x']},
  {label:'5 word elements', values:['-es','-s']},
  {label:'5 real words', values:['struck','wishes','scolds','pocket-size','brand']},
  {label:'3 nonsense words', values:['plimpt','scret','clusp']},
  {label:'2 phrases', values:['the cat','a dog']},
  {label:'2 sentences', values:['The dog ran.']}
];
(async () => {
  const browser = await chromium.launch({headless:true,channel:'chrome'});
  try {
    const context = await browser.newContext({serviceWorkers:'block',viewport:{width:1194,height:834},hasTouch:true});
    await context.addInitScript(() => {
      localStorage.setItem('teachToday.tourDone','1');
      localStorage.setItem('teachToday.loginDone','1');
      window.syntheticNativeBackups = [];
      window.webkit = {messageHandlers:{
        teachTodayProjectionMode:{postMessage(){}},teachTodayStage:{postMessage(){}},
        teachTodayBackup:{async postMessage(message){
          const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(message.content));
          const sha256 = Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
          const ok = sha256===message.sha256;
          if(ok) window.syntheticNativeBackups.push(message);
          window.dispatchEvent(new CustomEvent('teachTodayNativeBackupResult',{detail:{requestId:message.requestId,ok}}));
        }}
      }};
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.dataset.teachTodayNative = 'ipad';
        document.documentElement.dataset.teachTodayNativeBackup = '1';
      });
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base+'/TeachToday.html?stage=1&native=ipad',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => typeof ttFillDictation === 'function' && typeof TeachTodayDictationWordErrors !== 'undefined');
    await page.locator('#ttLoginScreen.tt-hidden').waitFor({state:'attached'});
    await page.evaluate(async blocks => {
      document.querySelector('.teach-flow').hidden = false;
      document.querySelector('#ttHomeScreen').hidden = true;
      document.body.classList.remove('home-mode');
      const group = ttActiveGroup();
      group.students = ['Demo A.','Demo B.','Demo C.','Demo D.'];
      group.studentIds = Object.fromEntries(group.students.map((name,index)=>[name,`synthetic-${'abcd'[index]}`]));
      appState.rosterStudents = group.students.map(name=>({studentId:group.studentIds[name],name,displayName:name}));
      group.substep = '2.5';
      ttLesson = ttBuildLesson();
      localStorage.setItem('teachToday.section2CardOverrides.v1', JSON.stringify({
        wishes:{mode:'sounds',items:[{text:'w',type:'consonant'},{text:'i',type:'vowel'},{text:'sh',type:'consonant'},{text:'es',type:'suffix'}]},
        scolds:{mode:'sounds',items:[{text:'s',type:'consonant'},{text:'c',type:'consonant'},{text:'old',type:'glued'},{text:'s',type:'suffix'}]},
        'pocket-size':{mode:'syllables',items:[{text:'pock',type:'syllable'},{text:'et',type:'syllable'},{text:'size',type:'syllable'}]}
      }));
      ttRender();
      ttSection4ExitOverride = true; // Synthetic session begins at Dictation.
      ttFillDictation(blocks);
      await ttTogglePresentation(true,{fullscreen:false});
      document.querySelector('#section8').scrollIntoView();
      await saveState();
      if (localStorage.getItem("teachToday.stageIndexedDbActive.v1") !== "true") {
        await TeachTodayStageStorage.migrate(appState, localStorage.getItem("dyslexiaInstructionEngine.v2"));
      }
    },blocks);
    const area = page.locator('.dictation-assessment-group').nth(1);
    const toggle = area.locator('.tt-detail-mode-toggle');
    const first = area.locator('.encoding-student-column').first();
    const second = area.locator('.encoding-student-column').nth(1);
    assert.equal(await toggle.textContent(), 'Detailed cards (pilot)');
    assert.equal(await area.locator('.tt-dictation-detail-list').count(),0);
    const otherGroups = await page.evaluate(() => [...document.querySelectorAll('.dictation-assessment-group')].filter((_,i)=>i!==1).map(el=>el.innerHTML));
    // Old quick mark is deliberately made before opting in.
    await first.getByRole('button',{name:'brand',exact:true}).tap();
    const existing = await page.evaluate(() => JSON.stringify(ttActiveGroup().encodingObservations.find(r=>r.item==='brand')));
    await toggle.tap();
    assert.equal(await area.locator('.tt-dictation-detail-list').count(),4);
    assert(await area.locator('.encoding-student-grid').evaluate(grid=>getComputedStyle(grid).gridTemplateColumns.split(' ').length>=3), 'at least three student columns fit in iPad landscape');
    await page.setViewportSize({width:1280,height:890});
    assert.equal(await area.locator('.encoding-student-grid').evaluate(grid=>getComputedStyle(grid).gridTemplateColumns.split(' ').length),4,'four students fit in wide landscape');
    await page.setViewportSize({width:1194,height:834});
    assert.equal(await first.locator('.tt-detail-word').count(),8);
    assert.equal(await page.evaluate(() => JSON.stringify(ttActiveGroup().encodingObservations.find(r=>r.item==='brand'))),existing);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dictation-assessment-group')].filter((_,i)=>i!==1).map(el=>el.innerHTML)),otherGroups);
    const row = index => first.locator('.tt-detail-word').nth(index);
    const tile = (index,key) => row(index).locator(`.tt-detail-word-row [data-key="${key}"]`);
    const pick = (index,action,value) => row(index).locator(`.tt-detail-picker [data-action="${action}"]${value ? `[data-value="${value}"]` : ''}`).first();
    const mark = item => page.evaluate(item => ttActiveGroup().encodingObservations.filter(r=>r.item===item),item);
    const undo = first.getByRole('button',{name:'Undo last spelling mark'});
    await tile(0,'1:2').tap(); // t wrong, then p substituted in the same observation
    const firstId = (await mark('struck'))[0].id;
    assert.deepEqual((await mark('struck'))[0].spellingDetails.parts,[{start:1,end:2,expected:'t',unspecified:true}]);
    assert.equal(await tile(0,'1:2').locator('.tt-detail-wrong').count(),1);
    assert.equal(await tile(0,'1:2').locator('.tt-detail-omitted').count(),0);
    await page.waitForFunction(()=>document.querySelector('.tt-dictation-detail-list .tt-detail-status')?.textContent==='t marked wrong');
    await pick(0,'written','p').tap();
    assert.equal((await mark('struck'))[0].id,firstId);
    assert.equal((await mark('struck'))[0].spellingDetails.parts[0].written,'p');
    await tile(0,'3:4').tap();
    for (const size of [{width:1194,height:834},{width:834,height:1194}]) {
      await page.setViewportSize(size);
      assert(await area.locator('.tt-detail-word').evaluateAll(rows=>rows.every(row=>row.scrollWidth<=row.clientWidth+1)), 'word rows fit at '+size.width);
      assert(await row(0).locator('.tt-detail-picker button').evaluateAll(buttons=>buttons.every(button=>button.getBoundingClientRect().height>=34)), 'replacement targets stay touch sized');
    }
    await page.setViewportSize({width:1194,height:834});
    if(process.env.TT_DICTATION_SCREENSHOT) await row(0).screenshot({path:process.env.TT_DICTATION_SCREENSHOT.replace('.png','-choices.png')});
    await pick(0,'heard','ü').tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.length,2);
    await tile(0,'4:6').tap();
    await pick(0,'omit').tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.length,3);
    assert.equal(await tile(0,'4:6').locator('.tt-detail-omitted').count(),1);
    assert.equal(await tile(0,'4:6').innerText(),'ck');
    await tile(0,'4:6').tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.at(-1).written,'');
    await pick(0,'wrong').tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.at(-1).unspecified,true);
    await undo.tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.at(-1).written,'');
    // Suffixes record a whole-unit error and show the reciprocal suffix choice.
    await tile(1,'4:6').tap();
    assert.deepEqual((await mark('wishes'))[0].spellingDetails.parts,[{start:4,end:6,expected:'es',unspecified:true}]);
    assert.equal(await row(1).locator('.tt-detail-picker [data-action="tile"]').count(),0);
    assert.equal(await pick(1,'written','s').innerText(),'-s');
    await pick(1,'written','s').tap();
    assert.equal(await tile(1,'4:6').locator('.tt-detail-annotation').innerText(),'→ -s');
    assert.deepEqual((await mark('wishes'))[0].spellingDetails.parts,[{start:4,end:6,expected:'es',written:'s'}]);
    await undo.tap();
    assert.equal((await mark('wishes')).length,0,'refining a fresh error is one undo');
    await tile(1,'4:6').tap();
    await pick(1,'close').tap();
    assert.equal((await mark('wishes'))[0].spellingDetails.parts[0].unspecified,true);
    await tile(2,'2:5').tap(); // Old, entire glued sound
    assert.equal((await mark('scolds'))[0].spellingDetails.parts[0].unspecified,true);
    await pick(2,'written','olt').tap();
    assert.equal((await mark('scolds'))[0].spellingDetails.parts[0].written,'olt');
    await tile(2,'2:5').tap();
    await pick(2,'clear').tap();
    assert.equal((await mark('scolds')).length,0);
    await tile(2,'2:5').tap();
    await row(2).locator('.tt-detail-picker [data-key="2:3"]').tap();
    assert.deepEqual((await mark('scolds'))[0].spellingDetails.parts,[{start:2,end:3,expected:'o',unspecified:true}]);
    await pick(2,'written','a').tap();
    assert.equal((await mark('scolds'))[0].spellingDetails.parts[0].expected,'o');
    await undo.tap();
    assert.equal((await mark('scolds')).length,0,'group-to-part refinement uses one undo');
    await tile(2,'5:6').tap();
    assert.equal(await pick(2,'written','es').innerText(),'-es');
    await pick(2,'written','es').tap();
    assert.equal((await mark('scolds'))[0].spellingDetails.parts[0].written,'es');
    await tile(3,'0:4').tap();
    assert.deepEqual((await mark('pocket-size'))[0].spellingDetails.parts,[{start:0,end:4,expected:'pock',unspecified:true}]);
    await row(3).locator('.tt-detail-picker [data-key="0:1"]').tap();
    assert.deepEqual((await mark('pocket-size'))[0].spellingDetails.parts,[{start:0,end:1,expected:'p',unspecified:true}]);
    await row(3).locator('.tt-detail-picker [data-key="1:2"]').tap();
    await pick(3,'heard','ĕ').tap();
    await row(3).locator('.tt-detail-picker [data-key="2:4"]').tap();
    await pick(3,'omit').tap();
    await pick(3,'close').tap();
    const collapsed = await tile(3,'0:4').innerText();
    assert.match(collapsed,/p/); assert.match(collapsed,/o → \/ĕ\//); assert.match(collapsed,/ck/);
    assert(!collapsed.includes('+2'));
    await row(3).getByRole('button',{name:'Out of order: pocket-size'}).tap();
    assert.equal((await mark('pocket-size'))[0].spellingDetails.sequence,true);
    await undo.tap();
    assert.equal((await mark('pocket-size'))[0].spellingDetails.sequence,false);
    // Existing miss survives adding then clearing an error.
    await tile(4,'1:2').tap();
    await pick(4,'clear').tap();
    assert.equal(JSON.stringify((await mark('brand'))[0]),existing);
    // Nonsense has the same actions, and a second student's marks are independent.
    await row(5).getByRole('button',{name:'Mark missed: plimpt'}).tap();
    assert.equal((await mark('plimpt')).length,1);
    assert.equal((await mark('plimpt'))[0].spellingDetails,undefined);
    await tile(6,'0:1').tap();
    await pick(6,'close').tap();
    assert.deepEqual((await mark('scret'))[0].spellingDetails.parts,[{start:0,end:1,expected:'s',unspecified:true}]);
    await second.locator('.tt-detail-word').first().getByRole('button',{name:'Mark missed: struck'}).tap();
    assert.equal((await mark('struck')).length,2);
    assert.equal((await mark('struck'))[1].studentId,'synthetic-b');
    await second.getByRole('button',{name:'Undo last spelling mark'}).tap();
    assert.equal((await mark('struck')).length,1);
    await page.waitForFunction(() => ![...document.querySelectorAll('.tt-detail-status')].some(el=>el.textContent==='Saving…'));
    // A failed detailed write remains visible and retryable through the same writer.
    await page.evaluate(()=>{ window.savedWriterForTest=saveState; saveState=()=>Promise.reject(new Error('synthetic write failure')); });
    await tile(0,'0:1').tap();
    await first.getByRole('button',{name:'Retry save'}).waitFor({state:'visible'});
    assert.equal(await first.locator('.tt-detail-status').textContent(),'Save needs attention');
    await page.evaluate(()=>{ saveState=window.savedWriterForTest; });
    await first.getByRole('button',{name:'Retry save'}).tap();
    await first.getByRole('button',{name:'Retry save'}).waitFor({state:'hidden'});
    await undo.tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.length,3);
    await page.waitForFunction(() => ![...document.querySelectorAll('.tt-detail-status')].some(el=>el.textContent==='Saving…'));
    await page.evaluate(async () => { await saveState(); await TeachTodayStageStorage.flush(); });
    const saved = await page.evaluate(() => JSON.stringify(ttActiveGroup().encodingObservations));
    assert.equal(await page.evaluate(() => JSON.stringify(ttLocalBackupArtifact().appState.groups.find(g=>g.id===ttActiveGroup().id).encodingObservations)),saved);
    await page.evaluate(()=>ttEnsureIndependentBackups(null,{force:true,nativeOnly:true,requireNative:true}));
    assert.equal(await page.evaluate(()=>JSON.stringify(JSON.parse(syntheticNativeBackups.at(-1).content).appState.groups.find(g=>g.id===ttActiveGroup().id).encodingObservations)),saved);
    if(process.env.TT_DICTATION_SCREENSHOT) {
      await area.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
      await page.screenshot({path:process.env.TT_DICTATION_SCREENSHOT});
      await page.setViewportSize({width:1280,height:890});
      await area.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
      await page.screenshot({path:process.env.TT_DICTATION_SCREENSHOT.replace('.png','-four.png')});
      await page.setViewportSize({width:1194,height:834});
    }
    await toggle.tap();
    assert.equal(await area.locator('.tt-dictation-detail-list').count(),0);
    assert.equal(await first.getByRole('button',{name:'struck',exact:true}).evaluate(el=>el.classList.contains('saved')),true);
    await toggle.tap();
    assert.equal(await page.evaluate(() => JSON.stringify(ttActiveGroup().encodingObservations)),saved);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => typeof ttFillDictation === 'function' && typeof TeachTodayDictationWordErrors !== 'undefined');
    assert.equal(await page.evaluate(() => JSON.stringify(ttActiveGroup().encodingObservations)),saved);
    assert.equal(await page.evaluate(()=>TeachTodayDictationWordErrors.enabled()),true);
    assert.deepEqual(errors,[]);
    console.log('Section 8 isolated touch workflow, backup payload and Stage reload passed');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
