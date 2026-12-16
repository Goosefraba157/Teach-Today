(function (root) {
  "use strict";

  const DB_NAME = "teach-today-stage-state-v1";
  const DB_VERSION = 1;
  const STORE = "state";
  const MAIN_KEY = "main";
  const RECOVERY_KEY = "pre-indexeddb-localstorage";
  const ACTIVE_KEY = "teachToday.stageIndexedDbActive.v1";
  const LAST_OK_KEY = "teachToday.stageIndexedDbLastVerifiedAt.v1";
  const DATABASE_TIMEOUT_MS = 10000;
  let dbPromise = null;
  let bootRecord = null;
  let writeQueue = Promise.resolve();
  let lastError = null;
  let lastEstimateAt = 0;

  function isStage() {
    // The native shell marks every document at creation time. Keep that
    // authoritative marker in addition to the route parameter: history/back
    // navigation must never make the application think it is Stage while this
    // storage layer thinks it is an ordinary browser.
    return (new URLSearchParams(location.search).get("native") === "ipad"
      || root.document?.documentElement?.dataset?.teachTodayNative === "ipad")
      && Boolean(root.webkit?.messageHandlers?.teachTodayProjectionMode);
  }

  function fingerprint(text) {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}-${text.length}`;
  }

  function summary(state) {
    const groups = Array.isArray(state?.groups) ? state.groups : [];
    return {
      groups: groups.length,
      lessons: groups.reduce((count, group) => count + (group.history || []).reduce((sum, plan) => sum + (plan.lessons || []).length, 0), 0),
      masterRecords: (state?.masterRecords || []).length,
      attendanceSessions: Object.values(state?.attendanceSessions || {}).reduce((count, sessions) => count + Object.keys(sessions || {}).length, 0),
      encodingObservations: groups.reduce((count, group) => count + (group.encodingObservations || []).length, 0),
      chartResults: groups.reduce((count, group) => count + (group.chartResults || []).length, 0),
      dictationMisses: groups.reduce((count, group) => count + (group.dictationMisses || []).length, 0)
    };
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    const opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      let abandoned = false;
      const timer = setTimeout(() => {
        abandoned = true;
        reject(new Error("Stage database did not open in time"));
      }, DATABASE_TIMEOUT_MS);
      request.onupgradeneeded = () => {
        if (abandoned) request.transaction.abort();
        else if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        const db = request.result;
        if (abandoned) {
          db.close();
          return;
        }
        db.onclose = () => {
          if (dbPromise === opening) dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        clearTimeout(timer);
        reject(request.error || new Error("IndexedDB could not open"));
      };
      request.onblocked = () => {
        clearTimeout(timer);
        abandoned = true;
        reject(new Error("IndexedDB upgrade was blocked"));
      };
    });
    dbPromise = opening;
    opening.catch(() => {
      if (dbPromise === opening) dbPromise = null;
    });
    return opening;
  }

  async function runTransaction(mode, action) {
    const opening = openDb();
    const db = await opening;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      const timer = setTimeout(() => {
        // If still active, abort the original transaction before advancing the
        // write queue. An already finished transaction cannot be aborted.
        try { transaction.abort(); } catch { /* Already finished. */ }
        db.close();
        if (dbPromise === opening) dbPromise = null;
        const error = new Error(`Stage database ${mode === "readonly" ? "read" : "write"} did not finish in time`);
        error.name = "TimeoutError";
        reject(error);
      }, DATABASE_TIMEOUT_MS);
      const receive = () => {
        clearTimeout(timer);
        resolve(request.result ?? null);
      };
      if (mode === "readonly") request.onsuccess = receive;
      else transaction.oncomplete = receive;
      transaction.onabort = () => {
        clearTimeout(timer);
        reject(transaction.error || new DOMException("Stage database transaction aborted", "AbortError"));
      };
    });
  }

  function get(key) {
    return runTransaction("readonly", store => store.get(key));
  }

  function put(key, value) {
    return runTransaction("readwrite", store => store.put(value, key));
  }

  function recordFor(state, reason) {
    const stateText = JSON.stringify(state);
    return {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      reason: reason || "Application save",
      fingerprint: fingerprint(stateText),
      summary: summary(state),
      stateText
    };
  }

  function validateRecord(record) {
    if (!record || record.schemaVersion !== 1 || typeof record.stateText !== "string") throw new Error("Stage database record is invalid");
    if (fingerprint(record.stateText) !== record.fingerprint) throw new Error("Stage database verification failed");
    const state = JSON.parse(record.stateText);
    if (JSON.stringify(summary(state)) !== JSON.stringify(record.summary)) throw new Error("Stage database counts do not match");
    return state;
  }

  async function verifiedPut(key, record) {
    let writeTimeout;
    try {
      await retryAbortedTransaction(() => put(key, record));
    } catch (error) {
      if (error?.name !== "TimeoutError") throw error;
      // A terminal transaction may have committed before its callback arrived.
      // Read back once before deciding whether the original write succeeded.
      writeTimeout = error;
    }
    const readback = await retryAbortedTransaction(() => get(key));
    if (writeTimeout && readback?.stateText !== record.stateText) throw writeTimeout;
    validateRecord(readback);
    if (readback.stateText !== record.stateText) throw new Error("Stage database readback differs from the saved state");
    return readback;
  }

  async function retryAbortedTransaction(operation) {
    try {
      return await operation();
    } catch (error) {
      // An aborted transaction is atomic. Retry the same operation once
      // while it still owns its place in the write queue.
      if (error?.name !== "AbortError") throw error;
      return operation();
    }
  }

  function recordVerifiedTime(savedAt) {
    try {
      localStorage.setItem(LAST_OK_KEY, savedAt);
    } catch {
      // The diagnostic marker is optional. The database record is verified.
    }
  }

  async function estimateStorage() {
    let timeout;
    try {
      if (!navigator.storage?.estimate) return null;
      return await Promise.race([
        navigator.storage.estimate(),
        new Promise((resolve) => { timeout = setTimeout(() => resolve(null), 1000); })
      ]);
    } catch {
      return null;
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
    }
  }

  async function reportStorageUsage() {
    const now = Date.now();
    if (now - lastEstimateAt <= 60000) return;
    lastEstimateAt = now;
    const estimate = await estimateStorage();
    if (!estimate?.quota || !Number.isFinite(estimate.usage)) return;
    const percent = Math.round((estimate.usage / estimate.quota) * 100);
    try {
      localStorage.setItem("teachToday.stageStoragePercent.v1", String(percent));
    } catch {
      // The usage warning can still be sent without this cached percentage.
    }
    if (typeof root.dispatchEvent === "function") {
      root.dispatchEvent(new CustomEvent("teachTodayStageStorageHealth", { detail: { percent, usage: estimate.usage, quota: estimate.quota } }));
    }
  }

  async function prepareBoot() {
    if (!isStage() || localStorage.getItem(ACTIVE_KEY) !== "true") return;
    try {
      bootRecord = await retryAbortedTransaction(() => get(MAIN_KEY));
      validateRecord(bootRecord);
    } catch (error) {
      lastError = error;
      bootRecord = null;
      // Once IndexedDB is authoritative, never continue from the retained,
      // deliberately stale localStorage recovery copy.
      throw error;
    }
    lastError = null;
    recordVerifiedTime(new Date().toISOString());
  }

  function bootStateText() {
    return bootRecord?.stateText || "";
  }

  function save(state, reason) {
    if (!isStage() || localStorage.getItem(ACTIVE_KEY) !== "true") return Promise.resolve(null);
    const record = recordFor(state, reason);
    writeQueue = writeQueue.catch(() => {}).then(async () => {
      const saved = await verifiedPut(MAIN_KEY, record);
      bootRecord = saved;
      lastError = null;
      recordVerifiedTime(saved.savedAt);
      reportStorageUsage().catch(() => {});
      return saved;
    }).catch((error) => {
      lastError = error;
      throw error;
    });
    writeQueue.catch(() => {});
    return writeQueue;
  }

  async function migrate(state, localStorageText) {
    if (!isStage()) throw new Error("Stage storage upgrade is available only in the installed iPad app");
    const existingText = localStorageText || localStorage.getItem("dyslexiaInstructionEngine.v2") || "";
    if (!existingText) throw new Error("The existing Stage database could not be found");
    const recovery = {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      reason: "Protected localStorage copy before IndexedDB activation",
      fingerprint: fingerprint(existingText),
      summary: summary(JSON.parse(existingText)),
      stateText: existingText
    };
    await verifiedPut(RECOVERY_KEY, recovery);
    const main = recordFor(state, "Verified IndexedDB migration");
    await verifiedPut(MAIN_KEY, main);
    const verifiedState = validateRecord(await get(MAIN_KEY));
    if (JSON.stringify(summary(verifiedState)) !== JSON.stringify(summary(state))) throw new Error("Migration record counts changed");
    localStorage.setItem(ACTIVE_KEY, "true");
    bootRecord = main;
    lastError = null;
    recordVerifiedTime(main.savedAt);
    return { savedAt: main.savedAt, summary: main.summary, fingerprint: main.fingerprint };
  }

  async function health() {
    const active = isStage() && localStorage.getItem(ACTIVE_KEY) === "true";
    let record = null;
    try {
      record = active ? await retryAbortedTransaction(() => get(MAIN_KEY)) : null;
      if (record) validateRecord(record);
      if (record) lastError = null;
    } catch (error) { lastError = error; }
    const estimate = await estimateStorage();
    return {
      stage: isStage(), active, verified: Boolean(record) && !lastError,
      savedAt: record?.savedAt || "", summary: record?.summary || null,
      usage: estimate?.usage ?? null, quota: estimate?.quota ?? null,
      error: lastError?.message || ""
    };
  }

  async function flush() { return writeQueue; }

  root.TeachTodayStageStorage = { prepareBoot, bootStateText, save, migrate, health, flush, isStage, summary, fingerprint };
})(window);
