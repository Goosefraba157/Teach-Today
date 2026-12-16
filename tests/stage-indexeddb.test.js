const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "stage-storage.js"), "utf8");

function makeIndexedDb() {
  const values = new Map();
  const faults = { writes: [], reads: [], opens: [] };
  const attempts = { writes: 0, reads: 0, opens: 0 };
  const db = {
    close() {},
    objectStoreNames: { contains: () => true },
    createObjectStore() {},
    transaction() {
      const transaction = {
        abort() { queueMicrotask(() => transaction.onabort?.()); },
        objectStore() {
          return {
            put(value, key) {
              attempts.writes++;
              queueMicrotask(() => {
                const error = faults.writes.shift();
                if (error === "stall") return;
                if (error === "lost-completion") {
                  values.set(key, structuredClone(value));
                  return;
                }
                if (error) {
                  transaction.error = error;
                  transaction.onabort?.();
                  return;
                }
                values.set(key, structuredClone(value));
                transaction.oncomplete?.();
              });
              return { result: key };
            },
            get(key) {
              attempts.reads++;
              const request = {};
              queueMicrotask(() => {
                const error = faults.reads.shift();
                if (error === "stall") return;
                if (error) {
                  transaction.error = error;
                  transaction.onabort?.();
                  return;
                }
                request.result = values.has(key) ? structuredClone(values.get(key)) : undefined;
                request.onsuccess?.();
                transaction.oncomplete?.();
              });
              return request;
            }
          };
        }
      };
      return transaction;
    }
  };
  return {
    values,
    faults,
    attempts,
    api: {
      open() {
        attempts.opens++;
        const request = {};
        queueMicrotask(() => {
          const error = faults.opens.shift();
          if (error) {
            request.error = error;
            request.onerror?.();
            return;
          }
          request.result = db;
          request.onsuccess?.();
        });
        return request;
      }
    }
  };
}

function context(options = {}) {
  const idb = makeIndexedDb();
  const local = new Map();
  const window = {
    webkit: { messageHandlers: { teachTodayProjectionMode: {} } },
    document: { documentElement: { dataset: options.nativeMarker ? { teachTodayNative: "ipad" } : {} } },
    dispatchEvent: options.dispatchEvent
  };
  const sandbox = vm.createContext({
    window,
    indexedDB: idb.api,
    localStorage: {
      getItem: (key) => local.get(key) ?? null,
      setItem: (key, value) => {
        options.checkLocalWrite?.(key);
        local.set(key, String(value));
      }
    },
    location: { search: options.search ?? "?native=ipad" },
    navigator: { storage: { estimate: options.estimate ?? (async () => ({ usage: 4_000_000, quota: 1_000_000_000 })) } },
    CustomEvent: class {
      constructor(type, { detail }) { Object.assign(this, { type, detail }); }
    },
    DOMException,
    URLSearchParams,
    JSON,
    Date,
    Map,
    Object,
    Array,
    Number,
    Math,
    Promise,
    structuredClone,
    queueMicrotask,
    setTimeout: options.setTimeout ?? setTimeout,
    clearTimeout
  });
  vm.runInContext(source, sandbox);
  return { ...idb, api: window.TeachTodayStageStorage, local };
}

function fixture(marker = "original") {
  return {
    groups: [{ id: "g1", history: [{ id: "p1", lessons: [{ id: "l1", marker, scriptText: "exact script" }] }], encodingObservations: [{ id: "o1" }], chartResults: [], dictationMisses: [] }],
    masterRecords: [{ id: "r1" }],
    attendanceSessions: { g1: { "2026-09-10": { status: "confirmed" } } }
  };
}

test("migration preserves a verified recovery copy before activating IndexedDB", async () => {
  const { api, local, values } = context();
  const state = fixture();
  const original = JSON.stringify(state);
  local.set("dyslexiaInstructionEngine.v2", original);
  const result = await api.migrate(state, original);
  assert.equal(local.get("teachToday.stageIndexedDbActive.v1"), "true");
  assert.equal(values.get("pre-indexeddb-localstorage").stateText, original);
  assert.equal(values.get("main").stateText, original);
  assert.deepEqual(result.summary, api.summary(state));
  const health = await api.health();
  assert.equal(health.verified, true);
  assert.equal(health.summary.lessons, 1);
  assert.equal(health.summary.masterRecords, 1);
  assert.equal(health.summary.attendanceSessions, 1);
});

test("serialized writes cannot let an older snapshot overtake a newer snapshot", async () => {
  const { api, local, values } = context();
  const initial = fixture();
  const original = JSON.stringify(initial);
  local.set("dyslexiaInstructionEngine.v2", original);
  await api.migrate(initial, original);
  const first = fixture("first");
  const latest = fixture("latest");
  const writes = [api.save(first), api.save(latest)];
  await Promise.all(writes);
  await api.flush();
  assert.deepEqual(JSON.parse(values.get("main").stateText), latest);
  assert.equal(values.get("pre-indexeddb-localstorage").stateText, original);
});

test("an activated Stage boots from verified IndexedDB instead of stale localStorage", async () => {
  const { api, local } = context();
  const state = fixture("indexeddb");
  const original = JSON.stringify(fixture("local-storage-recovery"));
  local.set("dyslexiaInstructionEngine.v2", original);
  await api.migrate(state, original);
  await api.prepareBoot();
  assert.deepEqual(JSON.parse(api.bootStateText()), state);
  assert.notEqual(api.bootStateText(), original);
});

test("an activated Stage fails closed instead of loading its stale recovery copy", async () => {
  const { api, local, values } = context();
  const original = JSON.stringify(fixture("local-storage-recovery"));
  local.set("dyslexiaInstructionEngine.v2", original);
  local.set("teachToday.stageIndexedDbActive.v1", "true");
  values.set("main", { schemaVersion: 1, stateText: "{}", fingerprint: "wrong", summary: {} });
  await assert.rejects(api.prepareBoot(), /verification failed/);
  assert.equal(api.bootStateText(), "");
});

test("the native document marker keeps Stage storage active if a route loses its query flag", async () => {
  const { api, local } = context({ search: "", nativeMarker: true });
  const state = fixture();
  const original = JSON.stringify(state);
  local.set("dyslexiaInstructionEngine.v2", original);
  await api.migrate(state, original);
  assert.equal((await api.health()).verified, true);
});

test("full localStorage cannot turn a verified IndexedDB migration, save or reload into a failure", async () => {
  const events = [];
  const { api, values } = context({
    checkLocalWrite(key) {
      if (key !== "teachToday.stageIndexedDbActive.v1") throw new DOMException("Full", "QuotaExceededError");
    },
    estimate: async () => ({ usage: 75, quota: 100 }),
    dispatchEvent: (event) => events.push(event)
  });
  const original = JSON.stringify(fixture());
  await api.migrate(fixture(), original);
  const current = fixture("current");
  await api.save(current);
  await api.flush();
  await api.prepareBoot();
  assert.deepEqual(JSON.parse(api.bootStateText()), current);
  assert.equal(values.get("pre-indexeddb-localstorage").stateText, original);
  assert.equal(events[0].detail.percent, 75);
  assert.equal((await api.health()).verified, true);
});

test("a stalled quota check cannot hold up the save queue or storage verification", async () => {
  let estimateFinished = false;
  const { api, values } = context({
    estimate: () => new Promise(() => {}),
    setTimeout(callback, ms) {
      if (ms !== 1000) return setTimeout(callback, ms);
      return setTimeout(() => {
        estimateFinished = true;
        callback();
      }, 0);
    }
  });
  await api.migrate(fixture(), JSON.stringify(fixture()));
  await Promise.all([api.save(fixture("first")), api.save(fixture("latest"))]);
  await api.flush();
  assert.equal(estimateFinished, false);
  assert.equal(values.get("main").stateText, JSON.stringify(fixture("latest")));
  assert.equal((await api.health()).verified, true);
  assert.equal(estimateFinished, true);
});

test("an aborted write or readback retries once in queue order without rewriting for a readback abort", async () => {
  const { api, values, faults, attempts } = context();
  await api.migrate(fixture(), JSON.stringify(fixture()));
  const before = { ...attempts };
  const abort = new DOMException("Interrupted", "AbortError");
  faults.writes.push(abort);
  faults.reads.push(abort);
  await Promise.all([api.save(fixture("first")), api.save(fixture("latest"))]);
  assert.equal(attempts.writes - before.writes, 3);
  assert.equal(attempts.reads - before.reads, 3);
  assert.equal(values.get("main").stateText, JSON.stringify(fixture("latest")));
});

test("real failures reject and keep the last valid copy while a later save can succeed", async () => {
  const { api, values, faults, attempts } = context();
  const original = JSON.stringify(fixture());
  await api.migrate(fixture(), original);
  const abort = new DOMException("Interrupted", "AbortError");
  const quota = new DOMException("Full", "QuotaExceededError");
  faults.writes.push(abort, abort, quota);
  const before = attempts.writes;
  await assert.rejects(api.save(fixture("aborted")), { name: "AbortError" });
  await assert.rejects(api.save(fixture("over-quota")), { name: "QuotaExceededError" });
  await assert.rejects(api.flush(), { name: "QuotaExceededError" });
  assert.equal(attempts.writes - before, 3);
  assert.equal(values.get("main").stateText, original);
  assert.equal(values.get("pre-indexeddb-localstorage").stateText, original);
  await api.save(fixture("recovered"));
  assert.equal(values.get("main").stateText, JSON.stringify(fixture("recovered")));
});

test("an IndexedDB open failure does not poison later attempts", async () => {
  const { api, local, faults } = context();
  local.set("teachToday.stageIndexedDbActive.v1", "true");
  faults.opens.push(new Error("Database temporarily unavailable"));
  await assert.rejects(api.save(fixture()), /temporarily unavailable/);
  await api.save(fixture("recovered"));
  await api.prepareBoot();
  assert.equal(api.bootStateText(), JSON.stringify(fixture("recovered")));
});

test("stalled database reads and writes time out and leave later writes in order", async () => {
  const { api, local, faults, values, attempts } = context({
    setTimeout: (callback, ms) => setTimeout(callback, ms === 10000 ? 15 : ms)
  });
  await api.migrate(fixture(), JSON.stringify(fixture()));
  assert.equal(local.get("teachToday.stageIndexedDbActive.v1"), "true");
  faults.reads.push("stall");
  const health = await api.health();
  assert.equal(health.verified, false);
  assert.match(health.error, /read did not finish/);
  const before = attempts.writes;
  faults.writes.push("stall");
  const stalled = api.save(fixture("unfinished"));
  const resumed = api.save(fixture("latest"));
  await assert.rejects(stalled, /write did not finish/);
  await resumed;
  assert.equal(attempts.writes - before, 2);
  assert.equal(values.get("main").stateText, JSON.stringify(fixture("latest")));
});

test("a lost transaction completion can be confirmed by its exact readback", async () => {
  const { api, faults, attempts } = context({
    setTimeout: (callback, ms) => setTimeout(callback, ms === 10000 ? 15 : ms)
  });
  await api.migrate(fixture(), JSON.stringify(fixture()));
  const before = attempts.writes;
  faults.writes.push("lost-completion");
  await api.save(fixture("committed"));
  assert.equal(api.bootStateText(), JSON.stringify(fixture("committed")));
  assert.equal(attempts.writes - before, 1);
});
