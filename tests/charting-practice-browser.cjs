/* Isolated sample chart only. No teacher profile or classroom records. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.TT_PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => requests.push(request.url()));
    await page.goto(process.env.TT_CHARTING_PRACTICE_URL || 'http://127.0.0.1:8895/charting-practice.html', { waitUntil: 'networkidle' });
    const board = page.locator('.chart-cell');
    const positions = () => board.evaluateAll(cells => cells.map(cell => {
      const { x, y, width, height } = cell.getBoundingClientRect();
      return { x, y, width, height };
    }));
    assert.equal(await board.count(), 30);
    const initial = await positions();
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    await page.getByRole('button', { name: 'Mark missed: struck', exact: true }).tap();
    assert.equal(await page.locator('#score').innerText(), '14/15 correct');
    const keyboard = page.locator('#saidEditor').getByRole('group', { name: 'Mini keyboard' });
    const input = page.locator('#saidEditor input');
    for (const key of ['s', 't', 'r', 'a', 'k']) await keyboard.getByRole('button', { name: `Type ${key}`, exact: true }).tap();
    assert.equal(await input.inputValue(), 'strak');
    await keyboard.getByRole('button', { name: 'Backspace' }).tap();
    await keyboard.getByRole('button', { name: 'Type p', exact: true }).tap();
    assert.equal(await input.inputValue(), 'strap');
    const target = board.filter({ has: page.getByRole('button', { name: 'Mark correct: struck', exact: true }) });
    assert.equal(await target.locator('.said-summary').innerText(), 'strap');
    await page.getByRole('button', { name: 'Save spoken response' }).tap();
    assert.deepEqual(await positions(), initial, 'the chart grid does not move while typing');
    if (process.env.TT_CHARTING_SCREENSHOT) await page.screenshot({ path: process.env.TT_CHARTING_SCREENSHOT.replace('.png', '-said.png') });

    await page.locator('#soundsTab').tap();
    await page.locator('#soundsPanel .tt-detail-tile[data-key="3:4"]').tap();
    await page.getByRole('button', { name: 'Heard short a (ă)', exact: true }).tap();
    assert.equal(await page.locator('#soundsPanel .tt-detail-annotation').innerText(), 'ă');
    assert.equal(await target.locator('.said-summary').innerText(), 'strap');
    assert.deepEqual(await positions(), initial, 'the chart grid stays in place for sound details');
    if (process.env.TT_CHARTING_SCREENSHOT) await page.screenshot({ path: process.env.TT_CHARTING_SCREENSHOT.replace('.png', '-sounds.png') });

    await page.getByRole('button', { name: 'Mark missed: scret', exact: true }).tap();
    assert.equal(await page.locator('#score').innerText(), '14/15 correct');
    await page.locator('#saidTab').tap();
    assert.equal(await input.inputValue(), '');
    await keyboard.getByRole('button', { name: 'Type long e (ē)' }).tap();
    await page.getByRole('button', { name: 'Return to handwriting' }).tap();
    const longerResponse = 'scret then a second reading response';
    await input.fill(longerResponse);
    await page.getByRole('button', { name: 'Show mini keyboard' }).tap();
    await keyboard.getByRole('button', { name: 'Type x', exact: true }).tap();
    assert.equal(await input.inputValue(), longerResponse + 'x', 'whole transcription has no dictation-length limit');
    await page.getByRole('button', { name: 'Enter response for struck' }).tap();
    assert.equal(await input.inputValue(), 'strap');
    await page.locator('#soundsTab').tap();
    const annotation = page.locator('#soundsPanel > div:visible .tt-detail-annotation');
    assert.equal(await annotation.innerText(), 'ă');
    await page.locator('#saidTab').tap();
    await page.getByRole('button', { name: 'Clear', exact: true }).tap();
    assert.equal(await input.inputValue(), '');
    await page.locator('#soundsTab').tap();
    assert.equal(await annotation.innerText(), 'ă', 'clearing the whole response preserves the sound detail');

    await page.waitForFunction(() => parseInt(document.getElementById('time').textContent) >= 1);
    await page.getByRole('button', { name: 'Stop', exact: true }).tap();
    assert(parseInt(await page.locator('#time').innerText()) >= 1, 'timer keeps running through error entry');
    await page.setViewportSize({ width: 834, height: 1194 });
    assert(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    assert.equal(await page.evaluate(async () => (await indexedDB.databases()).length), 0);
    assert.deepEqual(errors, []);
    assert(requests.every(url => new URL(url).origin === new URL(page.url()).origin));
    await page.getByRole('button', { name: 'Reset practice' }).tap();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('#score').innerText(), '15/15 correct');
    console.log('Section 4 practice: stable chart, independent responses and sounds, timer, keyboard and reset passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
