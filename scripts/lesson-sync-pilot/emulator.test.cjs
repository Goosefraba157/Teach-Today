"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { IDBFactory, IDBObjectStore } = require("fake-indexeddb");
const { FIRESTORE_HOST, PROJECT_ID, openDemoService } = require("./service.cjs");
const { signIn } = require("./fictional-auth.cjs");
const { openOutbox } = require("./outbox.cjs");

function start(lessonId, deviceId, guestGroupIds = []) {
  return { lessonId, deviceId, guestGroupIds, schoolYearId: "fictional-year", groupId: "fictional-group", scheduledDate: "2026-12-22" };
}

function change(changeId, lessonId, deviceId, recordId, value, baseChangeId = null, resolvesChangeIds = []) {
  return { changeId, lessonId, deviceId, recordId, value, baseChangeId, resolvesChangeIds };
}

function clientDocument(path, token, method = "GET", body) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body) headers["Content-Type"] = "application/json";
  return fetch(`http://${FIRESTORE_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}`, {
    method, headers, ...(body ? { body: JSON.stringify(body) } : {})
  });
}

test("two fictional devices coordinate lessons against demo Auth and Firestore", { timeout: 120000 }, async t => {
  const service = openDemoService();
  t.after(() => service.close());
  const [teacher, other, student] = await Promise.all([signIn("teacher"), signIn("other"), signIn("student", false)]);
  const [ipad, iphone, otherAccount] = await Promise.all([
    service.connect(teacher.token), service.connect(teacher.token), service.connect(other.token)
  ]);
  const local = new IDBFactory();
  let phoneOutbox = await openOutbox(local, { ownerId: teacher.uid, deviceId: "iphone" });
  const tabletOutbox = await openOutbox(local, { ownerId: teacher.uid, deviceId: "ipad" });
  t.after(() => { phoneOutbox.close(); tabletOutbox.close(); });

  await t.test("offline evidence survives reopening, then both same-day lessons receive distinct numbers", async () => {
    const phoneLesson = start("phone", "iphone", ["fictional-guest"]);
    await phoneOutbox.enqueue("change", change("phone-chart", "phone", "iphone", "chart", { correct: 8, note: "Fictional phone note" }));
    await phoneOutbox.enqueue("registration", phoneLesson);
    phoneOutbox.close();
    phoneOutbox = await openOutbox(local, { ownerId: teacher.uid, deviceId: "iphone" });
    assert.deepEqual((await phoneOutbox.entries()).map(entry => [entry.id, entry.receipt]), [["phone-chart", null], ["phone", null]]);
    assert.equal(await iphone.read("phone"), null);

    await tabletOutbox.enqueue("registration", start("tablet", "ipad", ["fictional-guest"]));
    await tabletOutbox.enqueue("change", change("tablet-chart", "tablet", "ipad", "chart", { correct: 10 }));
    await Promise.all([tabletOutbox.drain(ipad), phoneOutbox.drain(iphone)]);
    const [tabletLesson, savedPhoneLesson] = await Promise.all([ipad.read("tablet"), ipad.read("phone")]);
    for (const index of [0, 1]) {
      assert.deepEqual([tabletLesson, savedPhoneLesson].map(lesson => lesson.registration.lessonNumbers[index].number).sort(), [1, 2]);
    }
    for (const lesson of [tabletLesson, savedPhoneLesson]) {
      assert.equal(lesson.registration.lessonNumbers[0].number, lesson.registration.lessonNumbers[1].number);
    }
    assert.equal(tabletLesson.records[0].value.correct, 10);
    assert.equal(savedPhoneLesson.records[0].value.correct, 8);
    assert.equal(savedPhoneLesson.records[0].value.note, "Fictional phone note");
    assert.deepEqual(await iphone.register(phoneLesson), savedPhoneLesson.registration);
    assert.ok((await phoneOutbox.entries()).every(entry => entry.receipt));
    assert.ok((await tabletOutbox.entries()).every(entry => entry.receipt));
  });

  await t.test("conflicting changes and review are retained while unrelated evidence still applies", async () => {
    const original = change("first", "phone", "iphone", "attendance", { present: true });
    assert.equal((await iphone.append(original)).status, "applied");
    const requests = [
      change("ipad-edit", "phone", "ipad", "attendance", { present: false, note: "Fictional edit A" }, "first"),
      change("phone-edit", "phone", "iphone", "attendance", { present: true, note: "Fictional edit B" }, "first")
    ];
    const [left, right, independent] = await Promise.all([
      ipad.append(requests[0]), iphone.append(requests[1]), ipad.append(change("dictation", "phone", "ipad", "dictation", { total: 7 }))
    ]);
    assert.deepEqual([left.status, right.status].sort(), ["applied", "conflict"]);
    assert.equal(independent.status, "applied");
    const [applied, conflict] = left.status === "applied" ? [left, right] : [right, left];
    const before = await ipad.read("phone");
    assert.deepEqual(before.unresolvedConflicts, [conflict]);
    assert.equal(before.records.find(record => record.recordId === "attendance").changeId, applied.request.changeId);
    const review = change("review", "phone", "ipad", "attendance", { present: true, note: "Fictional review" }, applied.request.changeId, [conflict.request.changeId]);
    assert.equal((await ipad.append(review)).status, "applied");
    const after = await iphone.read("phone");
    assert.deepEqual(after.unresolvedConflicts, []);
    assert.deepEqual(after.changes.map(item => item.version), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(after.changes.find(item => item.request.changeId === conflict.request.changeId), conflict);
    assert.equal(after.records.find(record => record.recordId === "attendance").value.note, "Fictional review");
    assert.deepEqual(await ipad.append(applied.request), applied);
    await assert.rejects(ipad.append({ ...applied.request, value: { present: false, note: "Different bytes" } }), /different request/);
  });

  await t.test("a lost or incorrect receipt leaves the outbox intact and an exact retry does not duplicate evidence", async () => {
    const evidence = change("lost-ack", "phone", "iphone", "new-note", { text: "Fictional saved note" });
    await phoneOutbox.enqueue("change", evidence);
    await assert.rejects(phoneOutbox.drain({ ...iphone, async append(input) {
      await iphone.append(input);
      throw new Error("Response interrupted");
    } }), /interrupted/);
    assert.equal((await phoneOutbox.entries()).find(entry => entry.id === evidence.changeId).receipt, null);
    phoneOutbox.close();
    phoneOutbox = await openOutbox(local, { ownerId: teacher.uid, deviceId: "iphone" });
    await assert.rejects(phoneOutbox.drain({ ...iphone, async append(input) {
      const reply = await iphone.append(input);
      return { ...reply, request: { ...reply.request, value: { text: "incorrect receipt" } } };
    } }), /did not match/);
    assert.equal((await phoneOutbox.entries()).find(entry => entry.id === evidence.changeId).receipt, null);
    const receipt = await iphone.append(evidence);
    await Promise.all([phoneOutbox.drain(iphone), phoneOutbox.drain(iphone)]);
    const saved = (await phoneOutbox.entries()).find(entry => entry.id === evidence.changeId);
    assert.deepEqual(saved.request.value, evidence.value);
    assert.deepEqual(saved.receipt, receipt);
    assert.equal((await ipad.read("phone")).changes.filter(item => item.request.changeId === evidence.changeId).length, 1);
  });

  await t.test("an interrupted local transaction cannot report a save or upload partial evidence", async () => {
    const interrupted = change("local-interruption", "phone", "iphone", "unfinished-note", { text: "Fictional unsaved note" });
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (entry) {
      const request = add.call(this, entry);
      if (entry.id === interrupted.changeId) request.addEventListener("success", () => this.transaction.abort());
      return request;
    };
    try {
      await assert.rejects(phoneOutbox.enqueue("change", interrupted), /interrupted/);
    } finally {
      IDBObjectStore.prototype.add = add;
    }
    assert.equal((await phoneOutbox.entries()).some(entry => entry.id === interrupted.changeId), false);
    await phoneOutbox.drain(iphone);
    assert.equal((await ipad.read("phone")).changes.some(item => item.request.changeId === interrupted.changeId), false);
  });

  await t.test("owner scoping blocks other accounts, anonymous sessions and direct client writes", async () => {
    const path = `teacherLessonSync/${teacher.uid}/lessons/phone`;
    assert.equal((await clientDocument(path, teacher.token)).status, 200);
    for (const token of [other.token, student.token, undefined]) {
      assert.ok([401, 403].includes((await clientDocument(path, token)).status));
    }
    assert.equal((await clientDocument(path, teacher.token, "PATCH", { fields: { latestVersion: { integerValue: "99" } } })).status, 403);
    assert.equal((await clientDocument(`teacherLessonSync/${teacher.uid}/changes/first`, teacher.token, "DELETE")).status, 403);
    assert.equal(await otherAccount.read("phone"), null);
    await assert.rejects(service.connect(student.token), /teacher sign-in required/i);
    await assert.rejects(service.connect("not-an-auth-token"));
    await assert.rejects(phoneOutbox.drain(otherAccount), /owns the local evidence/);
    const wrongOutbox = await openOutbox(local, { ownerId: other.uid, deviceId: "iphone" });
    assert.deepEqual(await wrongOutbox.entries(), []);
    wrongOutbox.close();
    assert.equal((await ipad.read("phone")).latestVersion, 7);
  });
});
