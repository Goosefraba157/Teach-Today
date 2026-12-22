/* Synthetic classroom only. Never loads a teacher's browser profile. */
const assert = require('node:assert/strict');
const {chromium} = require(process.env.TT_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TT_TEST_BASE_URL || 'http://127.0.0.1:8765';
const blocks = [
  {label:'5 sounds', values:['ă','an','old','ck','x']},
  {label:'5 word elements', values:['-es','-s']},
  {label:'5 real words', values:['struck','wishes','scolds','pocket-size','phobic']},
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
    await page.goto(base+'/TeachToday.html?stage=1&native=ipad',{waitUntil:'domcontentloaded',timeout:90000});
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
        phobic:{mode:'syllables',items:[{text:'pho',type:'syllable'},{text:'bic',type:'syllable'}]},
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
    await first.getByRole('button',{name:'phobic',exact:true}).tap();
    const existing = await page.evaluate(() => JSON.stringify(ttActiveGroup().encodingObservations.find(r=>r.item==='phobic')));
    await toggle.tap();
    assert.equal(await area.locator('.tt-dictation-detail-list').count(),4);
    assert(await area.locator('.encoding-student-grid').evaluate(grid=>getComputedStyle(grid).gridTemplateColumns.split(' ').length>=3), 'at least three student columns fit in iPad landscape');
    await page.setViewportSize({width:1280,height:890});
    assert.equal(await area.locator('.encoding-student-grid').evaluate(grid=>getComputedStyle(grid).gridTemplateColumns.split(' ').length),4,'four students fit in wide landscape');
    const sixLetterRow=first.locator('.tt-detail-word').nth(5);
    await sixLetterRow.locator('.tt-detail-word-row [data-key="5:6"]').tap();
    assert(await sixLetterRow.getByRole('button',{name:'Missed: plimpt'}).evaluate(button=>{
      const text=document.createRange(); text.selectNodeContents(button);
      const label=text.getBoundingClientRect(), box=button.getBoundingClientRect();
      return label.left>=box.left+1 && label.right<=box.right-1;
    }),'Missed label fits inside its button');
    assert(await sixLetterRow.locator('.tt-detail-word-row').evaluate(row=>{
      const cards=[...row.querySelectorAll('.tt-detail-tile')].map(card=>card.getBoundingClientRect());
      const actions=row.querySelector('.tt-detail-row-actions').getBoundingClientRect();
      return cards.every(card=>Math.abs(card.top-cards[0].top)<1) && actions.top<cards[0].bottom && actions.bottom>cards[0].top;
    }),'six sound cards and the marked word controls fit together at four columns');
    await first.getByRole('button',{name:'Undo last spelling mark'}).tap();
    await page.setViewportSize({width:1194,height:834});
    assert.equal(await first.locator('.tt-detail-word').count(),8);
    assert.equal(await page.evaluate(() => JSON.stringify(ttActiveGroup().encodingObservations.find(r=>r.item==='phobic'))),existing);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dictation-assessment-group')].filter((_,i)=>i!==1).map(el=>el.innerHTML)),otherGroups);
    const row = index => first.locator('.tt-detail-word').nth(index);
    const tile = (index,key) => row(index).locator(`.tt-detail-word-row [data-key="${key}"]`);
    const pick = (index,action,value) => row(index).locator(`.tt-detail-picker [data-action="${action}"]${value ? `[data-value="${value}"]` : ''}`).first();
    const mark = item => page.evaluate(item => ttActiveGroup().encodingObservations.filter(r=>r.item===item),item);
    const cdp = await context.newCDPSession(page);
    async function hold(locator) {
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{x:box.x+box.width/2,y:box.y+box.height/2}] });
      await page.waitForTimeout(520);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    const undo = first.getByRole('button',{name:'Undo last spelling mark'});
    await tile(0,'1:2').tap(); // t wrong, then p substituted in the same observation
    const buttonColor=button=>button.evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.equal(await buttonColor(pick(0,'clear')),'rgb(255, 240, 237)');
    assert.equal(await buttonColor(pick(0,'omit')),'rgb(255, 246, 231)');
    assert.equal(await buttonColor(undo),'rgb(232, 245, 243)');
    const firstId = (await mark('struck'))[0].id;
    assert.deepEqual((await mark('struck'))[0].spellingDetails.parts,[{start:1,end:2,expected:'t',unspecified:true}]);
    assert.equal(await tile(0,'1:2').locator('.tt-detail-slashed[data-error-kind="unspecified"]').count(),1);
    assert.equal(await tile(0,'1:2').locator('[data-error-kind="omitted"]').count(),0);
    assert.match(await tile(0,'1:2').locator('.tt-detail-slashed').evaluate(el=>getComputedStyle(el,'::after').backgroundImage),/linear-gradient/);
    await page.waitForFunction(()=>document.querySelector('.tt-dictation-detail-list .tt-detail-status')?.textContent==='t marked wrong');
    await pick(0,'written','p').tap();
    assert.equal((await mark('struck'))[0].id,firstId);
    assert.equal((await mark('struck'))[0].spellingDetails.parts[0].written,'p');
    assert.equal(await tile(0,'1:2').locator('.tt-detail-annotation').innerText(),'p');
    assert.equal(await tile(0,'1:2').locator('.tt-detail-slashed[data-error-kind="replacement"]').count(),1);
    await tile(0,'3:4').tap();
    for (const size of [{width:1194,height:834},{width:834,height:1194}]) {
      await page.setViewportSize(size);
      assert(await area.locator('.tt-detail-word').evaluateAll(rows=>rows.every(row=>row.scrollWidth<=row.clientWidth+1)), 'word rows fit at '+size.width);
      assert(await row(0).locator('.tt-detail-picker button:not(.tt-detail-insert):visible').evaluateAll(buttons=>buttons.every(button=>button.getBoundingClientRect().height>=34)), 'replacement targets stay touch sized');
    }
    await page.setViewportSize({width:1194,height:834});
    if(process.env.TT_DICTATION_SCREENSHOT) await row(0).screenshot({path:process.env.TT_DICTATION_SCREENSHOT.replace('.png','-choices.png')});
    await pick(0,'heard','ü').tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.length,2);
    await tile(0,'4:6').tap();
    await pick(0,'omit').tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.length,3);
    assert.equal(await tile(0,'4:6').locator('.tt-detail-slashed[data-error-kind="omitted"]').count(),1);
    assert.equal(await tile(0,'4:6').innerText(),'ck');
    await tile(0,'4:6').tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.at(-1).written,'');
    await pick(0,'wrong').tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.at(-1).unspecified,true);
    await undo.tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.at(-1).written,'');
    await hold(tile(0,'1:2'));
    assert.deepEqual((await mark('struck'))[0].spellingDetails.parts.map(mark=>mark.expected),['u','ck']);
    await undo.tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts[0].written,'p');
    const finalCaret=row(0).locator('.tt-detail-word-row [data-offset="6"]');
    await finalCaret.tap();
    assert.equal((await mark('struck'))[0].spellingDetails.insertions.length,1);
    await hold(finalCaret);
    assert.equal((await mark('struck'))[0].spellingDetails.insertions,undefined);
    assert.equal((await mark('struck'))[0].spellingDetails.parts.length,3);
    // Suffixes record a whole-unit error and show the reciprocal suffix choice.
    await tile(1,'4:6').tap();
    assert.deepEqual((await mark('wishes'))[0].spellingDetails.parts,[{start:4,end:6,expected:'es',unspecified:true}]);
    assert.equal(await row(1).locator('.tt-detail-picker [data-action="tile"]').count(),0);
    assert.equal(await pick(1,'written','s').innerText(),'-s');
    await pick(1,'written','s').tap();
    assert.equal(await tile(1,'4:6').locator('.tt-detail-annotation').innerText(),'-s');
    assert.deepEqual((await mark('wishes'))[0].spellingDetails.parts,[{start:4,end:6,expected:'es',written:'s'}]);
    await undo.tap();
    assert.equal((await mark('wishes')).length,0,'refining a fresh error is one undo');
    await tile(1,'4:6').tap();
    await pick(1,'close').tap();
    assert.equal((await mark('wishes'))[0].spellingDetails.parts[0].unspecified,true);
    await tile(2,'2:5').tap(); // Old, entire glued sound
    assert.equal((await mark('scolds'))[0].spellingDetails.parts[0].unspecified,true);
    await page.setViewportSize({width:1280,height:890});
    await pick(2,'custom-keyboard').tap();
    assert(await pick(2,'close').evaluate(button=>{
      const actions=button.closest('.tt-detail-picker-actions');
      const bank=actions?.querySelector('[data-action="bank"]');
      return bank && Math.abs(bank.getBoundingClientRect().top-button.getBoundingClientRect().top)<1;
    }),'the close button shares the action row in a four-student grouped-sound picker');
    if(process.env.TT_DICTATION_SCREENSHOT) await row(2).screenshot({path:process.env.TT_DICTATION_SCREENSHOT.replace('.png','-compact-group.png')});
    await row(2).getByRole('button',{name:'Return to handwriting'}).tap();
    await page.setViewportSize({width:1194,height:834});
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
    assert.equal(await tile(3,'0:4').locator('.tt-detail-slashed').innerText(),'pock');
    assert.equal(await row(3).locator('.tt-detail-picker .tt-detail-slashed').count(),0);
    await row(3).locator('.tt-detail-picker [data-key="0:1"]').tap();
    assert.deepEqual((await mark('pocket-size'))[0].spellingDetails.parts,[{start:0,end:1,expected:'p',unspecified:true}]);
    await row(3).locator('.tt-detail-picker [data-key="1:2"]').tap();
    await pick(3,'heard','ĕ').tap();
    await row(3).locator('.tt-detail-picker [data-key="2:4"]').tap();
    await pick(3,'omit').tap();
    await pick(3,'close').tap();
    const segments = await tile(3,'0:4').locator('.tt-detail-segment').evaluateAll(parts=>parts.map(part=>({letter:part.querySelector('.tt-detail-letter').textContent,correction:part.querySelector('.tt-detail-annotation')?.textContent||'',kind:part.querySelector('.tt-detail-letter').dataset.errorKind})));
    assert.deepEqual(segments,[{letter:'p',correction:'',kind:'unspecified'},{letter:'o',correction:'ĕ',kind:'replacement'},{letter:'ck',correction:'',kind:'omitted'}]);
    await row(3).getByRole('button',{name:'Out of order: pocket-size'}).tap();
    assert.equal((await mark('pocket-size'))[0].spellingDetails.sequence,true);
    await undo.tap();
    assert.equal((await mark('pocket-size'))[0].spellingDetails.sequence,false);
    // The correction aligns beneath the O in PHO, with no repeated target or phonetic punctuation.
    await tile(4,'0:3').tap();
    await row(4).locator('.tt-detail-picker [data-key="2:3"]').tap();
    await pick(4,'heard','ŏ').tap();
    const pho = tile(4,'0:3');
    assert.deepEqual(await pho.locator('.tt-detail-letter').allTextContents(),['ph','o']);
    assert.equal(await pho.locator('.tt-detail-slashed').innerText(),'o');
    assert.equal(await pho.locator('.tt-detail-annotation').innerText(),'ŏ');
    assert(await pho.locator('.tt-detail-annotation').evaluate(annotation=>{
      const letter=annotation.previousElementSibling.getBoundingClientRect();
      const symbol=annotation.getBoundingClientRect();
      return symbol.top>=letter.bottom-1 && Math.abs((letter.x+letter.width/2)-(symbol.x+symbol.width/2))<=1;
    }),'the replacement is centered immediately beneath the affected letter');
    if(process.env.TT_DICTATION_SCREENSHOT) await row(4).screenshot({path:process.env.TT_DICTATION_SCREENSHOT.replace('.png','-syllable.png')});
    // Existing miss survives clearing an error, then contains the newly provided detail.
    await pick(4,'clear').tap();
    assert.equal(JSON.stringify((await mark('phobic'))[0]),existing);
    await tile(4,'0:3').tap();
    await row(4).locator('.tt-detail-picker [data-key="2:3"]').tap();
    await pick(4,'heard','ŏ').tap();
    await pick(4,'close').tap();
    // A caret records only an insertion, then refines its written letters on the same observation.
    const gap = (index,offset) => row(index).locator(`.tt-detail-word-row [data-action="insertion"][data-offset="${offset}"]`);
    const cardHeights=()=>row(0).locator('.tt-detail-word-row .tt-detail-tile').evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect().height));
    const heightsBeforeInsertion=await cardHeights();
    assert(await gap(0,1).evaluate(button=>button.getBoundingClientRect().width>=18&&button.getBoundingClientRect().height>=16));
    await gap(0,1).tap();
    assert.deepEqual((await mark('struck'))[0].spellingDetails.insertions,[{offset:1}]);
    assert.equal((await mark('struck'))[0].id,firstId);
    await pick(0,'insert-written','e').tap();
    assert.deepEqual((await mark('struck'))[0].spellingDetails.insertions,[{offset:1,written:'e'}]);
    assert.deepEqual(await cardHeights(),heightsBeforeInsertion,'insertion text does not stretch neighboring cards or raise the marked card');
    assert(await row(0).locator('.tt-detail-word-row').evaluate(word=>{
      const cardBottoms=[...word.querySelectorAll('.tt-detail-tile')].map(card=>card.getBoundingClientRect().bottom);
      const carets=[...word.querySelectorAll('.tt-detail-insert-caret')].map(caret=>caret.getBoundingClientRect().top);
      const written=word.querySelector('.tt-detail-insert-written').getBoundingClientRect();
      return cardBottoms.every(bottom=>Math.abs(bottom-cardBottoms[0])<1) && carets.every(top=>Math.abs(top-carets[0])<1) && written.top>=cardBottoms[0];
    }),'marked and unmarked carets share the card baseline and inserted letters appear below it');
    assert(await gap(0,1).evaluate(button=>{
      const caret=button.querySelector('.tt-detail-insert-caret').getBoundingClientRect();
      const label=button.querySelector('.tt-detail-insert-written');
      return label.getBoundingClientRect().top<=caret.bottom-3 && parseFloat(getComputedStyle(label).fontSize)>=13;
    }),'the larger insertion label sits immediately beneath the caret');
    assert.equal((await mark('struck'))[0].spellingDetails.parts.length,3);
    await undo.tap();
    assert.equal((await mark('struck'))[0].spellingDetails.insertions,undefined);
    await gap(0,0).tap();
    await pick(0,'close').tap();
    assert.deepEqual((await mark('struck'))[0].spellingDetails.insertions,[{offset:0}]);
    await gap(0,6).tap();
    await pick(0,'insert-written','s').tap();
    assert.equal(await gap(0,6).locator('.tt-detail-insert-written').innerText(),'s');
    await gap(0,6).tap();
    await pick(0,'insert-clear').tap();
    assert.deepEqual((await mark('struck'))[0].spellingDetails.insertions,[{offset:0}]);
    // An insertion inside a glued sound refines the initial generic whole mark without losing other errors.
    await tile(2,'2:5').tap();
    await row(2).locator('.tt-detail-picker [data-action="insertion"][data-offset="3"]').tap();
    assert.deepEqual((await mark('scolds'))[0].spellingDetails.insertions,[{offset:3}]);
    assert.deepEqual((await mark('scolds'))[0].spellingDetails.parts,[{start:5,end:6,expected:'s',written:'es'}]);
    await pick(2,'insert-bank').tap();
    await pick(2,'insert-written','h').tap();
    await pick(2,'close').tap();
    assert.equal(await tile(2,'2:5').locator('.tt-detail-inline-insertion').innerText(),'⌃\nh');
    // Syllable interiors and multi-letter atomic cards support the same caret.
    await tile(4,'0:3').tap();
    await row(4).locator('.tt-detail-picker [data-action="insertion"][data-offset="2"]').tap();
    await pick(4,'insert-written','e').tap();
    await pick(4,'close').tap();
    assert.equal(await tile(4,'0:3').locator('.tt-detail-inline-insertion').innerText(),'⌃\ne');
    assert.equal(await tile(4,'0:3').locator('.tt-detail-annotation').innerText(),'ŏ');
    await tile(0,'4:6').tap();
    await row(0).locator('.tt-detail-picker [data-action="insertion"][data-offset="5"]').tap();
    await pick(0,'insert-written','e').tap();
    assert.deepEqual((await mark('struck'))[0].spellingDetails.insertions,[{offset:0},{offset:5,written:'e'}]);
    // Nonsense has the same actions, and a second student's marks are independent.
    await row(5).getByRole('button',{name:'Mark missed: plimpt'}).tap();
    assert.equal((await mark('plimpt')).length,1);
    assert.equal((await mark('plimpt'))[0].spellingDetails,undefined);
    await tile(6,'0:1').tap();
    await pick(6,'close').tap();
    assert.deepEqual((await mark('scret'))[0].spellingDetails.parts,[{start:0,end:1,expected:'s',unspecified:true}]);
    // A native text field accepts a custom correction and commits it with the
    // checkmark, Return, or immediately moving to another card.
    const writeField=index=>row(index).locator('.tt-detail-custom-input');
    await tile(6,'0:1').tap();
    assert(await writeField(6).evaluate(input=>input.getBoundingClientRect().width>=64&&input.getBoundingClientRect().height>=40&&input.getAttribute('autocorrect')==='off'));
    await writeField(6).fill('sh');
    await pick(6,'custom-response').tap();
    assert.equal((await mark('scret'))[0].spellingDetails.parts[0].written,'sh');
    await tile(6,'3:4').tap();
    await writeField(6).fill('ĭ');
    await tile(6,'2:3').tap();
    assert.equal((await mark('scret'))[0].spellingDetails.parts.find(part=>part.start===3).heard,'ĭ');
    await writeField(6).fill('wr');
    await writeField(6).press('Enter');
    assert.equal((await mark('scret'))[0].spellingDetails.parts.find(part=>part.start===2).written,'wr');
    await tile(3,'6:10').tap();
    await page.setViewportSize({width:1280,height:890});
    assert(await pick(3,'skip-group').evaluate(button=>{
      const whole=button.parentElement.querySelector('[data-action="whole"]');
      return button.querySelector('br') && Math.abs(button.getBoundingClientRect().top-whole.getBoundingClientRect().top)<1;
    }),'Skip whole fits alongside the four separate sounds in size');
    assert.equal(await pick(3,'bank').locator('br').count(),1,'All sounds stacks its label');
    if(process.env.TT_DICTATION_SCREENSHOT) await row(3).screenshot({path:process.env.TT_DICTATION_SCREENSHOT.replace('.png','-narrow-controls.png')});
    await page.setViewportSize({width:1194,height:834});
    await writeField(3).fill('sīz');
    if(process.env.TT_DICTATION_SCREENSHOT) await row(3).screenshot({path:process.env.TT_DICTATION_SCREENSHOT.replace('.png','-write.png')});
    await pick(3,'custom-response').tap();
    assert.equal((await mark('pocket-size'))[0].spellingDetails.parts.find(part=>part.start===6).written,'sīz');
    await gap(6,5).tap();
    await writeField(6).fill('bră');
    await writeField(6).press('Enter');
    assert.deepEqual((await mark('scret'))[0].spellingDetails.insertions,[{offset:5,written:'bră'}]);
    assert.deepEqual(await gap(6,5).locator('.tt-detail-insert-written > span').allTextContents(),['br','ă'],'longer inserted responses retain all letters in compact annotation lines');
    await tile(6,'1:2').tap();
    await writeField(6).fill('k');
    await second.locator('.tt-detail-word').first().getByRole('button',{name:'Mark missed: struck'}).tap();
    assert.equal((await mark('scret'))[0].spellingDetails.parts.find(part=>part.start===1).written,'k');
    assert.equal((await mark('struck')).length,2);
    assert.equal((await mark('struck'))[1].studentId,'synthetic-b');
    await second.getByRole('button',{name:'Undo last spelling mark'}).tap();
    assert.equal((await mark('struck')).length,1);
    // The mini keyboard shares the native field's draft, including an explicit
    // editing cursor and the previously established short/long vowel evidence.
    await tile(0,'1:2').tap();
    await writeField(0).fill('bax');
    await row(0).getByRole('button',{name:'Backspace',exact:true}).tap();
    assert.equal(await writeField(0).inputValue(),'ba');
    await writeField(0).fill('ba\u0304');
    await row(0).getByRole('button',{name:'Backspace',exact:true}).tap();
    assert.equal(await writeField(0).inputValue(),'b','a decomposed vowel and its mark are deleted together');
    await writeField(0).fill('ba');
    await row(0).getByRole('button',{name:'Show mini keyboard'}).tap();
    const keyboard = row(0).getByRole('group',{name:'Mini keyboard'});
    assert.equal(await writeField(0).isVisible(),false);
    assert.equal(await buttonColor(keyboard.getByRole('button',{name:'Backspace'})),'rgb(255, 240, 237)');
    assert.equal(await keyboard.getByRole('button',{name:/^Type (short|long|oo sound)/}).count(),11);
    await keyboard.getByRole('button',{name:'Type n',exact:true}).tap();
    await keyboard.getByRole('button',{name:'Move cursor left'}).tap();
    await keyboard.getByRole('button',{name:'Backspace'}).tap();
    assert.equal(await writeField(0).inputValue(),'bn');
    await row(0).getByRole('button',{name:'Move cursor after b'}).tap();
    await keyboard.getByRole('button',{name:'Type r',exact:true}).tap();
    assert.equal(await writeField(0).inputValue(),'brn');
    if(process.env.TT_DICTATION_SCREENSHOT) await row(0).screenshot({path:process.env.TT_DICTATION_SCREENSHOT.replace('.png','-keyboard.png')});
    await row(0).getByRole('button',{name:'Return to handwriting'}).tap();
    assert.equal(await writeField(0).isVisible(),true);
    assert.equal(await writeField(0).inputValue(),'brn');
    await row(0).getByRole('button',{name:'Show mini keyboard'}).tap();
    await pick(0,'custom-response').tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.find(part=>part.start===1).written,'brn');
    await tile(0,'3:4').tap();
    assert.equal(await keyboard.isVisible(),true,'selected keyboard mode follows the next active correction');
    // Edit the existing vowel response to one precise sound symbol.
    await keyboard.getByRole('button',{name:'Backspace'}).tap();
    await keyboard.getByRole('button',{name:'Type long a (ā)'}).tap();
    await second.locator('.tt-detail-word').first().getByRole('button',{name:'Mark missed: struck'}).tap();
    assert.equal((await mark('struck'))[0].spellingDetails.parts.find(part=>part.start===3).heard,'ā');
    assert.equal((await mark('struck')).length,2,'cross-student keyboard draft commits without losing the next tap');
    await second.getByRole('button',{name:'Undo last spelling mark'}).tap();
    await gap(6,4).tap();
    const insertionKeyboard=row(6).getByRole('group',{name:'Mini keyboard'});
    await insertionKeyboard.getByRole('button',{name:'Type short a (ă)'}).tap();
    await pick(6,'custom-response').tap();
    assert.equal((await mark('scret'))[0].spellingDetails.insertions.find(part=>part.offset===4).written,'ă');
    await tile(3,'4:6').tap();
    const syllableKeyboard=row(3).getByRole('group',{name:'Mini keyboard'});
    await syllableKeyboard.getByRole('button',{name:'Type i',exact:true}).tap();
    await syllableKeyboard.getByRole('button',{name:'Type t',exact:true}).tap();
    await pick(3,'close').tap();
    assert.deepEqual((await mark('pocket-size'))[0].spellingDetails.parts.find(part=>part.start===4),{start:4,end:6,expected:'et',written:'it'},'closing a grouped keyboard draft retains its exact response');
    await tile(0,'1:2').tap();
    await row(0).getByRole('button',{name:'Return to handwriting'}).tap();
    await pick(0,'close').tap();
    await page.waitForFunction(() => ![...document.querySelectorAll('.tt-detail-status')].some(el=>el.textContent==='Saving…'));
    // A failed detailed write remains visible and retryable through the same writer.
    await page.evaluate(()=>{
      window.savedWriterForTest=saveState;
      saveState=(...args)=>{
        const record=ttActiveGroup().encodingObservations.find(mark=>mark.item==='struck'&&mark.studentId==='synthetic-a');
        if(record?.spellingDetails?.parts.some(part=>part.start===0&&part.end===1)) {
          saveState=window.savedWriterForTest;
          return Promise.reject(new Error('synthetic write failure'));
        }
        return window.savedWriterForTest(...args);
      };
    });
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
    await page.reload({waitUntil:'domcontentloaded',timeout:90000});
    await page.waitForFunction(() => typeof ttFillDictation === 'function' && typeof TeachTodayDictationWordErrors !== 'undefined');
    assert.equal(await page.evaluate(() => JSON.stringify(ttActiveGroup().encodingObservations)),saved);
    assert.equal(await page.evaluate(()=>TeachTodayDictationWordErrors.enabled()),true);
    assert.deepEqual(errors,[]);
    console.log('Section 8 isolated touch workflow, backup payload and Stage reload passed');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
