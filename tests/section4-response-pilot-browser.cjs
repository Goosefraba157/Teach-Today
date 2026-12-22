/* Synthetic local Stage classroom only. Never opens a teacher's saved profile. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.TT_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TT_TEST_BASE_URL || 'http://127.0.0.1:8766';
const words = [
  'struck','wishes','scolds','phobic','pocket-size','grant','twist','splash','sprint','trunk','switch','impacts','slept','brand','spoke',
  'plimpt','scret','clusp','bleple','closhed','gly','crent','pront','splig','chust','frand','skemp','drish','glonk','vish'
];
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 890 }, hasTouch: true, serviceWorkers: 'block' });
    await context.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    await context.addInitScript(() => {
      localStorage.setItem('teachToday.tourDone','1');
      localStorage.setItem('teachToday.loginDone','1');
      window.syntheticNativeBackups = [];
      window.webkit = { messageHandlers: {
        teachTodayProjectionMode: { postMessage() {} }, teachTodayStage: { postMessage() {} },
        teachTodayBackup: { async postMessage(message) {
          const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(message.content));
          const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
          const ok = sha256 === message.sha256;
          if (ok) window.syntheticNativeBackups.push(message);
          window.dispatchEvent(new CustomEvent('teachTodayNativeBackupResult', { detail: { requestId: message.requestId, ok } }));
        } }
      } };
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.dataset.teachTodayNative = 'ipad';
        document.documentElement.dataset.teachTodayNativeBackup = '1';
      });
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/TeachToday.html?stage=1&native=ipad', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => typeof ttSetupChart === 'function' && Boolean(window.TeachTodayChartingPilot));
    await page.locator('#ttLoginScreen.tt-hidden').waitFor({ state: 'attached' });
    await page.evaluate(async fixture => {
      document.querySelector('.teach-flow').hidden = false;
      document.querySelector('#ttHomeScreen').hidden = true;
      document.body.classList.remove('home-mode');
      const group = ttActiveGroup();
      group.students = ['Demo A.', 'Demo B.'];
      group.studentIds = { 'Demo A.': 'synthetic-a', 'Demo B.': 'synthetic-b' };
      group.activeStudent = 'Demo A.';
      group.substep = '2.5';
      group.chartResults = [];
      appState.rosterStudents = group.students.map(name => ({ studentId: group.studentIds[name], name, displayName: name }));
      appState.masterRecords = [{ id: 'synthetic-legacy', student: 'Demo A.', studentId: 'synthetic-a', groupId: group.id, lessonId: 'prior-lesson', date: '2026-10-01T12:00:00.000Z', correct: 14, total: 15, chartHalf: 'bottom', wrongWords: ['old'], wordRecords: [{ word: 'old', section: 'bottom', correct: false, said: 'olt' }] }];
      ttLesson = ttBuildLesson();
      // Supply a fictional but exact Reader page only within this test session.
      ttExactChartingWords = () => fixture;
      localStorage.setItem('teachToday.section2CardOverrides.v1', JSON.stringify({
        scolds: { mode: 'sounds', items: [{ text: 's', type: 'consonant' }, { text: 'c', type: 'consonant' }, { text: 'old', type: 'glued' }, { text: 's', type: 'suffix' }] },
        'pocket-size': { mode: 'syllables', items: [{ text: 'pock', type: 'syllable' }, { text: 'et', type: 'syllable' }, { text: 'size', type: 'syllable' }] }
      }));
      ttRender();
      ttSection4ExitOverride = true;
      await ttTogglePresentation(true, { fullscreen: false });
      document.querySelector('#section4').scrollIntoView();
      await saveState();
      if (localStorage.getItem('teachToday.stageIndexedDbActive.v1') !== 'true') await TeachTodayStageStorage.migrate(appState, localStorage.getItem('dyslexiaInstructionEngine.v2'));
    }, words);
    const section = page.locator('#section4');
    const cell = word => section.locator(`.chart-cell[data-word="${word}"]`);
    const mode = value => section.locator(`[data-chart-mode="${value}"]`);
    const legacy = await page.evaluate(() => JSON.stringify(appState.masterRecords.find(r => r.id === 'synthetic-legacy')));
    assert.equal(await mode('original').getAttribute('aria-pressed'), 'true');
    assert.equal(await section.locator('.tt-chart-pilot-workspace').count(), 0);
    assert.equal(await section.locator('.chart-cell[data-word] .tt-detail-tile').count(), 0);
    await section.locator('.half-toggle[data-half="top"]').tap();
    await cell('struck').locator('.score-one').tap();
    await cell('struck').locator('.said-input').fill('STRa¯K');
    assert.equal(await cell('struck').locator('.said-input').inputValue(), 'strāk');
    await cell('struck').locator('.said-input').evaluate(field => field.setSelectionRange(4, 4));
    await section.getByRole('button', { name: 'Remove vowel mark' }).tap();
    assert.equal(await cell('struck').locator('.said-input').inputValue(), 'strak');
    const notes = section.locator('.live-notes');
    await notes.evaluate(input => {
      input.value = 'Synthetic note: vowel contrasts and blending.';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      window.syntheticChartNotes = input;
    });
    await section.locator('.start-timer').tap();
    await page.waitForFunction(() => document.getElementById('section4').classList.contains('is-timing'));
    const started = await section.getAttribute('data-started-at');
    await mode('keyboard').tap();
    assert.equal(await section.locator('.tt-chart-note-box .live-notes').count(), 1);
    assert.equal(await section.locator('.tt-chart-pilot-dock .save-live-record').count(), 1);
    assert.equal(await notes.inputValue(), 'Synthetic note: vowel contrasts and blending.');
    await cell('struck').locator('.said-input').tap();
    const keyboard = section.locator('.tt-chart-said-editor').getByRole('group', { name: 'Mini keyboard' });
    assert.equal(await section.locator('.tt-chart-said-editor input').inputValue(), 'strak');
    await keyboard.getByRole('button', { name: 'Backspace' }).tap();
    await keyboard.getByRole('button', { name: 'Type p', exact: true }).tap();
    assert.equal(await cell('struck').locator('.said-input').inputValue(), 'strap');
    await section.locator('[data-chart-tab="sounds"]').tap();
    await section.locator('.tt-chart-sounds-panel .tt-detail-word-row [data-key="3:4"]').tap();
    await section.getByRole('button', { name: 'Heard short e (ĕ)', exact: true }).tap();
    assert.equal(await cell('struck').evaluate(el => el._ttDecodingDetails.parts[0].heard), 'ĕ');
    assert.equal(await section.locator('.chart-cell .tt-detail-tile').count(), 0);
    await mode('original').tap();
    assert(await notes.evaluate(input => input === window.syntheticChartNotes && !input.closest('.tt-chart-pilot-dock')));
    assert.equal(await cell('struck').locator('.said-input').evaluate(input => input.readOnly), false);
    assert.equal(await cell('struck').locator('.said-input').inputValue(), 'strap');
    assert.equal(await section.getAttribute('data-started-at'), started);
    await mode('cards').tap();
    assert.equal(await section.locator('.tt-chart-note-box .live-notes').count(), 1);
    assert.equal(await section.locator('.chart-cell .tt-chart-inline-cards').count(), 30);
    assert(await cell('plimpt').locator('.chart-word .tt-detail-tile').evaluateAll(tiles=>tiles.every(tile=>Math.abs(tile.getBoundingClientRect().top-tiles[0].getBoundingClientRect().top)<1)), 'six sounds fit in a chart cell at landscape width');
    const rowOrder = await section.locator('.chart-cell[data-word]').evaluateAll(cells => cells.map(c => c.dataset.word));
    assert.deepEqual(rowOrder, words);
    await cell('struck').locator('.chart-word [data-key="3:4"]').tap();
    await section.getByRole('button', { name: 'Heard short a (ă)', exact: true }).tap();
    await cell('struck').locator('.chart-word [data-key="1:2"]').tap();
    await section.getByRole('button', { name: 'Replace t with p', exact: true }).tap();
    const cdp = await context.newCDPSession(page);
    const extra = cell('struck').locator('.chart-word [data-key="1:2"]');
    await extra.scrollIntoViewIfNeeded();
    const extraBox = await extra.boundingBox();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{x:extraBox.x+extraBox.width/2,y:extraBox.y+extraBox.height/2}] });
    await page.waitForTimeout(520);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.deepEqual(await cell('struck').evaluate(el => el._ttDecodingDetails.parts), [{start:3,end:4,expected:'u',heard:'ă'}]);
    await cell('scolds').locator('.chart-word [data-key="2:5"]').tap();
    await section.getByRole('button', { name: 'Replace old with olt', exact: true }).tap();
    assert.equal(await cell('scolds').locator('.score-one').innerText(), 'X');
    await cell('pocket-size').locator('.chart-word [data-key="6:10"]').tap();
    await section.locator('.tt-chart-sounds-panel > div:visible .tt-detail-picker [data-key="7:8"]').tap();
    await section.getByRole('button', { name: 'Heard short e (ĕ)', exact: true }).tap();
    // Save an explicit spoken insertion in the same charted word.
    await cell('struck').locator('.chart-word [data-offset="6"]').tap();
    await section.locator('.tt-chart-sounds-panel > div:visible .tt-detail-custom-input').fill('s');
    // Switching to Original commits the valid pending response without changing the timer or row order.
    await mode('original').tap();
    assert.equal(await section.getAttribute('data-started-at'), started);
    assert.equal(await cell('struck').evaluate(el => el._ttDecodingDetails.insertions[0].said), 's');
    assert.equal(await cell('struck').locator('.said-input').inputValue(), 'strap');
    // An ordinary re-render of this exact chart must preserve its active attempt and evidence.
    await page.evaluate(() => ttRender());
    assert.equal(await section.getAttribute('data-started-at'), started);
    assert.equal(await cell('struck').evaluate(el => el._ttDecodingDetails.parts[0].heard), 'ă');
    await mode('cards').tap();
    if (process.env.TT_CHART_PILOT_SCREENSHOT) await section.screenshot({ path: process.env.TT_CHART_PILOT_SCREENSHOT });
    await section.locator('.stop-timer').tap();
    await page.waitForFunction(() => Boolean(document.getElementById('section4').dataset.activeChartRecordId));
    await page.evaluate(() => TeachTodayStageStorage.flush());
    const recordId = await section.getAttribute('data-active-chart-record-id');
    const getRecord = id => page.evaluate(id => appState.masterRecords.find(r => r.id === id), id);
    const a = await getRecord(recordId);
    assert.equal(a.studentId, 'synthetic-a'); assert.equal(a.chartHalf, 'top'); assert.equal(a.correct, 12); assert.equal(a.wordRecords.length, 30);
    assert.equal(a.notes, 'Synthetic note: vowel contrasts and blending.');
    const struck = a.wordRecords.find(w => w.word === 'struck');
    assert.equal(struck.said, 'strap');
    assert.deepEqual(struck.decodingDetails.parts, [{ start: 3, end: 4, expected: 'u', heard: 'ă' }]);
    assert.deepEqual(struck.decodingDetails.insertions, [{ offset: 6, said: 's' }]);
    assert.deepEqual(a.wordRecords.find(w => w.word === 'scolds').decodingDetails.parts, [{ start: 2, end: 5, expected: 'old', said: 'olt' }]);
    assert.equal(a.wordRecords.find(w => w.word === 'pocket-size').decodingDetails.parts[0].heard, 'ĕ');
    assert.equal(await page.evaluate(() => JSON.stringify(appState.masterRecords.find(r => r.id === 'synthetic-legacy'))), legacy);
    // Delay audio cleanup in a real final save and start the same attempt while it is pending.
    await page.evaluate(async () => {
      await ttFinalizeSection4Record({ automatic: true });
      const original = stopAudioRecording;
      stopAudioRecording = (...args) => {
        stopAudioRecording = original;
        return new Promise(resolve => { window.finishSyntheticChartSave = () => Promise.resolve(original(...args)).then(resolve); });
      };
      window.pendingSyntheticChartSave = ttFinalizeSection4Record({ automatic: true, force: true });
    });
    await section.locator('.start-timer').evaluate(button => button.click());
    assert.equal(await section.getAttribute('data-started-at'), '', 'Start waits for a pending chart save');
    await page.evaluate(async () => {
      await window.finishSyntheticChartSave();
      await window.pendingSyntheticChartSave;
    });
    await page.waitForFunction(() => document.getElementById('section4').classList.contains('is-timing'));
    await page.evaluate(async () => {
      await ttFinalizeSection4Record({ automatic: true, force: true });
      ttSection4ExitOverride = true;
    });
    assert.equal(await section.getAttribute('data-active-chart-record-id'), recordId);
    // Repeated saves with Original selected retain new evidence and the same attempt ID.
    await mode('original').tap();
    await cell('struck').locator('.said-input').fill('STRa¯PS');
    assert.equal(await cell('struck').locator('.said-input').inputValue(), 'strāps');
    await section.locator('.save-live-record').tap();
    await page.waitForFunction(id => appState.masterRecords.find(r => r.id === id)?.wordRecords.find(w => w.word === 'struck')?.said === 'strāps', recordId);
    assert.deepEqual((await getRecord(recordId)).wordRecords.find(w => w.word === 'struck').decodingDetails, struck.decodingDetails);
    assert.equal(await page.evaluate(() => appState.masterRecords.length), 2);
    await page.evaluate(() => ttSelectStudent('Demo B.'));
    assert.equal(await cell('struck').locator('.said-input').inputValue(), '');
    assert.equal(await cell('struck').evaluate(el => el._ttDecodingDetails), undefined);
    assert.equal(await notes.inputValue(), '');
    await mode('cards').tap();
    await cell('struck').locator('.chart-word [data-key="1:2"]').tap();
    await section.getByRole('button', { name: 'Replace t with p', exact: true }).tap();
    await section.locator('.half-toggle[data-half="top"]').tap();
    await section.locator('.save-live-record').tap();
    await page.waitForFunction(() => appState.masterRecords.some(r => r.studentId === 'synthetic-b' && r.wordRecords?.some(w => w.decodingDetails)));
    assert.equal((await getRecord(recordId)).wordRecords.find(w => w.word === 'struck').said, 'strāps');
    await section.locator('#ttStudentPills button[data-student="Demo A."]').tap();
    await page.getByRole('button', { name: 'Keep existing chart' }).tap();
    assert.equal(await page.evaluate(() => ttActiveGroup().activeStudent), 'Demo B.');
    assert.equal(await page.evaluate(() => appState.masterRecords.length), 3);
    await section.locator('#ttStudentPills button[data-student="Demo A."]').tap();
    await page.getByRole('button', { name: 'Start another chart' }).tap();
    await page.waitForFunction(() => ttActiveGroup().activeStudent === 'Demo A.');
    assert.equal(await cell('struck').evaluate(el => el._ttDecodingDetails), undefined);
    await cell('struck').locator('.chart-word [data-key="3:4"]').tap();
    await section.getByRole('button', { name: 'Heard long a (ā)', exact: true }).tap();
    await section.locator('.save-live-record').tap();
    await page.waitForFunction(() => appState.masterRecords.some(r=>r.studentId==='synthetic-a'&&r.attemptNumber===2));
    assert.deepEqual((await getRecord(recordId)).wordRecords.find(w => w.word === 'struck').decodingDetails, struck.decodingDetails);
    await cell('struck').locator('.chart-word [data-key="3:4"]').tap();
    await section.getByRole('button', { name: 'All sounds', exact: true }).tap();
    await page.setViewportSize({ width: 1194, height: 560 });
    assert(await section.locator('.tt-chart-pilot-dock').evaluate(dock => {
      const frame = dock.getBoundingClientRect();
      const box = dock.querySelector('.tt-chart-note-box').getBoundingClientRect();
      const input = dock.querySelector('.live-notes').getBoundingClientRect();
      return box.bottom <= frame.bottom + 1 && input.height >= 40 && input.bottom <= box.bottom;
    }), 'the actual notes textarea stays usable below expanded options in a shorter visible viewport');
    await page.setViewportSize({ width: 1280, height: 890 });
    await page.setViewportSize({ width: 834, height: 1194 });
    assert(await section.locator('.tt-chart-pilot-workspace').evaluate(workspace => {
      const top = workspace.querySelector('[data-half-section="top"]').getBoundingClientRect();
      const bottom = workspace.querySelector('[data-half-section="bottom"]').getBoundingClientRect();
      const dock = workspace.querySelector('.tt-chart-pilot-dock').getBoundingClientRect();
      return bottom.left >= top.right && dock.left >= bottom.right && Math.abs(top.top - bottom.top) < 1;
    }), 'Stage keeps both boards beside the response dock in portrait orientation');
    await page.setViewportSize({ width: 1280, height: 890 });
    const saved = await page.evaluate(async () => { await saveState(); await TeachTodayStageStorage.flush(); return JSON.stringify(appState.masterRecords); });
    assert.equal(await page.evaluate(() => JSON.stringify(ttLocalBackupArtifact().appState.masterRecords)), saved);
    await page.evaluate(() => ttEnsureIndependentBackups(null, { force: true, nativeOnly: true, requireNative: true }));
    assert.equal(await page.evaluate(() => JSON.stringify(JSON.parse(syntheticNativeBackups.at(-1).content).appState.masterRecords)), saved);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => typeof ttSetupChart === 'function');
    // The demo bootstrap may restore unrelated sample records; compare the
    // exact synthetic chart attempts by their stable IDs and reject duplicates.
    const savedRecords = JSON.parse(saved);
    const reloadedRecords = await page.evaluate(ids => appState.masterRecords.filter(record => ids.includes(record.id)), savedRecords.map(record => record.id));
    assert.deepEqual(reloadedRecords, savedRecords);
    assert.equal(await mode('original').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(errors, []);
    console.log('Live Section 4 pilots: original, timing, chart identity, per-word decoding, legacy preservation, student switching, backup and reload passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
