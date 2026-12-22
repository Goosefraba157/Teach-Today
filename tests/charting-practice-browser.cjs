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
    await page.goto(process.env.TT_CHARTING_PRACTICE_URL || 'http://127.0.0.1:8896/charting-practice.html', { waitUntil: 'networkidle' });
    const board = page.locator('.chart-cell[data-word]');
    const struck = page.locator('.chart-cell[data-word="struck"]');
    const positions = () => board.evaluateAll(cells => cells.map(cell => {
      const { x, y, width, height } = cell.getBoundingClientRect();
      return { x, y, width, height };
    }));
    assert.equal(await board.count(), 30);
    const words = await board.evaluateAll(cells => cells.map(cell => [cell.dataset.section, cell.dataset.word]));
    const original = await positions();
    assert.equal(await page.locator('.tt-chart-pilot-dock').count(), 0);
    assert.equal(await page.locator('.chart-cell .tt-detail-tile').count(), 0);
    assert.equal(await struck.locator('.said-input').evaluate(input => input.readOnly), false);
    await page.locator('[data-chart-mode="keyboard"]').tap();
    assert.equal(await page.locator('.chart-cell .tt-detail-tile').count(), 0);
    await page.locator('.half-toggle[data-half="top"]').tap();
    const keyboardLayout = await positions();
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    await struck.locator('.score-one').tap();
    assert.match(await page.locator('#score').innerText(), /14\/15 correct/);
    const keyboard = page.locator('.tt-chart-said-editor').getByRole('group', { name: 'Mini keyboard' });
    const input = page.locator('.tt-chart-said-editor input');
    for (const key of ['s', 't', 'r', 'a', 'k']) await keyboard.getByRole('button', { name: `Type ${key}`, exact: true }).tap();
    await keyboard.getByRole('button', { name: 'Backspace' }).tap();
    await keyboard.getByRole('button', { name: 'Type p', exact: true }).tap();
    assert.equal(await input.inputValue(), 'strap');
    assert.equal(await struck.locator('.said-input').inputValue(), 'strap');
    assert.deepEqual(await positions(), keyboardLayout, 'the chart grid does not move while typing');
    if (process.env.TT_CHARTING_SCREENSHOT) await page.screenshot({ path: process.env.TT_CHARTING_SCREENSHOT.replace('.png', '-keyboard.png') });
    await page.locator('[data-chart-mode="original"]').tap();
    assert.equal(await struck.locator('.said-input').inputValue(), 'strap');
    assert.equal(await struck.locator('.said-input').evaluate(input => input.readOnly), false);
    assert.equal(await page.locator('.tt-chart-pilot-dock').count(), 0);
    await page.locator('.half-toggle[data-half="bottom"]').tap();
    assert.deepEqual(await positions(), original, 'returning to Original restores the chart layout');

    await page.locator('[data-chart-mode="cards"]').tap();
    assert.deepEqual(await board.evaluateAll(cells => cells.map(cell => [cell.dataset.section, cell.dataset.word])), words);
    assert.equal(await page.locator('.chart-cell .tt-chart-inline-cards').count(), 30);
    await page.locator('.half-toggle[data-half="top"]').tap();
    await struck.locator('.chart-word [data-key="3:4"]').tap();
    await page.getByRole('button', { name: 'Heard short a (ă)', exact: true }).tap();
    assert.equal(await struck.locator('.chart-word .tt-detail-annotation').innerText(), 'ă');
    assert.deepEqual(await struck.evaluate(el => el._ttDecodingDetails.parts), [{start: 3, end: 4, expected: 'u', heard: 'ă'}]);
    assert.equal(await struck.locator('.said-input').inputValue(), 'strap');
    if (process.env.TT_CHARTING_SCREENSHOT) await page.screenshot({ path: process.env.TT_CHARTING_SCREENSHOT.replace('.png', '-cards.png') });
    const scolds = page.locator('.chart-cell[data-word="scolds"]');
    await scolds.locator('.chart-word [data-key="2:5"]').tap();
    await page.getByRole('button', { name: 'Replace old with olt', exact: true }).tap();
    assert.equal(await scolds.locator('.chart-word .tt-detail-annotation').innerText(), 'olt');
    assert.deepEqual(await scolds.evaluate(el => el._ttDecodingDetails.parts), [{start: 2, end: 5, expected: 'old', said: 'olt'}]);
    await page.getByRole('button', { name: 'Undo last spelling mark' }).tap();
    assert.equal(await scolds.locator('.score-one').innerText(), 'OK');
    assert.equal(await scolds.evaluate(el => el._ttDecodingDetails), undefined);
    await struck.locator('.said-input').tap();
    await page.getByRole('button', { name: 'Clear', exact: true }).tap();
    assert.equal(await struck.locator('.said-input').inputValue(), '');
    assert.equal(await struck.locator('.chart-word .tt-detail-annotation').innerText(), 'ă');
    await page.locator('[data-chart-mode="original"]').tap();
    assert.equal(await struck.locator('.chart-word').innerText(), 'struck');
    assert.equal(await struck.evaluate(el => el._ttDecodingDetails.parts[0].heard), 'ă');
    await page.locator('[data-chart-mode="cards"]').tap();
    assert.equal(await struck.locator('.chart-word .tt-detail-annotation').innerText(), 'ă');
    await page.waitForFunction(() => parseInt(document.getElementById('time').textContent) >= 1);
    await page.getByRole('button', { name: 'Stop', exact: true }).tap();
    assert(parseInt(await page.locator('#time').innerText()) >= 1, 'timer keeps running through all mode changes');
    for (const size of [{ width: 1024, height: 768 }, { width: 834, height: 1194 }, { width: 768, height: 1024 }, { width: 744, height: 1133 }]) {
      await page.setViewportSize(size);
      await struck.locator('.said-input').tap();
      assert(await page.locator('.tt-chart-pilot-workspace').evaluate(workspace => {
        const top = workspace.querySelector('[data-half-section="top"]').getBoundingClientRect();
        const bottom = workspace.querySelector('[data-half-section="bottom"]').getBoundingClientRect();
        const dock = workspace.querySelector('.tt-chart-pilot-dock').getBoundingClientRect();
        return bottom.left >= top.right && dock.left >= bottom.right && Math.abs(top.top - bottom.top) < 1;
      }), `both charting halves and response panel stay side by side at ${size.width}px`);
      assert(await keyboard.isVisible());
      assert(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    }
    if (process.env.TT_CHARTING_SCREENSHOT) await page.screenshot({ path: process.env.TT_CHARTING_SCREENSHOT.replace('.png', '-tablet-portrait.png') });
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    assert.equal(await page.evaluate(async () => (await indexedDB.databases()).length), 0);
    assert.deepEqual(errors, []);
    assert(requests.every(url => new URL(url).origin === new URL(page.url()).origin));
    await page.getByRole('button', { name: 'Reset practice' }).tap();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('[data-chart-mode="original"]').getAttribute('aria-pressed'), 'true');
    console.log('Section 4 pilots: original layout, fixed word order, independent decoding and said, timer, keyboard, and reset passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
