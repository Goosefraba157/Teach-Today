"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { chromium, devices } = require(process.env.TT_PLAYWRIGHT_MODULE || "playwright");
const { openDemoService } = require("./service.cjs");
const { signIn } = require("./fictional-auth.cjs");
const { browserSource } = require("./browser-outbox-source.cjs");
const { sha256, lessonEvidenceFromCheckpoint } = require("./checkpoint-evidence.cjs");

const base = new URL(process.env.TT_TEST_BASE_URL || "http://127.0.0.1:18879");
if (base.hostname !== "127.0.0.1" || base.protocol !== "http:") throw new Error("The V1 sync fixture requires a loopback-only app server");
const groupId = "fictional-sync-group";
const date = "2026-12-22";
const words = ["struck", "wishes", "scolds", "phobic", "pocket-size", "grant", "twist", "splash", "sprint", "drish", "crent", "plimpt", "scret", "grish", "vish",
  "strack", "clisp", "thrent", "prusht", "brent", "splent", "wush", "grift", "klint", "blick", "trap", "path", "step", "curl", "flag"];

async function openClassroom(browser, deviceId, session) {
  const native = deviceId === "ipad";
  const context = await browser.newContext({ ...devices[native ? "iPad (gen 7)" : "iPhone 13"], serviceWorkers: "block" });
  try {
    await context.route("**/*", route => {
      const request = route.request();
      return new URL(request.url()).origin === base.origin && !["media", "font"].includes(request.resourceType()) ? route.continue() : route.abort();
    });
    await context.addInitScript({ content: browserSource });
    await context.addInitScript(useNative => {
      localStorage.setItem("teachToday.tourDone", "1");
      localStorage.setItem("teachToday.loginDone", "1");
      window.syntheticNativeBackups = [];
      if (!useNative) return;
      window.webkit = { messageHandlers: {
        teachTodayProjectionMode: { postMessage() {} }, teachTodayStage: { postMessage() {} },
        teachTodayBackup: { async postMessage(message) {
          const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(message.content));
          const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
          const ok = sha256 === message.sha256;
          if (ok) window.syntheticNativeBackups.push(message);
          window.dispatchEvent(new CustomEvent("teachTodayNativeBackupResult", { detail: { requestId: message.requestId, ok } }));
        } }
      } };
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.dataset.teachTodayNative = "ipad";
        document.documentElement.dataset.teachTodayNativeBackup = "1";
      });
    }, native);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.exposeFunction("demoRegister", request => session.register(request));
    await page.exposeFunction("demoAppend", request => session.append(request));
    await page.exposeFunction("demoReadLesson", id => session.read(id));
    await page.goto(new URL(native ? "TeachToday.html?stage=1&native=ipad" : "TeachToday.html", base).href, { waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForFunction(() => typeof ttSetupChart === "function" && typeof ttRender === "function");
    await page.locator("#ttLoginScreen.tt-hidden").waitFor({ state: "attached" });
    await page.evaluate(async ({ groupId, deviceId, date, words, native, ownerId }) => {
      const group = ttActiveGroup();
      group.id = groupId;
      group.name = "Fictional Sync Classroom";
      group.isDemoGroup = true;
      group.students = ["Demo Sync A."];
      group.studentIds = { "Demo Sync A.": "fictional-sync-student" };
      group.activeStudent = "Demo Sync A.";
      group.substep = "2.5";
      group.history = [];
      group.chartResults = [];
      group.encodingObservations = [];
      group.dictationMisses = [];
      group.activeLessonPlanId = "";
      group.lessonSerial = 0;
      appState.groups = [group];
      appState.selectedGroupId = groupId;
      appState.rosterStudents = [{ studentId: "fictional-sync-student", name: "Demo Sync A.", displayName: "Demo Sync A.", isDemoStudent: true, status: "active" }];
      appState.attendanceSessions = {};
      appState.attendanceRecords = {};
      appState.masterRecords = [{ id: `${deviceId}-fictional-legacy`, student: "Demo Sync A.", studentId: "fictional-sync-student", groupId, lessonId: "prior-fictional-lesson", date: "2026-10-01T12:00:00.000Z", correct: 12, total: 15, chartHalf: "top", wordRecords: [] }];
      document.querySelector(".teach-flow").hidden = false;
      document.querySelector("#ttHomeScreen").hidden = true;
      document.body.classList.remove("home-mode");
      ttLesson = ttBuildLesson();
      ttLesson.scheduledDate = date;
      ttLesson.lessonStartDate = date;
      ttSaveCurrentLesson({ render: false, starting: true, persist: false, reason: "Fictional sync pilot" });
      window.sourcePlanId = ttCurrentPlan().id;
      ttExactChartingWords = () => words;
      ttRender();
      ttSection4ExitOverride = true;
      await ttTogglePresentation(true, { fullscreen: false });
      await saveState();
      if (native && localStorage.getItem("teachToday.stageIndexedDbActive.v1") !== "true") {
        await TeachTodayStageStorage.migrate(appState, localStorage.getItem("dyslexiaInstructionEngine.v2"));
      }
      window.localOutbox = await window.demoOutbox.openOutbox(indexedDB, { ownerId, deviceId });
      window.demoTransport = { ownerId, register: window.demoRegister, append: window.demoAppend };
      ttOpenAttendanceSessionModal(date);
    }, { groupId, deviceId, date, words, native, ownerId: session.ownerId });
    return { context, page, errors, native, deviceId };
  } catch (error) { await context.close(); throw error; }
}

async function saveTeachingEvidence(device) {
  const { page, deviceId, native } = device;
  const note = `Fictional ${deviceId} attendance`;
  const said = native ? "străk" : "strāk";
  await page.locator("[data-attendance-all]").click();
  await page.locator("#ttAttendanceSessionNote").fill(note);
  await page.locator("[data-attendance-confirm]").click();
  await page.waitForFunction(({ groupId, date }) => appState.attendanceSessions?.[groupId]?.[date]?.status === "confirmed", { groupId, date });
  const section = page.locator("#section4");
  await section.locator('.half-toggle[data-half="top"]').tap();
  await section.locator('.chart-cell[data-word="struck"] .score-one').tap();
  await section.locator('.chart-cell[data-word="struck"] .said-input').fill(said);
  await section.locator(".live-notes").fill(`Fictional ${deviceId} chart`);
  await section.locator(".save-live-record").tap();
  await page.waitForFunction(said => appState.masterRecords.some(record => record.wordRecords?.some(word => word.said === said)), said);
  await page.evaluate(async deviceId => {
    const { persistence } = ttSaveEncodingObservation("Demo Sync A.", "section8", "5 real words", "encoding miss", "wishes", {
      returnPersistence: true,
      spellingDetails: { version: 1, targetLetters: "wishes", baseMiss: true, parts: [{ start: 1, end: 2, expected: "i", written: deviceId === "ipad" ? "e" : "a" }] }
    });
    await persistence;
    await saveState();
    await TeachTodayStageStorage.flush();
  }, deviceId);

  return page.evaluate(async native => {
    if (native) {
      await ttEnsureIndependentBackups(null, { force: true, nativeOnly: true, requireNative: true });
      const { content, sha256 } = window.syntheticNativeBackups.at(-1);
      return { content, sha256, planId: window.sourcePlanId };
    }
    const content = JSON.stringify(ttLocalBackupArtifact());
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
    const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    return { content, sha256, planId: window.sourcePlanId };
  }, native);
}

test("V1 checkpoint slice preserves two actual fictional lesson saves and delivers a read-only copy", { timeout: 180000 }, async t => {
  const service = openDemoService();
  t.after(() => service.close());
  const auth = await signIn("v1-sync-fixture");
  const [ipadSession, phoneSession] = await Promise.all([service.connect(auth.token), service.connect(auth.token)]);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  t.after(() => browser.close());
  const ipad = await openClassroom(browser, "ipad", ipadSession);
  const iphone = await openClassroom(browser, "iphone", phoneSession);
  const [tabletBackup, phoneBackup] = await Promise.all([saveTeachingEvidence(ipad), saveTeachingEvidence(iphone)]);
  const [tabletLessonId, phoneLessonId] = [randomUUID(), randomUUID()];
  const inputs = [[ipad, tabletBackup, tabletLessonId], [iphone, phoneBackup, phoneLessonId]];
  const packets = inputs.map(([device, checkpoint, lessonId]) => {
    const options = { groupId, planId: checkpoint.planId, lessonId, deviceId: device.deviceId };
    assert.throws(() => lessonEvidenceFromCheckpoint({ ...checkpoint, content: `${checkpoint.content} ` }, options), /did not verify/);
    assert.equal(sha256(checkpoint.content), checkpoint.sha256);
    const packet = lessonEvidenceFromCheckpoint(checkpoint, options);
    assert.deepEqual(packet.changes.map(change => change.value.kind).sort(), ["attendance", "chart", "chart-summary", "encoding", "plan"]);
    const encoding = JSON.parse(packet.changes.find(change => change.value.kind === "encoding").value.json);
    assert.equal(encoding.spellingDetails.parts[0].written, device.native ? "e" : "a");
    return packet;
  });
  await Promise.all(inputs.map(([device], index) => device.page.evaluate(async packet => {
    await window.localOutbox.enqueue("registration", packet.registration);
    for (const change of packet.changes) await window.localOutbox.enqueue("change", change);
    await window.localOutbox.drain(window.demoTransport);
  }, packets[index])));

  const [tabletSnapshot, phoneSnapshot] = await Promise.all([
    iphone.page.evaluate(id => window.demoReadLesson(id), tabletLessonId), ipad.page.evaluate(id => window.demoReadLesson(id), phoneLessonId)
  ]);
  const numbers = [tabletSnapshot, phoneSnapshot].map(lesson => lesson.registration.lessonNumbers[0].number).sort();
  assert.deepEqual(numbers, [1, 2]);
  for (const [index, snapshot] of [tabletSnapshot, phoneSnapshot].entries()) {
    const [device, checkpoint] = inputs[index];
    const packet = packets[index];
    assert.deepEqual(snapshot.records.map(record => record.value).sort((a, b) => a.kind.localeCompare(b.kind)), packet.changes.map(record => record.value).sort((a, b) => a.kind.localeCompare(b.kind)));
    assert.equal(snapshot.latestVersion, packet.changes.length);
    const local = await device.page.evaluate(() => ({ planId: ttCurrentPlan().id, master: JSON.stringify(appState.masterRecords), history: ttActiveGroup().history.length }));
    assert.equal(local.planId, checkpoint.planId);
    assert.equal(local.history, 1);
    assert.equal(local.master, JSON.stringify(JSON.parse(checkpoint.content).appState.masterRecords));
    if (device.native) {
      // An automatic same-device backup may finish later with a newer export
      // timestamp. The bridge must still retain the verified input bytes, and
      // the later backup must have the same actual student evidence.
      const backups = await device.page.evaluate(hash => ({
        original: window.syntheticNativeBackups.find(item => item.sha256 === hash)?.content || "",
        latestRecords: JSON.stringify(JSON.parse(window.syntheticNativeBackups.at(-1).content).appState.masterRecords)
      }), checkpoint.sha256);
      assert.equal(sha256(backups.original), checkpoint.sha256);
      assert.equal(backups.latestRecords, local.master);
    }
    assert.deepEqual(device.errors, []);
  }

  // Reopen the actual V1 pages and compare stable evidence with the protected
  // input snapshots. Reading the remote lesson never installed it locally.
  for (const [device, checkpoint] of inputs) {
    const saved = JSON.parse(checkpoint.content).appState;
    const savedGroup = saved.groups.find(group => group.id === groupId);
    await device.page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await device.page.waitForFunction(() => typeof ttSetupChart === "function");
    const reopened = await device.page.evaluate(groupId => ({
      masterRecords: appState.masterRecords,
      historyIds: appState.groups.find(group => group.id === groupId).history.map(plan => plan.id),
      encoding: appState.groups.find(group => group.id === groupId).encodingObservations,
      attendance: appState.attendanceSessions[groupId]
    }), groupId);
    assert.deepEqual(reopened.masterRecords.filter(record => saved.masterRecords.some(original => original.id === record.id)), saved.masterRecords);
    assert.deepEqual(reopened.historyIds, [checkpoint.planId]);
    assert.deepEqual(reopened.encoding, savedGroup.encodingObservations);
    assert.deepEqual(reopened.attendance, saved.attendanceSessions[groupId]);
  }
});
