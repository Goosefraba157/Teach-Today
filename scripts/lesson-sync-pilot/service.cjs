"use strict";

const { equal } = require("../../sync-safety.js");
const { lessonRegistrationRequest, lessonChangeRequest, nextVersion } = require("../lesson-sync-center-model.cjs");

const PROJECT_ID = "demo-teach-today-lesson-sync";
const AUTH_HOST = "127.0.0.1:19099";
const FIRESTORE_HOST = "127.0.0.1:18080";

function assertDemoEnvironment() {
  if (process.env.GCLOUD_PROJECT !== PROJECT_ID
      || process.env.FIREBASE_AUTH_EMULATOR_HOST !== AUTH_HOST
      || process.env.FIRESTORE_EMULATOR_HOST !== FIRESTORE_HOST) {
    throw new Error("Lesson Sync pilot requires the named demo project and both loopback emulators");
  }
}

function key(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(value)) throw new Error("Invalid pilot ID");
  return value;
}

function requireKeys(values) {
  for (const value of values) key(value);
}

function replay(stored, request) {
  if (!equal(stored.request, request)) throw new Error("An existing ID has a different request");
  return stored;
}

function sameRecord(change, request) {
  return change.request.lessonId === request.lessonId && change.request.recordId === request.recordId;
}

function counterId(schoolYearId, groupId) {
  return `${key(schoolYearId)}~${key(groupId)}`;
}

async function registerLesson(database, owner, input) {
  const request = lessonRegistrationRequest(input);
  requireKeys([request.lessonId, request.deviceId]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(request.scheduledDate) || request.guestGroupIds.length > 8) {
    throw new Error("Invalid lesson date or number of groups");
  }
  const lessonRef = owner.collection("lessons").doc(request.lessonId);
  const groups = [request.groupId, ...request.guestGroupIds];
  const counters = groups.map(groupId => owner.collection("counters").doc(counterId(request.schoolYearId, groupId)));
  return database.runTransaction(async transaction => {
    const existing = await transaction.get(lessonRef);
    if (existing.exists) return replay(existing.data().registration, request);
    const previous = await transaction.getAll(...counters);
    const lessonNumbers = previous.map((snapshot, index) => ({
      groupId: groups[index], number: nextVersion(snapshot.exists ? snapshot.data().lastNumber : 0, "Lesson number")
    }));
    const registration = { request, lessonNumbers };
    for (const [index, allocation] of lessonNumbers.entries()) {
      transaction.set(counters[index], { lastNumber: allocation.number });
    }
    transaction.create(lessonRef, { registration, latestVersion: 0 });
    return registration;
  });
}

async function appendChange(database, owner, input) {
  const request = lessonChangeRequest(input);
  requireKeys([request.changeId, request.lessonId, request.deviceId, request.recordId, ...request.resolvesChangeIds]);
  if (request.baseChangeId !== null) key(request.baseChangeId);
  if (request.resolvesChangeIds.length > 8 || Buffer.byteLength(JSON.stringify(request.value)) > 64 * 1024) {
    throw new Error("Pilot change exceeds the size limit");
  }
  const changes = owner.collection("changes");
  const changeRef = changes.doc(request.changeId);
  const lessonRef = owner.collection("lessons").doc(request.lessonId);
  const headRef = lessonRef.collection("records").doc(request.recordId);
  const resolutions = lessonRef.collection("resolutions");
  return database.runTransaction(async transaction => {
    const existing = await transaction.get(changeRef);
    if (existing.exists) return replay(existing.data(), request);
    const [lesson, head] = await transaction.getAll(lessonRef, headRef);
    if (!lesson.exists) return { status: "waiting-for-registration" };

    if (request.baseChangeId !== null) {
      const base = await transaction.get(changes.doc(request.baseChangeId));
      if (!base.exists) return { status: "waiting-for-dependency" };
      if (!sameRecord(base.data(), request)) throw new Error("Base change belongs to a different record");
    }
    for (const conflictId of request.resolvesChangeIds) {
      const [conflict, resolution] = await transaction.getAll(changes.doc(conflictId), resolutions.doc(conflictId));
      if (!conflict.exists) return { status: "waiting-for-dependency" };
      if (!sameRecord(conflict.data(), request) || conflict.data().status !== "conflict" || resolution.exists) {
        throw new Error("Resolution must refer to an unresolved conflict on the same record");
      }
    }

    const previousHead = head.exists ? head.data().changeId : null;
    const version = nextVersion(lesson.data().latestVersion, "Lesson version");
    const status = previousHead === request.baseChangeId ? "applied" : "conflict";
    const change = { request, version, status, previousHead };
    transaction.create(changeRef, change);
    transaction.update(lessonRef, { latestVersion: version });
    if (status === "applied") {
      transaction.set(headRef, { changeId: request.changeId });
      for (const conflictId of request.resolvesChangeIds) {
        transaction.create(resolutions.doc(conflictId), { changeId: request.changeId });
      }
    }
    return change;
  });
}

async function readLesson(database, owner, lessonId) {
  const lessonRef = owner.collection("lessons").doc(key(lessonId));
  return database.runTransaction(async transaction => {
    const lesson = await transaction.get(lessonRef);
    if (!lesson.exists) return null;
    const [changeDocs, headDocs, resolutionDocs] = await Promise.all([
      transaction.get(owner.collection("changes").where("request.lessonId", "==", lessonId)),
      transaction.get(lessonRef.collection("records")),
      transaction.get(lessonRef.collection("resolutions"))
    ]);
    const changes = changeDocs.docs.map(doc => doc.data()).sort((a, b) => a.version - b.version);
    const byId = new Map(changes.map(change => [change.request.changeId, change]));
    const resolved = new Set(resolutionDocs.docs.map(doc => doc.id));
    const records = headDocs.docs.map(doc => {
      const changeId = doc.data().changeId;
      return { recordId: doc.id, changeId, value: byId.get(changeId).request.value };
    });
    return { ...lesson.data(), records, changes, unresolvedConflicts: changes.filter(change => change.status === "conflict" && !resolved.has(change.request.changeId)) };
  }, { readOnly: true });
}

function openDemoService() {
  assertDemoEnvironment();
  const { initializeApp, deleteApp } = require("firebase-admin/app");
  const { getAuth } = require("firebase-admin/auth");
  const { getFirestore } = require("firebase-admin/firestore");
  const app = initializeApp({ projectId: PROJECT_ID });
  const auth = getAuth(app);
  const database = getFirestore(app);

  async function verifiedOwner(token) {
    assertDemoEnvironment();
    const identity = await auth.verifyIdToken(token);
    if (identity.firebase.sign_in_provider !== "google.com") throw new Error("Teacher sign-in required");
    return database.collection("teacherLessonSync").doc(key(identity.uid));
  }

  return {
    async connect(token) {
      const owner = await verifiedOwner(token);
      return Object.freeze({
        ownerId: owner.id,
        async register(input) { return registerLesson(database, await verifiedOwner(token), input); },
        async append(input) { return appendChange(database, await verifiedOwner(token), input); },
        async read(lessonId) { return readLesson(database, await verifiedOwner(token), lessonId); }
      });
    },
    close: () => deleteApp(app)
  };
}

module.exports = { PROJECT_ID, AUTH_HOST, FIRESTORE_HOST, assertDemoEnvironment, openDemoService };
