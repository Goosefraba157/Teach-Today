/* Isolated phone-sized sign-in checks. No real Firebase or Google requests. */
const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.TT_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TT_TEST_BASE_URL || 'http://127.0.0.1:8879';

async function openWelcome(browser, entry = '/') {
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  const origin = new URL(base).origin;
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const target = new URL(base.replace(/\/$/, '') + entry);
  await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForURL(url => url.pathname.endsWith('/TeachToday.html'));
  await page.waitForFunction(() => typeof ttFirebaseSignIn === 'function' && [...document.scripts].some(script => script.src.includes('onboarding.js')));
  await page.locator('#ttLoginSignIn').waitFor({ state: 'visible' });
  return { context, page, errors };
}

async function installFakeAuth(page, mode) {
  await page.evaluate(mode => {
    window.syntheticSignInMode = mode;
    window.syntheticSignIns = [];
    class Provider {
      addScope() {}
      static credentialFromResult() { return null; }
    }
    const sdk = {
      firebaseAuth: {}, GoogleAuthProvider: Provider,
      signInWithPopup() {
        window.syntheticSignIns.push({ active: navigator.userActivation.isActive, mode: window.syntheticSignInMode });
        if (window.syntheticSignInMode === 'blocked') return Promise.reject(Object.assign(new Error('Synthetic popup blocked'), { code: 'auth/popup-blocked' }));
        if (window.syntheticSignInMode === 'pending') return new Promise(() => {});
        return Promise.resolve({ user: { uid: 'fictional-test' } });
      }
    };
    window.syntheticFirebaseSdk = sdk;
    ttFirebaseSdkModules = sdk;
  }, mode);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const root = await openWelcome(browser, '/?mobile=1#phone');
    try {
      const { page, errors } = root;
      assert.equal(new URL(page.url()).pathname.endsWith('/TeachToday.html'), true);
      assert.equal(new URL(page.url()).searchParams.get('mobile'), '1');
      assert.equal(new URL(page.url()).hash, '#phone');
      const login = page.locator('#ttLoginScreen');
      assert.equal(await page.evaluate(() => +getComputedStyle(document.querySelector('#ttLoginScreen')).zIndex > +getComputedStyle(document.querySelector('#ttAttendanceReminder')).zIndex), true);
      await installFakeAuth(page, 'blocked');
      await page.locator('#ttLoginSignIn').tap();
      await page.locator('#ttLoginStatus').filter({ hasText: 'window was blocked' }).waitFor();
      assert.equal(await login.evaluate(el => el.classList.contains('tt-hidden')), false);
      assert.equal(await page.evaluate(() => localStorage.getItem('teachToday.loginDone')), null);
      assert.deepEqual(await page.evaluate(() => window.syntheticSignIns), [{ active: true, mode: 'blocked' }]);
      await page.evaluate(() => window.syntheticSignInMode = 'success');
      await page.locator('#ttLoginSignIn').tap();
      await page.locator('#ttLoginScreen.tt-hidden').waitFor({ state: 'attached' });
      assert.equal(await page.evaluate(() => localStorage.getItem('teachToday.loginDone')), '1');
      assert.equal(await page.evaluate(() => window.syntheticSignIns.length), 2);
      assert.deepEqual(errors, []);
    } finally {
      await root.context.close();
    }

    const direct = await openWelcome(browser, '/TeachToday.html');
    try {
      const { page, errors } = direct;
      await installFakeAuth(page, 'success');
      await page.evaluate(() => {
        ttFirebaseSdkModules = null;
        ttFirebaseSdk = async () => (ttFirebaseSdkModules = window.syntheticFirebaseSdk);
        ttInitFirebaseSync = async () => {};
      });
      await page.locator('#ttLoginSignIn').tap();
      await page.locator('#ttLoginStatus').filter({ hasText: 'Tap Sign in with Google again' }).waitFor();
      assert.equal(await page.evaluate(() => window.syntheticSignIns.length), 0);
      await page.locator('#ttLoginSignIn').tap();
      await page.locator('#ttLoginScreen.tt-hidden').waitFor({ state: 'attached' });
      assert.deepEqual(await page.evaluate(() => window.syntheticSignIns), [{ active: true, mode: 'success' }]);
      assert.deepEqual(errors, []);
    } finally {
      await direct.context.close();
    }

    const offline = await openWelcome(browser, '/index.html');
    try {
      const { page, errors } = offline;
      await installFakeAuth(page, 'pending');
      await page.locator('#ttLoginSignIn').tap();
      assert.equal(await page.locator('#ttLoginSignIn').isDisabled(), true);
      await page.locator('#ttLoginContinue').tap();
      await page.locator('#ttLoginScreen.tt-hidden').waitFor({ state: 'attached' });
      assert.equal(await page.evaluate(() => localStorage.getItem('teachToday.loginDone')), '1');
      assert.deepEqual(errors, []);
    } finally {
      await offline.context.close();
    }
    console.log('iPhone-size root, direct sign-in retry, and offline-continue checks passed.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
