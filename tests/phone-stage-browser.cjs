/* Browser layout and navigation only. Fresh demo data, no live authentication or saves. */
const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.TT_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.TT_TEST_BASE_URL || "http://127.0.0.1:18879/");

async function checkLayout(page, width) {
  await page.setViewportSize({ width, height: width === 844 ? 390 : width < 600 ? 650 : 1024 });
  const layout = await page.evaluate(() => {
    const rectangles = selector => document.querySelector(selector).getBoundingClientRect();
    const fitting = [
      "#ttHomeDataPanels", "#ttDataPanel", "#ttSources", ".planner-section-row",
      ".planner-picker", ".planner-chip-row", ".s8-real-slot", ".planner-preview-paper"
    ];
    return {
      width: document.documentElement.scrollWidth,
      clipped: [...document.querySelectorAll(fitting.join(","))]
        .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
        .map(el => el.id || el.className),
      room: !rectangles("#ttAttendanceReminder").width ||
        rectangles(".phone-home-links a[href='#ttSources']").right <= rectangles("#ttAttendanceReminder").left,
      shortcuts: rectangles(".phone-home-links").width > 0
    };
  });
  assert.equal(layout.width, width);
  assert.deepEqual(layout.clipped, [], "clipped controls at " + width);
  assert.equal(layout.shortcuts, width <= 600);
  assert.ok(layout.room, "attendance overlaps shortcuts at " + width);
}

async function openViewer(page, selector) {
  const [viewer] = await Promise.all([
    page.context().waitForEvent("page"), page.locator(selector).tap()
  ]);
  await viewer.locator("#backup-file").waitFor({ state: "attached" });
  assert.equal(new URL(viewer.url()).pathname, new URL("BackupView.html", base).pathname);
  assert.ok(await viewer.evaluate(() => !window.opener));
  await viewer.close();
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], reducedMotion: "reduce", serviceWorkers: "block" });
    await context.route("**/*", route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem("teachToday.tourDone", "1"));
    await page.goto(new URL("TeachToday.html", base).href);
    await page.waitForFunction(() => typeof ttRenderHomeScreen === "function" &&
      [...document.scripts].some(script => script.src.includes("onboarding.js")));
    await openViewer(page, ".login-stage-copy a");
    assert.equal(await page.evaluate(() => localStorage.getItem("teachToday.loginDone")), null);
    await page.locator("#ttLoginContinue").tap();
    await page.locator("#ttLoginScreen.tt-hidden").waitFor({ state: "attached" });
    await openViewer(page, ".home-stage-copy a");
    await page.locator("[data-home-group]").first().tap();
    await page.locator(".planner-picker").first().waitFor();
    const before = await page.evaluate(() => JSON.stringify(appState));
    for (const width of [320, 360, 375, 390, 430, 600, 768, 820, 844, 1024, 1366, 390]) await checkLayout(page, width);
    await page.locator(".phone-home-links a:visible").filter({ hasText: "Planner" }).tap();
    await page.waitForFunction(() => Math.abs(document.querySelector("#ttSources").getBoundingClientRect().top) < 5);
    await page.locator(".phone-preview-link").tap();
    await page.waitForFunction(() => document.querySelector("#ttPlannerOpen").getBoundingClientRect().bottom < innerHeight - 68);
    await page.locator(".phone-home-links a[href='#ttHomeScreen']").tap();
    await page.waitForFunction(() => scrollY < 5);
    assert.equal(await page.evaluate(() => JSON.stringify(appState)), before);
    // A draft choice must survive responsive reflow. Do not start or save the plan.
    const choices = page.locator('[data-picker="section2Review"] .planner-chip-row button');
    const index = await choices.evaluateAll(buttons => buttons.findIndex(button => !button.classList.contains("selected")));
    assert.ok(index >= 0);
    const choice = choices.nth(index);
    await choice.tap();
    const value = await choice.getAttribute("data-value");
    await checkLayout(page, 320);
    await checkLayout(page, 844);
    await checkLayout(page, 390);
    assert.ok(await choice.evaluate((button, expected) =>
      button.dataset.value === expected && button.classList.contains("selected"), value));
    await page.locator("#ttHomeTurtle").tap();
    await page.locator("#ttHomeDataToggle").tap();
    await page.locator("#ttDataPanel").waitFor();
    for (const width of [320, 390, 430]) await checkLayout(page, width);
    await page.locator("#ttDataClose").tap();
    await page.locator("#ttHomeTurtle").tap();
    await page.locator("#ttHomeSavedToggle").tap();
    await page.locator("#ttSavedPanel").waitFor();
    await checkLayout(page, 320);
    await page.setViewportSize({ width: 820, height: 1080 });
    await page.evaluate(() => { document.documentElement.dataset.teachTodayNative = "ipad"; });
    assert.equal(await page.locator(".browser-stage-copy:visible").count(), 0);
    assert.deepEqual(errors, []);
    console.log("Phone shortcuts, read-only entry, planner, Records and tablet layout passed.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message.slice(0, 300)); process.exitCode = 1; });
