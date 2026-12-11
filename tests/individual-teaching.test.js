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
    ttPulloutAttendanceSaving: false, ttAudienceChanging: false, ttLessonCompletionInFlight: null,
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
