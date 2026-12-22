"use strict";

const { equal } = require("../../sync-safety.js");
const { lessonRegistrationRequest, lessonChangeRequest } = require("../lesson-sync-center-model.cjs");

function waitForRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(database, mode, use) {
  const transaction = database.transaction("evidence", mode);
  const finished = new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error || new Error("Local save was interrupted"));
  });
  // A request and its transaction can fail separately. Observe both outcomes.
  try {
    const [value] = await Promise.all([use(transaction.objectStore("evidence")), finished]);
    return value;
  } catch (error) {
    try { transaction.abort(); } catch { /* Transaction already settled. */ }
    await finished.catch(() => {});
    throw error;
  }
}

function openEvidenceDatabase(indexedDB, name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("evidence", { keyPath: "sequence", autoIncrement: true });
      store.createIndex("identity", ["kind", "id"], { unique: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestFor(kind, value) {
  if (kind === "registration") return lessonRegistrationRequest(value);
  if (kind === "change") return lessonChangeRequest(value);
  throw new Error("Unknown outbox entry kind");
}

function verifyReceipt(entry, receipt) {
  if (!equal(entry.request, receipt.request)) throw new Error("Remote receipt did not match saved evidence");
  if (entry.kind === "registration") {
    const groups = [entry.request.groupId, ...entry.request.guestGroupIds];
    if (!Array.isArray(receipt.lessonNumbers) || receipt.lessonNumbers.length !== groups.length
        || !receipt.lessonNumbers.every(({ groupId, number }, index) => groupId === groups[index]
          && Number.isSafeInteger(number) && number > 0)) throw new Error("Invalid lesson reservation receipt");
  } else if (!["applied", "conflict"].includes(receipt.status) || !Number.isSafeInteger(receipt.version) || receipt.version < 1) {
    throw new Error("Invalid change receipt");
  }
}

async function openOutbox(indexedDB, { ownerId, deviceId }) {
  if (![ownerId, deviceId].every(id => typeof id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(id))) {
    throw new Error("Expected an owner and a device identity");
  }
  const name = `teach-today-lesson-sync-pilot:${ownerId}:${deviceId}`;
  const database = await openEvidenceDatabase(indexedDB, name);
  database.onversionchange = () => database.close();
  const entries = () => transact(database, "readonly", store => waitForRequest(store.getAll()));
  let inFlight;

  async function enqueue(kind, value) {
    const request = requestFor(kind, value);
    if (request.deviceId !== deviceId) throw new Error("Evidence belongs to a different device");
    const id = kind === "registration" ? request.lessonId : request.changeId;
    const sequence = await transact(database, "readwrite", async store => {
      const existing = await waitForRequest(store.index("identity").get([kind, id]));
      if (existing) {
        if (!equal(existing.request, request)) throw new Error("Local evidence ID already has a different value");
        return existing.sequence;
      }
      return waitForRequest(store.add({ kind, id, request, receipt: null }));
    });
    const saved = await transact(database, "readonly", store => waitForRequest(store.get(sequence)));
    if (!saved || !equal(saved.request, request)) throw new Error("Local evidence did not verify after saving");
    return saved;
  }

  async function acknowledge(entry, receipt) {
    verifyReceipt(entry, receipt);
    await transact(database, "readwrite", async store => {
      const current = await waitForRequest(store.get(entry.sequence));
      if (!current || !equal(current.request, entry.request) || (current.receipt && !equal(current.receipt, receipt))) {
        throw new Error("Cannot replace saved local evidence or its receipt");
      }
      if (!current.receipt) await waitForRequest(store.put({ ...current, receipt }));
    });
    const saved = await transact(database, "readonly", store => waitForRequest(store.get(entry.sequence)));
    if (!saved || !equal(saved.receipt, receipt)) throw new Error("Local receipt did not verify after saving");
  }

  async function replayPending(transport) {
    if (transport.ownerId !== ownerId) throw new Error("Connect the account that owns the local evidence before syncing");
    let pending = (await entries()).filter(entry => !entry.receipt);
    // One queued predecessor can unblock an earlier entry. Retry waiting
    // entries only after this pass records at least one verified receipt.
    while (pending.length) {
      const waiting = [];
      for (const entry of pending) {
        const receipt = entry.kind === "registration" ? await transport.register(entry.request) : await transport.append(entry.request);
        if (receipt?.status === "waiting-for-registration" || receipt?.status === "waiting-for-dependency") {
          waiting.push(entry);
        } else {
          if (!receipt) throw new Error("Missing remote receipt");
          await acknowledge(entry, receipt);
        }
      }
      if (waiting.length === pending.length) return;
      pending = waiting;
    }
  }

  return {
    enqueue, entries,
    drain(transport) {
      if (!inFlight) inFlight = replayPending(transport).finally(() => { inFlight = null; });
      return inFlight;
    },
    close: () => database.close()
  };
}

module.exports = { openOutbox };
