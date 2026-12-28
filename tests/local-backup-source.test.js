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

function historyFixture(values = new Map(), files = []) {
  const failures = new Set();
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
      ttNativeBackupTail: null, ttDriveBackupTail: null,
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
    assert.deepEqual(calls.sort(), enabled ? ["drive","native"] : ["native"]);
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

test("restart drains the original receipt including both anchors before indexing a correction", async () => {
  const f = historyFixture();
  f.failures.add("Recovery Index");
  await assert.rejects(f.save(13), /Recovery index/);
  const after = historyFixture(new Map(f.values), f.files);
  await after.save(15);
  const entries = after.inFolder("Recovery Index").map(item => JSON.parse(item.data));
  assert.deepEqual(entries.map(entry => entry.verified.map(v => v.id)), [["1","2","3"],["5"]]);
  for (const entry of entries) for (const copy of entry.verified) {
    assert.equal(entry.sha256, require("node:crypto").createHash("sha256").update(after.files[copy.id - 1].data).digest("hex"));
  }
});

test("receipt-only retry after restart does not upload the snapshot again", async () => {
  const f = historyFixture();
  f.failures.add("Recovery Index");
  await assert.rejects(f.save(13));
  const after = historyFixture(new Map(f.values), f.files);
  await after.save(13);
  assert.equal(after.inFolder("Daily").length, 1);
  assert.equal(after.inFolder("Recovery Index").length, 1);
});

test("a stalled Drive job cannot hold the Stage flush or ordered native queue", async () => {
  let release, score = 13;
  const stalled = new Promise(resolve => { release = resolve; });
  const copies = [];
  const context = vm.createContext({
    setTimeout, clearTimeout, ttStageBackupTimer: null, ttStageBackupPending: false, ttStageBackupInFlight: null,
    ttNativeBackupTail: null, ttDriveBackupTail: null,
    ttStageLocalOnlyMode: () => true, ttIsNativeIpadShell: () => true,
    ttIndependentBackupEnabledKey: "enabled", ttLocalBackupSignature: () => String(score),
    localStorage: { getItem: key => key === "enabled" ? "true" : null, setItem() {} },
    ttSetIndependentBackupStatus: () => {}, ttBackupSummaryText: () => "", formatDateTime: () => "",
    ttLocalBackupArtifact: () => ({ exportedAt: new Date().toISOString(), score }),
    ttBackupDateKey: () => "day", ttBackupWeekKey: () => "week", ttSha256Hex: async () => "digest",
    ttSaveIndependentNativeBackup: async data => { copies.push(JSON.parse(data).score); return {}; },
    ttEnsureDrivePermission: async () => true, ttSaveIndependentDriveBackup: () => stalled
  });
  vm.runInContext(functionBody("ttBackupCurrentStageState","ttSetNativeProjectionMode") +
    functionBody("ttQueueStageNativeBackup","ttFirebaseDeviceId") +
    source.slice(source.indexOf("async function ttEnsureIndependentBackups("), source.indexOf("async function ttRunIndependentBackup(")), context);
  const save = nativeOnly => context.ttQueueStageNativeBackup({ immediate: true, force: true, nativeOnly });
  const first = save(false);
  await new Promise(resolve => setImmediate(resolve));
  score = 15;
  const second = save(true);
  await new Promise(resolve => setImmediate(resolve));
  try { assert.deepEqual(copies, [13, 15]); }
  finally { release(); await Promise.all([first, second]); }
});

function delayedStatusFixture(failNative, failDrive = false) {
  const state = new Map([
    ["enabled", "true"], ["teachToday.lastIndependentBackupAt", "previous-time"],
    ["teachToday.lastIndependentBackupSha256", "previous-digest"]
  ]);
  let release, score = 13, displayed, clock = 0;
  const stalled = new Promise(resolve => { release = resolve; });
  const toasts = [];
  const context = vm.createContext({
    Date: class extends Date { constructor(value) { super(value ?? 1700000000000 + (++clock * 1000)); } },
    ttNativeBackupTail: null, ttDriveBackupTail: null, ttIsNativeIpadShell: () => true,
    ttIndependentBackupEnabledKey: "enabled", ttIndependentBackupStatusKey: "status",
    localStorage: { getItem: key => state.get(key) ?? null, setItem: (key, value) => state.set(key, String(value)) },
    ttRenderDataCenter: () => { displayed = state.get("status"); },
    ttShowBackupToast: (message, kind) => toasts.push({ message, kind }),
    ttBackupSummaryText: summary => "Score " + summary.score,
    formatDateTime: date => date.toISOString(),
    ttLocalBackupArtifact: () => ({ exportedAt: new Date().toISOString(), evidenceSummary: { score } }),
    ttLocalBackupSignature: artifact => String(artifact.evidenceSummary.score),
    ttBackupDateKey: () => "day", ttBackupWeekKey: () => "week",
    ttSha256Hex: async data => "digest-" + JSON.parse(data).evidenceSummary.score,
    ttSaveIndependentNativeBackup: async (_, digest, names, revision) => {
      if (failNative && revision === "15") throw new Error("Low iPad space");
      return { dailyPath: revision + ".json" };
    },
    ttEnsureDrivePermission: async () => true, ttFriendlyDriveError: error => error.message,
    ttSaveIndependentDriveBackup: async () => { await stalled; if (failDrive) throw new Error("offline"); }
  });
  vm.runInContext(functionBody("ttSetIndependentBackupStatus","ttBackupEvidenceSummary") +
    source.slice(source.indexOf("async function ttEnsureIndependentBackups("),
      source.indexOf("async function ttRunIndependentBackup(")), context);
  return {
    save(value, nativeOnly) {
      score = value;
      return context.ttEnsureIndependentBackups(null, { force:true, manual:true, nativeOnly });
    },
    release, state,
    result: () => ({ displayed, digest: state.get("teachToday.lastIndependentBackupSha256"),
      time: state.get("teachToday.lastIndependentBackupAt"), toasts: [...toasts] })
  };
}

for (const fail of [true, false]) {
  test("late Drive 13 cannot replace " + (fail ? "native 15 low-space warning" : "native 15 success"), async () => {
    const f = delayedStatusFixture(fail);
    const older = f.save(13, false);
    await new Promise(resolve => setImmediate(resolve));
    await f.save(15, true);
    const latest = f.result();
    assert.match(latest.displayed, fail ? /Low iPad space/ : /Score 15/);
    assert.equal(latest.digest, fail ? "previous-digest" : "digest-15");
    assert.equal(latest.time === "previous-time", fail);
    f.release();
    await older;
    assert.deepEqual(f.result(), latest);
    assert.doesNotMatch(f.result().displayed, /Score 13|verified in iPad Files and Google Drive/);
  });
}

test("delayed Drive failure remains separate from the newer iPad success", async () => {
  const f = delayedStatusFixture(false, true);
  const older = f.save(13, false);
  await new Promise(resolve => setImmediate(resolve));
  await f.save(15, true);
  const latest = f.result();
  f.release();
  await older;
  assert.deepEqual(f.result(), latest);
  const drive = JSON.parse(f.state.get("teachToday.backupOutcome.drive"));
  const native = JSON.parse(f.state.get("teachToday.backupOutcome.native"));
  assert.deepEqual([drive.revisionId, drive.failed, native.revisionId, native.failed], ["13", true, "15", false]);
});

test("dashboard dates storage measurements and keeps each failed destination visible", () => {
  const nodes = new Map();
  function element() {
    return { children: [], append(...items) { this.children.push(...items); }, replaceChildren() { this.children = []; } };
  }
  const ttById = id => {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  };
  const status = new Map();
  const context = vm.createContext({
    ttById, appState: {}, formatDateTime: () => "test time",
    localStorage: { getItem: key => status.get(key) || null },
    document: { createElement: element, documentElement: { dataset: { stageHistory: "1" } } }
  });
  vm.runInContext(functionBody("ttRenderBackupHealth", "ttRenderDataCenter"), context);
  const display = () => {
    context.ttRenderBackupHealth();
    return Object.fromEntries(ttById("ttBackupDestinations").children.map(tile =>
      [tile.children[1].textContent, tile.children[0].textContent]));
  };
  assert.equal(display()["Storage measured"], "Date unavailable");
  assert.equal(display()["Free at measurement"], "Not measured");
  const checked = "2025-04-15T15:20:00.000Z";
  status.set("teachToday.nativeHistoryUsage", JSON.stringify({ checked, free: 600 * 1048576 }));
  for (const destination of ["native", "drive"]) {
    status.set("teachToday.backupOutcome." + destination, JSON.stringify({ failed: true, exportedAt: checked }));
  }
  assert.equal(display()["Storage measured"], new Date(checked).toLocaleString(undefined, {
    year:"numeric", month:"short", day:"numeric", hour:"numeric", minute:"2-digit"
  }));
  assert.match(ttById("ttHistoryNote").textContent, /iPad Files backup failed.*Drive backup failed.*Low space/);
  status.set("teachToday.backupOutcome.drive", JSON.stringify({ failed:false }));
  display();
  assert.doesNotMatch(ttById("ttHistoryNote").textContent, /Drive backup failed/);
  assert.match(ttById("ttHistoryNote").textContent, /iPad Files backup failed/);
});
