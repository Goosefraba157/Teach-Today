"use strict";

const { createHash, randomUUID } = require("node:crypto");
const { assertDemoEnvironment } = require("./service.cjs");

function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

// A deliberately narrow, synthetic-only bridge. The existing V1 checkpoint
// remains the authoritative, complete recovery copy. No app state is updated.
function lessonEvidenceFromCheckpoint(checkpoint, { groupId, planId, lessonId, deviceId }) {
  assertDemoEnvironment();
  if (typeof checkpoint.content !== "string" || sha256(checkpoint.content) !== checkpoint.sha256) {
    throw new Error("Checkpoint bytes did not verify");
  }
  const artifact = JSON.parse(checkpoint.content);
  if (artifact.kind !== "TeachTodayBackup" || artifact.version !== 3 || artifact.source?.type !== "local-device-state"
      || !["stage-local", "browser-local"].includes(artifact.source.mode)) throw new Error("Expected a local V1 recovery checkpoint");
  const state = artifact.appState;
  if (state?.groups?.length !== 1 || !state.groups[0].isDemoGroup || !groupId.startsWith("fictional-")
      || !state.rosterStudents?.every(student => student.isDemoStudent === true)) {
    throw new Error("This bridge accepts only the isolated fictional classroom");
  }
  const group = state.groups[0];
  const plans = (group.history || []).filter(plan => plan.id === planId);
  if (group.id !== groupId || plans.length !== 1 || plans[0].lessons?.length !== 1) throw new Error("The selected lesson is unavailable or ambiguous");
  const plan = plans[0];
  const sourceLessonId = plan.lessons[0].id;
  if (!sourceLessonId) throw new Error("The selected lesson has no permanent V1 identity");

  function belongs(record) {
    const match = record.planId === plan.id || record.lessonId === sourceLessonId;
    if (match && ((record.planId && record.planId !== plan.id) || (record.lessonId && record.lessonId !== sourceLessonId))) {
      throw new Error("Selected lesson evidence has inconsistent links");
    }
    return match;
  }

  const charting = (state.masterRecords || []).filter(record => record.groupId === group.id && belongs(record));
  const chartIds = new Set(charting.map(record => record.id));
  const summaries = (group.chartResults || []).filter(record => chartIds.has(record.recordId));
  if (summaries.some(record => record.planId && record.planId !== plan.id)) throw new Error("Chart summary has inconsistent lesson links");
  const encoding = (group.encodingObservations || []).filter(belongs);
  const dictation = (group.dictationMisses || []).filter(belongs);
  const attendance = Object.entries(state.attendanceSessions?.[group.id] || {}).filter(([, record]) => record.planIds?.includes(plan.id));
  if (attendance.some(([, record]) => record.planIds.length !== 1)) throw new Error("Attendance with multiple lesson links needs review");

  const candidates = [
    ["plan", plan.id, plan],
    ...charting.map(record => ["chart", record.id, record]),
    ...summaries.map(record => ["chart-summary", record.recordId, record]),
    ...encoding.map(record => ["encoding", record.id, record]),
    ...dictation.map(record => ["dictation", record.id, record]),
    ...attendance.map(([date, record]) => ["attendance", date, record])
  ];
  const seen = new Set();
  const changes = candidates.map(([kind, id, record]) => {
    if (typeof id !== "string" || !id) throw new Error("Selected evidence has no stable source identity");
    const recordId = `${kind}-${sha256(id)}`;
    if (seen.has(recordId)) throw new Error("Selected evidence has a duplicate source identity");
    seen.add(recordId);
    return {
      changeId: randomUUID(), lessonId, deviceId, recordId, baseChangeId: null,
      value: { kind, sourceId: id, sourcePlanId: plan.id, sourceCheckpointSha256: checkpoint.sha256, json: JSON.stringify(record) }
    };
  });
  return {
    registration: { lessonId, deviceId, schoolYearId: group.schoolYearId, groupId, scheduledDate: plan.scheduledDate },
    changes
  };
}

module.exports = { sha256, lessonEvidenceFromCheckpoint };
