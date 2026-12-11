const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const calendar = require("../attendance-calendar.js");
const attendanceExport = require("../attendance-export.js");

const source = fs.readFileSync("teach-today.js", "utf8");
const start = source.indexOf("function ttPulloutAttendanceUpdate(");
const end = source.indexOf("function ttTodaysAttendance(", start);
const makeContext = (globals = {}) => {
  const context = vm.createContext(globals);
  vm.runInContext(source.slice(start, end), context);
  return context;
};
const clone = structuredClone;
const day = "2026-12-09";
const now = "2026-12-09T15:00:00Z";
const identity = { date: day, planId: "p1", lessonNumber: 1, part: "1" };
const roster = [
  { studentId: "a", name: "Test A", names: ["Test A", "Previous A"] },
  { studentId: "b", name: "Test B", names: ["Test B"] },
  { studentId: "c", name: "Test C", names: ["Test C"] }
];
const group = { id: "g1", name: "Group 1", schoolYearId: "2026-2027", students: roster.map(entry => entry.name),
  studentIds: Object.fromEntries(roster.map(entry => [entry.name, entry.studentId])),
  history: [{ id: identity.planId, lessons: [{ substep: "1.6" }] }] };

test("two individual pullouts build one ledger without assigning anyone else's attendance", () => {
  const { ttPulloutAttendanceUpdate } = makeContext();
  const first = ttPulloutAttendanceUpdate(null, null, roster[0], identity, roster, now).session;
  const firstBefore = clone(first);
  const second = ttPulloutAttendanceUpdate(first, first.attendance, roster[1], { ...identity, part: "2" }, roster, now).session;
  assert.deepEqual(clone(first), firstBefore);
  assert.deepEqual(clone(second.attendanceByStudentId), { a: true, b: true });
  assert.deepEqual(clone(second.lessonParts), ["1", "2"]);
  assert.equal(second.partialAttendance, true);
  const state = { activeSchoolYearId: group.schoolYearId, groups: [group], attendanceSessions: { g1: { [day]: second } } };
  const exported = attendanceExport.build(state, [{ id: "1.6", title: "Synthetic targets" }], { start: day, end: day });
  assert.deepEqual(exported.rows[2], ["12/09/2026", "1.6 - Synthetic targets", "1.6 - Synthetic targets", ""]);
  assert.equal(calendar.review(state, group.schoolYearId, day, "2026-12-10").resolved, 0);
  assert.equal(ttPulloutAttendanceUpdate(second, null, roster[0], identity, roster, now).alreadyPresent, true);
});

test("individual attendance preserves explicit absences and refuses ambiguous lesson links", () => {
  const { ttPulloutAttendanceUpdate } = makeContext();
  const existing = { status: "confirmed", planIds: [identity.planId], note: "Group note",
    attendance: { "Test B": false, "Test C": false }, attendanceByStudentId: { b: false, c: false } };
  const updated = ttPulloutAttendanceUpdate(existing, null, roster[0], identity, roster, now).session;
  assert.deepEqual(clone(updated.attendanceByStudentId), { a: true, b: false, c: false });
  assert.equal(updated.note, existing.note);
  assert.equal(updated.partialAttendance, false);
  for (const candidate of [
    { ...existing, status: "no-session" },
    { ...existing, planIds: ["different-plan"] },
    { ...existing, attendance: { "Previous A": false } },
    { ...existing, planIds: [] }
  ]) {
    assert.equal(ttPulloutAttendanceUpdate(candidate, null, roster[0], identity, roster, now).conflict, true);
  }
});

test("a failed individual attendance write rolls back both maps and can be retried", async () => {
  const { ttPulloutAttendanceUpdate } = makeContext();
  const previous = ttPulloutAttendanceUpdate(null, null, roster[0], identity, roster, now).session;
  const sessions = { [day]: previous };
  const records = { [day]: clone(previous.attendance) };
  const failure = [];
  let saves = 0;
  const pullout = { studentId: "b", date: day };
  const context = makeContext({
    ttPulloutAttendanceSaving: false, ttAudienceChanging: false, ttStudentLessonProgressSaving: false, ttLessonCompletionInFlight: null,
    ttActiveGroup: () => group, ttCurrentPlan: () => group.history[0], ttContinuityPlan: () => true,
    ttCurrentPullout: () => pullout, ttPulloutRoster: () => roster, ttTeachingStudentEntries: () => roster,
    ttSetNativeProjectionMode: () => {}, ttPlanLessonNumber: () => 1, ttLongLessonDate: () => day,
    ttLesson: group.history[0].lessons[0], ttGroupDay: "1", window: { confirm: () => true },
    ttEnsureStageStorageReady: async () => true, ttAttendanceSession: () => sessions[day],
    appState: { attendanceSessions: { g1: sessions }, attendanceRecords: { g1: records } },
    saveState: async () => { if (++saves === 1) throw Error("Synthetic storage failure"); },
    ttShowBackupToast: message => failure.push(message),
    ttRenderAttendancePanel: () => {}, ttRenderWrapUpPanel: () => {}, ttUpdateAttendanceReminder: () => {}
  });
  await context.ttMarkPulloutPresent();
  assert.equal(sessions[day], previous);
  assert.deepEqual(records[day], { "Test A": true });
  assert.match(failure[0], /could not be saved/);
  await context.ttMarkPulloutPresent();
  assert.deepEqual(clone(sessions[day].attendanceByStudentId), { a: true, b: true });
  assert.deepEqual(clone(records[day]), { "Test A": true, "Test B": true });
});

function progressContext(globals = {}) {
  const context = vm.createContext(globals);
  const start = source.indexOf("const ttStudentLessonPortions");
  const end = source.indexOf("function ttRenderStudentProgressButtons", start);
  vm.runInContext(source.slice(start, end), context);
  return context;
}

test("badges distinguish confirmed completion, linked work, and unknown progress", () => {
  const { ttStudentLessonProgressModel } = progressContext();
  const lesson = { id: "lesson", lessonType: "group", completedSections: { section4: "done", section8: "done" } };
  const plan = { id: "p1", lessons: [lesson], individualProgress: {
    lesson: { a: { reading: true, dictation: true }, b: { reading: true } },
    sibling: { c: { reading: true, dictation: true } }
  } };
  const teachingGroup = { ...group, dictationMisses: [
    { studentId: "b", lessonId: "lesson", planId: "p1" },
    { studentId: "c", lessonId: "sibling", planId: "p1" },
    { studentId: "c", day, student: "Test C" }
  ] };
  const charting = [
    { studentId: "c", lessonId: "lesson", planId: "p1", groupId: "other", wordlistPage: 94 },
    { studentId: "c", lessonId: "lesson", planId: "other", groupId: group.id, wordlistPage: 94 },
    { student: "Test C", lessonId: "lesson", planId: "p1", groupId: group.id, wordlistPage: 94 },
    { studentId: "d", lessonId: "lesson", planId: "p1", groupId: group.id, wordlistPage: 94 }
  ];
  const byStudent = ttStudentLessonProgressModel(teachingGroup, lesson, plan, charting);
  assert.equal(byStudent("a").state, "complete");
  assert.equal(byStudent("b").label, "✓ Reading done · Dictation work saved");
  assert.equal(byStudent("c").state, "empty");
  assert.equal(byStudent("d").label, "Reading work saved");
  const flash = { ...lesson, lessonType: "flash", flashSections: ["1", "4"] };
  const flashProgress = ttStudentLessonProgressModel(teachingGroup, flash, plan, charting);
  assert.equal(flashProgress("b").state, "complete");
});

test("recording and undoing a portion saves only that student and rolls back on failure", async () => {
  const lesson = { id: "lesson", lessonType: "full", completedSections: {} };
  const individualProgress = { lesson: { a: { reading: true } }, previous: { b: { reading: true, dictation: true } } };
  const plan = { id: "p1", status: "In progress", lessons: [lesson], individualProgress };
  const teachingGroup = { ...group, history: [plan] };
  const appState = { activeSchoolYearId: group.schoolYearId, attendanceSessions: { g1: { [day]: { status: "confirmed" } } } };
  const beforeAttendance = clone(appState.attendanceSessions);
  let writes = 0;
  const context = progressContext({
    appState, ttStudentLessonProgressSaving: false, ttAudienceChanging: false,
    ttPulloutAttendanceSaving: false, ttLessonCompletionInFlight: null,
    ttContinuityPlan: () => ({ group: teachingGroup, plan, lesson }),
    ttAttendanceKey: () => day, ttPulloutRoster: () => roster, ttEnsureStageStorageReady: async () => true,
    saveState: async () => { if (++writes === 1) throw Error("Synthetic storage failure"); }
  });
  const save = (id, portion, value) => context.ttSaveStudentLessonProgress(teachingGroup, lesson, plan, id, portion, value);
  await assert.rejects(save("b", "dictation", true), /failure/);
  assert.equal(plan.individualProgress, individualProgress);
  assert.equal(await save("b", "dictation", true), true);
  assert.deepEqual(clone(plan.individualProgress.lesson), { a: { reading: true }, b: { dictation: true } });
  assert.equal(await save("b", "dictation", false), true);
  assert.equal(plan.individualProgress.lesson.b.dictation, false);
  assert.equal(await save("missing", "reading", true), false);
  assert.equal(plan.status, "In progress");
  assert.deepEqual(lesson.completedSections, {});
  assert.deepEqual(appState.attendanceSessions, beforeAttendance);
  assert.deepEqual(clone(plan.individualProgress.previous), individualProgress.previous);
});
