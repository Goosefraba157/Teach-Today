const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "teach-today.js"), "utf8");

function functionBody(name, nextName) {
  const start = source.indexOf(`function ${name}`);
  const end = source.indexOf(`function ${nextName}`, start + 1);
  assert.ok(start >= 0 && end > start, `could not isolate ${name}`);
  return source.slice(start, end);
}

test("daily backup snapshots current local state instead of reading Firebase", () => {
  const artifact = functionBody("ttLocalBackupArtifact", "ttLocalBackupSignature");
  const runBackup = functionBody("ttRunIndependentBackup", "ttRunNativeBackupNow");
  const stageBackup = functionBody("ttBackupCurrentStageState", "ttSetNativeProjectionMode");

  assert.match(artifact, /const localState = JSON\.parse\(JSON\.stringify\(appState\)\)/);
  assert.match(artifact, /type: "local-device-state"/);
  assert.match(artifact, /appState: localState/);
  assert.doesNotMatch(runBackup, /ttFirebaseReadEnvelope/);
  assert.doesNotMatch(stageBackup, /ttFirebasePayload\(/);
});

test("Google Drive backup is downloaded and hash-verified after upload", () => {
  const verify = functionBody("ttVerifyDriveBackup", "ttDriveCsv");
  const save = functionBody("ttSaveIndependentDriveBackup", "ttNativeBackupAvailable");

  assert.match(verify, /\?alt=media/);
  assert.match(verify, /ttSha256Hex/);
  assert.match(verify, /content hash differs/);
  assert.match(save, /ttVerifyDriveBackup\(file, digest, name\)/);
  assert.doesNotMatch(save, /ttDriveUpsertBackup/);
});

test("a verified native checkpoint resolves even if its diagnostic markers cannot be stored", async () => {
  const events = new EventTarget();
  events.webkit = { messageHandlers: { teachTodayBackup: {
    postMessage(message) {
      queueMicrotask(() => events.dispatchEvent(new CustomEvent("teachTodayNativeBackupResult", {
        detail: { requestId: message.requestId, ok: true }
      })));
    }
  } } };
  const names = { daily: "teach-today-daily-2026-12-16.json", weekly: "teach-today-weekly-2026-12-14.json" };
  const context = vm.createContext({
    window: events, crypto: { randomUUID: () => "test-request" }, setTimeout, clearTimeout,
    ttNativeBackupAvailable: () => true,
    localStorage: { setItem() { throw new DOMException("Full", "QuotaExceededError"); } }
  });
  vm.runInContext(functionBody("ttSaveIndependentNativeBackup", "ttEnsureIndependentBackups").replace(/async\s*$/, ""), context);
  const result = await context.ttSaveIndependentNativeBackup("synthetic", "digest", names, "test-revision");
  assert.equal(result.ok, true);
});

function historyFixture() {
  const values = new Map(), files = [], failures = new Set();
  const sha = async data => require("node:crypto").createHash("sha256").update(data).digest("hex");
  const context = vm.createContext({
    Blob, crypto: require("node:crypto"), ttSha256Hex: sha,
    ttIndependentDriveFolderName: "Test", ttFriendlyDriveError: error => error.message,
    localStorage: { setItem: (key, value) => values.set(key, value), getItem: key => values.get(key) },
    ttDriveNamedFolder: async name => name,
    ttDriveUploadMultipart: async (metadata, blob, id) => {
      assert.equal(id, undefined);
      const folder = metadata.parents[0];
      if (failures.has(folder)) throw new Error("offline");
      files.push({ folder, name: metadata.name, data: await blob.text() });
      return { id: String(files.length) };
    },
    ttDriveHeaders: () => ({}),
    ttDriveFetch: async url => {
      const item = files[Number(url.split("/").pop().split("?")[0]) - 1];
      return { ok: true, text: async () => failures.has("corrupt-" + item.folder) ? "corrupt" : item.data };
    },
    ttSaveIndependentDriveReports: async () => {}
  });
  for (const [start, end] of [["ttVerifyDriveBackup", "ttDriveCsv"], ["ttSaveIndependentDriveBackup", "ttNativeBackupAvailable"]]) {
    vm.runInContext("async " + functionBody(start, end), context);
  }
  const save = async (score, day = "2026-12-28", week = "2026-12-28") => {
    const content = JSON.stringify({ version: 3, exportedAt: day + "T08:00:00Z",
      source: { mode: "stage-local" }, evidenceSummary: { masterRecords: 1 },
      appState: { masterRecords: [{ id:"fictional", correct:score }] } });
    return context.ttSaveIndependentDriveBackup(content, {
      daily: "teach-today-daily-" + day + ".json", weekly: "teach-today-weekly-" + week + ".json"
    }, String(score), await sha(content));
  };
  return { save, values, failures, files, inFolder: folder => files.filter(item => item.folder === folder) };
}

test("corrections append and independent weekly and monthly anchors survive", async () => {
  const f = historyFixture();
  await f.save(10);
  await f.save(12);
  await f.save(13, "2026-12-29");
  await f.save(14, "2027-01-01");
  await f.save(15, "2027-01-04", "2027-01-04");
  const scores = folder => f.inFolder(folder).map(item => JSON.parse(item.data).appState.masterRecords[0].correct);
  assert.deepEqual(scores("Daily"), [10,12,13,14,15]);
  assert.deepEqual(scores("Weekly"), [10,15]);
  assert.deepEqual(scores("Monthly"), [10,14]);
  assert.equal(new Set(f.files.map(item => item.name)).size, f.files.length);
  assert.equal(f.inFolder("Recovery Index").length, 5);
  for (const item of f.inFolder("Recovery Index")) {
    assert.doesNotMatch(item.data, /fictional|appState/);
    const entry = JSON.parse(item.data);
    for (const copy of entry.verified) {
      const stored = f.files[Number(copy.id) - 1];
      assert.equal(stored.name, copy.name);
      assert.equal(require("node:crypto").createHash("sha256").update(stored.data).digest("hex"), entry.sha256);
    }
  }
});

test("failed daily verification never marks Drive complete or blocks anchors", async () => {
  const f = historyFixture();
  f.failures.add("corrupt-Daily");
  await assert.rejects(f.save(1), /hash differs/);
  assert.equal(f.values.has("teachToday.lastIndependentDriveRevision"), false);
  assert.deepEqual(JSON.parse(f.inFolder("Recovery Index")[0].data).verified.map(v => v.folder), ["Weekly","Monthly"]);
  f.failures.clear();
  await f.save(2);
  assert.equal(f.inFolder("Weekly").length, 1);
  assert.equal(f.values.get("teachToday.lastIndependentDriveRevision"), "2");
});

test("archive and index failures stay retryable while verified daily history survives", async () => {
  const f = historyFixture();
  f.failures.add("Weekly");
  f.failures.add("Recovery Index");
  await assert.rejects(f.save(1), /Weekly.*Recovery index/);
  assert.equal(f.inFolder("Daily").length, 1);
  assert.equal(f.values.has("teachToday.lastIndependentDriveDate"), false);
  f.failures.clear();
  await f.save(2);
  assert.equal(f.inFolder("Daily").length, 2);
  assert.equal(f.inFolder("Weekly").length, 1);
  assert.equal(f.inFolder("Monthly").length, 1);
});

test("manual Stage backup requests every enabled destination", async () => {
  const context = vm.createContext({
    ttStageLocalOnlyMode: () => true, localStorage: { getItem: () => "true" },
    ttIndependentBackupEnabledKey: "enabled", ttSetIndependentBackupStatus: () => {},
    ttEnsureIndependentBackups: async (_, options) => {
      assert.equal(options.manual, true);
      assert.equal(options.force, true);
      assert.ok(!options.nativeOnly);
    }
  });
  vm.runInContext("async " + functionBody("ttRunNativeBackupNow","ttDriveCreateMetadata").replace(/async\s*$/, ""), context);
  await context.ttRunNativeBackupNow();
});

test("manual backup preserves native success when Drive fails and keeps Drive off when disabled", async () => {
  for (const enabled of [false, true]) {
    const calls = [], messages = [];
    const context = vm.createContext({
      ttIndependentBackupInFlight: null, ttIndependentBackupBusy: false,
      ttStageLocalOnlyMode: () => true, ttIsNativeIpadShell: () => true,
      ttIndependentBackupEnabledKey: "enabled", ttLocalBackupSignature: () => "one",
      localStorage: { getItem: key => key === "enabled" ? String(enabled) : null, setItem() {} },
      ttSetIndependentBackupStatus: (message, flags) => messages.push({message, flags}),
      ttLocalBackupArtifact: () => ({ exportedAt: new Date().toISOString() }),
      ttBackupDateKey: () => "day", ttBackupWeekKey: () => "week", ttSha256Hex: async () => "digest",
      ttBackupSummaryText: () => "fictional", formatDateTime: () => "today",
      ttSaveIndependentNativeBackup: async () => { calls.push("native"); return { dailyPath: "saved.json" }; },
      ttEnsureDrivePermission: async () => { calls.push("drive"); return false; },
      ttFriendlyDriveError: error => error.message
    });
    vm.runInContext(source.slice(source.indexOf("async function ttEnsureIndependentBackups("),
      source.indexOf("async function ttDriveCreateMetadata(")), context);
    await context.ttRunNativeBackupNow();
    assert.deepEqual(calls, enabled ? ["native","drive"] : ["native"]);
    assert.match(messages.at(-1).message, /saved.json/);
    if (enabled) assert.match(messages.at(-1).message, /needs attention.*Google Drive/);
    else assert.equal(messages.at(-1).flags.success, true);
  }
});

test("backup timers coalesce edits, bound continuous activity and do not loop while idle", () => {
  const timers = new Map();
  let saved, copies = 0, id = 0;
  const context = vm.createContext({
    window: { addEventListener: (name, fn) => { if (name === "teachTodayStateSaved") saved = fn; } },
    clearTimeout: key => timers.delete(key),
    setTimeout: (fn, ms) => { timers.set(++id, { fn, ms }); return id; },
    ttQueueStageNativeBackup: async () => { copies++; }
  });
  vm.runInContext(source.slice(source.indexOf("let idleTimer, deadlineTimer;"),
    source.indexOf("  setTimeout(() => ttQueueStageNativeBackup({ immediate: true }).catch(() => {}), 5000);")), context);
  saved();
  const deadline = [...timers.values()].find(timer => timer.ms === 900000);
  saved();
  assert.equal(timers.size, 2);
  assert.ok([...timers.values()].includes(deadline));
  deadline.fn();
  assert.equal(timers.size, 0);
  saved();
  [...timers.values()].find(timer => timer.ms === 60000).fn();
  assert.equal(copies, 2);
  assert.equal(timers.size, 0);
});
