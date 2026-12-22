const assert = require("node:assert/strict");
const test = require("node:test");
const { LessonSyncCenterModel } = require("../scripts/lesson-sync-center-model.cjs");

const groupId = "fictional-group";
const schoolYearId = "fictional-year";

function start(lessonId, deviceId, overrides = {}) {
  return { lessonId, deviceId, groupId, schoolYearId, scheduledDate: "2026-12-22", ...overrides };
}

function edit(changeId, lessonId, deviceId, recordId, value, baseChangeId = null, overrides = {}) {
  return { changeId, lessonId, deviceId, recordId, value, baseChangeId, ...overrides };
}

function centerWithTwoLessons() {
  const center = new LessonSyncCenterModel();
  center.registerLesson(start("lesson-a", "ipad"));
  center.registerLesson(start("lesson-b", "iphone"));
  return center;
}

test("same group, date and starting counter produce two independent lesson numbers in either commit order", () => {
  const starts = [start("lesson-a", "ipad"), start("lesson-b", "iphone")];
  for (const requests of [starts, [...starts].reverse()]) {
    const center = new LessonSyncCenterModel([{ schoolYearId, groupId, lastNumber: 41 }]);
    const reservations = requests.map(request => center.registerLesson(request));
    assert.deepEqual(reservations.map(reservation => reservation.lessonNumbers[0].number), [42, 43]);
    assert.deepEqual(reservations.map(reservation => reservation.request.lessonId), requests.map(request => request.lessonId));
    assert.ok(center.lessonState("lesson-a"));
    assert.ok(center.lessonState("lesson-b"));
  }
});

test("an offline-created identity receives a permanent number on reconnect, without renaming the lesson", () => {
  const center = new LessonSyncCenterModel([{ schoolYearId, groupId, lastNumber: 8 }]);
  const offline = start("offline-uuid", "iphone");
  const offlineEdit = edit("offline-change", offline.lessonId, "iphone", "chart-attempt", { correct: 3 });
  assert.equal(center.appendChange(offlineEdit).status, "waiting-for-registration");
  assert.equal(center.registerLesson(start("later-online-uuid", "ipad")).lessonNumbers[0].number, 9);
  assert.equal(center.registerLesson(offline).lessonNumbers[0].number, 10);
  assert.equal(center.appendChange(offlineEdit).status, "applied");
  assert.equal(center.lessonState(offline.lessonId).records[0].value.correct, 3);
});

test("retries after a lost registration acknowledgment return the original number; mismatched IDs cannot consume a number", () => {
  const center = new LessonSyncCenterModel();
  const request = start("lesson-a", "ipad");
  const first = center.registerLesson(request);
  const second = center.registerLesson(start("lesson-b", "iphone"));
  assert.deepEqual(center.registerLesson(request), first);
  assert.equal(second.lessonNumbers[0].number, 2);
  assert.throws(() => center.registerLesson({ ...request, deviceId: "another-device" }), /different registration/);
  assert.equal(center.registerLesson(start("lesson-c", "ipad")).lessonNumbers[0].number, 3);
});

test("combined lessons reserve each participant's next number and independent school years retain their own counters", () => {
  const other = "fictional-guest";
  const center = new LessonSyncCenterModel([
    { schoolYearId, groupId, lastNumber: 4 },
    { schoolYearId, groupId: other, lastNumber: 12 }
  ]);
  assert.throws(() => center.registerLesson(start("invalid", "iphone", { guestGroupIds: [other, other] })), /duplicates/);
  const combined = center.registerLesson(start("combined", "ipad", { guestGroupIds: [other] }));
  assert.deepEqual(combined.lessonNumbers, [{ groupId, number: 5 }, { groupId: other, number: 13 }]);
  assert.equal(center.registerLesson(start("guest-later", "iphone", { groupId: other })).lessonNumbers[0].number, 14);
  assert.equal(center.registerLesson(start("another-year", "ipad", { schoolYearId: "next-year" })).lessonNumbers[0].number, 1);
});

test("changing the active lesson on one device never closes or navigates the other device's lesson", () => {
  const center = centerWithTwoLessons();
  center.setDeviceFocus("ipad", "lesson-a");
  center.setDeviceFocus("iphone", "lesson-b");
  center.setDeviceFocus("ipad", null);
  assert.deepEqual(center.deviceFocus(), [{ deviceId: "iphone", lessonId: "lesson-b" }]);
  assert.ok(center.lessonState("lesson-a"));
  center.setDeviceFocus("ipad", "lesson-b");
  assert.equal(center.deviceFocus().filter(device => device.lessonId === "lesson-b").length, 2);
});

test("two lessons on the same date keep both attendance and assessment records separate", () => {
  const center = centerWithTwoLessons();
  center.appendChange(edit("a-attendance", "lesson-a", "ipad", "attendance-student-a", { present: true }));
  center.appendChange(edit("b-attendance", "lesson-b", "iphone", "attendance-student-a", { present: false }));
  center.appendChange(edit("a-chart", "lesson-a", "ipad", "chart-attempt-a", { correct: 6, seconds: 12 }));
  center.appendChange(edit("b-chart", "lesson-b", "iphone", "chart-attempt-a", { correct: 9, seconds: 15 }));
  assert.deepEqual(center.lessonState("lesson-a").records.map(record => record.value), [{ present: true }, { correct: 6, seconds: 12 }]);
  assert.deepEqual(center.lessonState("lesson-b").records.map(record => record.value), [{ present: false }, { correct: 9, seconds: 15 }]);
});

test("independent records in the same lesson can be created and revised from either device", () => {
  const center = centerWithTwoLessons();
  const changes = [
    edit("one", "lesson-a", "ipad", "student-a-chart", { correct: 6 }),
    edit("two", "lesson-a", "iphone", "student-b-chart", { correct: 4 }),
    edit("three", "lesson-a", "iphone", "student-a-chart", { correct: 7 }, "one"),
    edit("four", "lesson-a", "ipad", "student-b-chart", { correct: 5 }, "two")
  ];
  assert.deepEqual(changes.map(change => center.appendChange(change).status), ["applied", "applied", "applied", "applied"]);
  const result = center.lessonState("lesson-a");
  assert.equal(result.latestVersion, 4);
  assert.deepEqual(result.records.map(record => record.value.correct), [7, 5]);
  assert.deepEqual(result.changes.map(change => change.request.value.correct), [6, 4, 7, 5]);
});

test("concurrent edits of the exact same record preserve both values and a reviewed decision creates another version", () => {
  const center = centerWithTwoLessons();
  center.appendChange(edit("original", "lesson-a", "ipad", "chart", { said: "a" }));
  center.appendChange(edit("tablet", "lesson-a", "ipad", "chart", { said: "ă" }, "original"));
  const conflicting = edit("phone", "lesson-a", "iphone", "chart", { said: "ā" }, "original");
  const conflict = center.appendChange(conflicting);
  assert.equal(conflict.status, "conflict");
  assert.equal(center.lessonState("lesson-a").records[0].value.said, "ă");
  assert.equal(center.lessonState("lesson-a").unresolvedConflicts[0].request.value.said, "ā");
  const resolution = center.appendChange(edit("reviewed", "lesson-a", "ipad", "chart", { said: "ā" }, "tablet", { resolvesChangeIds: ["phone"] }));
  assert.equal(resolution.status, "applied");
  const result = center.lessonState("lesson-a");
  assert.equal(result.records[0].changeId, "reviewed");
  assert.deepEqual(result.changes.map(change => change.request.value.said), ["a", "ă", "ā", "ā"]);
  assert.deepEqual(result.unresolvedConflicts, []);
  assert.deepEqual(center.appendChange(conflicting), conflict);
});

test("a stale conflict-resolution attempt preserves its own value and leaves the underlying conflict unresolved", () => {
  const center = centerWithTwoLessons();
  center.appendChange(edit("first", "lesson-a", "ipad", "chart", { correct: 2 }));
  center.appendChange(edit("second", "lesson-a", "iphone", "chart", { correct: 3 }, "first"));
  center.appendChange(edit("branch", "lesson-a", "ipad", "chart", { correct: 5 }, "first"));
  center.appendChange(edit("new-head", "lesson-a", "iphone", "chart", { correct: 4 }, "second"));
  const stale = center.appendChange(edit("stale-review", "lesson-a", "ipad", "chart", { correct: 5 }, "second", { resolvesChangeIds: ["branch"] }));
  assert.equal(stale.status, "conflict");
  assert.equal(center.lessonState("lesson-a").records[0].value.correct, 4);
  assert.deepEqual(center.lessonState("lesson-a").unresolvedConflicts.map(change => change.request.changeId), ["branch", "stale-review"]);
});

test("out-of-order offline changes wait for their predecessor and do not invent or discard a revision", () => {
  const center = centerWithTwoLessons();
  const first = edit("offline-one", "lesson-a", "iphone", "notes", { text: "initial" });
  const second = edit("offline-two", "lesson-a", "iphone", "notes", { text: "corrected" }, "offline-one");
  assert.equal(center.appendChange(second).status, "waiting-for-dependency");
  assert.equal(center.lessonState("lesson-a").latestVersion, 0);
  assert.equal(center.appendChange(first).version, 1);
  assert.equal(center.appendChange(second).version, 2);
  assert.equal(center.lessonState("lesson-a").records[0].value.text, "corrected");
});

test("retrying an exact record change never doubles evidence, while reusing its ID for different evidence is rejected", () => {
  const center = centerWithTwoLessons();
  const first = edit("unique-change", "lesson-a", "ipad", "notes", { text: "first" });
  const acknowledgment = center.appendChange(first);
  center.appendChange(edit("later-change", "lesson-a", "iphone", "notes", { text: "later" }, "unique-change"));
  assert.deepEqual(center.appendChange(first), acknowledgment);
  assert.throws(() => center.appendChange({ ...first, value: { text: "different" } }), /different value/);
  assert.equal(center.lessonState("lesson-a").changes.length, 2);
  assert.equal(center.lessonState("lesson-a").records[0].value.text, "later");
});

test("a change cannot use a revision from a different lesson or record, and snapshots cannot mutate saved evidence", () => {
  const center = centerWithTwoLessons();
  const input = edit("a-note", "lesson-a", "ipad", "notes", { text: "preserved" });
  const reply = center.appendChange(input);
  assert.throws(() => center.appendChange(edit("wrong-lesson", "lesson-b", "iphone", "notes", { text: "other" }, "a-note")), /different record/);
  assert.throws(() => center.appendChange(edit("wrong-record", "lesson-a", "iphone", "attendance", { present: true }, "a-note")), /different record/);
  reply.request.value.text = "changed response";
  input.value.text = "changed input";
  center.lessonState("lesson-a").records[0].value.text = "changed snapshot";
  assert.equal(center.lessonState("lesson-a").records[0].value.text, "preserved");
  assert.equal(center.lessonState("lesson-a").latestVersion, 1);
  assert.equal(center.lessonState("lesson-b").latestVersion, 0);
});
