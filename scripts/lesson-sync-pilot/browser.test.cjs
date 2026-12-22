"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const { once } = require("node:events");
const { test } = require("node:test");
const { chromium, devices } = require(process.env.TT_PLAYWRIGHT_MODULE || "playwright");
const { openDemoService } = require("./service.cjs");
const { signIn } = require("./fictional-auth.cjs");

function browserModule(path, resolve) {
  const source = readFileSync(require.resolve(path), "utf8");
  return `(function (require) { const module = { exports: {} };\n${source}\nreturn module.exports; })(${resolve})`;
}

const browserSource = `(() => {
  const safety = ${browserModule("../../sync-safety.js", "undefined")};
  const model = ${browserModule("../lesson-sync-center-model.cjs", "() => safety")};
  window.demoOutbox = ${browserModule("./outbox.cjs", `path => path.includes("sync-safety") ? safety : model`)};
})();`;

async function openDevice(browser, origin, size, deviceId, session) {
  const context = await browser.newContext({ ...devices[size], serviceWorkers: "block" });
  try {
    await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await context.addInitScript({ content: browserSource });
    const page = await context.newPage();
    await page.exposeFunction("demoRegister", request => session.register(request));
    await page.exposeFunction("demoAppend", request => session.append(request));
    const loadOutbox = () => page.evaluate(async ({ ownerId, deviceId }) => {
      window.localOutbox = await window.demoOutbox.openOutbox(indexedDB, { ownerId, deviceId });
      window.demoTransport = { ownerId, register: window.demoRegister, append: window.demoAppend };
    }, { ownerId: session.ownerId, deviceId });
    await page.goto(origin);
    await loadOutbox();
    return { context, page, loadOutbox };
  } catch (error) {
    await context.close();
    throw error;
  }
}

test("phone and iPad browser contexts persist and hand off fictional changes through the demo service", { timeout: 60000 }, async t => {
  const service = openDemoService();
  t.after(() => service.close());
  const { token } = await signIn("browser-teacher");
  const session = await service.connect(token);
  const server = createServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end("<!doctype html><meta name=viewport content='width=device-width'><title>Fictional Lesson Sync Pilot</title>");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  t.after(() => browser.close());
  const phone = await openDevice(browser, origin, "iPhone 13", "iphone", session);
  const tablet = await openDevice(browser, origin, "iPad (gen 7)", "ipad", session);

  await phone.context.setOffline(true);
  const phoneLesson = await phone.page.evaluate(async () => {
    const request = { lessonId: "emergency", deviceId: "iphone", schoolYearId: "fictional-year", groupId: "fictional-group", scheduledDate: "2026-12-22" };
    await window.localOutbox.enqueue("registration", request);
    await window.localOutbox.enqueue("change", { changeId: "f-phone-chart", lessonId: request.lessonId, deviceId: "iphone", recordId: "chart", baseChangeId: null, value: { correct: 8, said: "ă" } });
    return (await window.localOutbox.entries()).map(entry => [entry.id, entry.receipt]);
  });
  assert.deepEqual(phoneLesson, [["emergency", null], ["f-phone-chart", null]]);
  assert.equal(await session.read("emergency"), null);

  await phone.context.setOffline(false);
  await phone.page.reload();
  await phone.loadOutbox();
  assert.deepEqual(await phone.page.evaluate(async () => (await window.localOutbox.entries()).map(entry => [entry.id, entry.receipt])), phoneLesson);

  await tablet.page.evaluate(async () => {
    const request = { lessonId: "classroom", deviceId: "ipad", schoolYearId: "fictional-year", groupId: "fictional-group", scheduledDate: "2026-12-22" };
    await window.localOutbox.enqueue("registration", request);
    await window.localOutbox.enqueue("change", { changeId: "f-tablet-chart", lessonId: request.lessonId, deviceId: "ipad", recordId: "chart", baseChangeId: null, value: { correct: 11, said: "ā" } });
  });
  await Promise.all([tablet, phone].map(device => device.page.evaluate(() => window.localOutbox.drain(window.demoTransport))));
  const [classroom, emergency] = await Promise.all([session.read("classroom"), session.read("emergency")]);
  assert.deepEqual([classroom.registration.lessonNumbers[0].number, emergency.registration.lessonNumbers[0].number].sort(), [1, 2]);
  assert.deepEqual(classroom.records[0].value, { correct: 11, said: "ā" });
  assert.deepEqual(emergency.records[0].value, { correct: 8, said: "ă" });
  assert.equal(await tablet.page.evaluate(async () => (await window.localOutbox.entries()).length), 2);
  assert.equal(await phone.page.evaluate(async () => (await window.localOutbox.entries()).every(entry => Boolean(entry.receipt))), true);
});
