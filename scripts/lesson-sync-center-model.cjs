"use strict";

// A local, in-memory model of the proposed Sync Center transaction semantics.
// It is intentionally independent of Teach Today runtime, storage and Firebase.
const { clone, equal } = require("../sync-safety.js");

function requireId(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} is required`);
  return value;
}

function counterKey(schoolYearId, groupId) {
  return JSON.stringify([schoolYearId, groupId]);
}

function uniqueIds(values, label) {
  if (!Array.isArray(values)) throw new Error(`${label} must be an array`);
  const checked = values.map(value => requireId(value, label));
  if (new Set(checked).size !== checked.length) throw new Error(`${label} contains duplicates`);
  return checked.sort();
}

function lessonRegistrationRequest(input) {
  const request = {
    lessonId: requireId(input.lessonId, "Lesson ID"),
    schoolYearId: requireId(input.schoolYearId, "School year ID"),
    groupId: requireId(input.groupId, "Host group ID"),
    guestGroupIds: uniqueIds(input.guestGroupIds ?? [], "Guest group ID"),
    scheduledDate: requireId(input.scheduledDate, "Scheduled date"),
    deviceId: requireId(input.deviceId, "Device ID")
  };
  if (request.guestGroupIds.includes(request.groupId)) throw new Error("Host group is already a participant");
  return request;
}

function lessonChangeRequest(input) {
  const request = {
    changeId: requireId(input.changeId, "Change ID"),
    lessonId: requireId(input.lessonId, "Lesson ID"),
    deviceId: requireId(input.deviceId, "Device ID"),
    recordId: requireId(input.recordId, "Record ID"),
    baseChangeId: input.baseChangeId === null ? null : requireId(input.baseChangeId, "Base change ID"),
    resolvesChangeIds: uniqueIds(input.resolvesChangeIds ?? [], "Conflict change ID"),
    value: clone(input.value)
  };
  if (!request.value || typeof request.value !== "object" || Array.isArray(request.value)) {
    throw new Error("Change must carry a record value");
  }
  return request;
}

function nextVersion(previous, label) {
  if (!Number.isSafeInteger(previous) || previous < 0 || previous === Number.MAX_SAFE_INTEGER) {
    throw new Error(`${label} is out of range`);
  }
  return previous + 1;
}

class LessonSyncCenterModel {
  #counters = new Map();
  #lessons = new Map();
  #changes = new Map();
  #deviceFocus = new Map();

  constructor(verifiedCounters = []) {
    for (const { schoolYearId, groupId, lastNumber } of verifiedCounters) {
      const key = counterKey(requireId(schoolYearId, "School year ID"), requireId(groupId, "Group ID"));
      if (!Number.isSafeInteger(lastNumber) || lastNumber < 0 || this.#counters.has(key)) {
        throw new Error("Invalid or duplicate verified lesson counter");
      }
      this.#counters.set(key, lastNumber);
    }
  }

  registerLesson(input) {
    const request = lessonRegistrationRequest(input);

    const existing = this.#lessons.get(request.lessonId);
    if (existing) {
      if (!equal(existing.registration.request, request)) throw new Error("Lesson ID already has a different registration");
      return clone(existing.registration);
    }

    // All participant counters and the reservation belong in one transaction.
    // Validate all next numbers before changing any counter.
    const allocations = [request.groupId, ...request.guestGroupIds].map(groupId => {
      const key = counterKey(request.schoolYearId, groupId);
      const number = nextVersion(this.#counters.get(key) ?? 0, "Lesson number");
      return { key, groupId, number };
    });
    const registration = {
      request,
      lessonNumbers: allocations.map(({ groupId, number }) => ({ groupId, number }))
    };
    for (const { key, number } of allocations) this.#counters.set(key, number);
    this.#lessons.set(request.lessonId, { registration, latestVersion: 0, heads: new Map(), changes: [], resolved: new Set() });
    return clone(registration);
  }

  setDeviceFocus(deviceId, lessonId) {
    requireId(deviceId, "Device ID");
    if (lessonId === null) {
      this.#deviceFocus.delete(deviceId);
      return;
    }
    if (!this.#lessons.has(lessonId)) throw new Error("Lesson must be registered");
    this.#deviceFocus.set(deviceId, lessonId);
  }

  deviceFocus() {
    return [...this.#deviceFocus].map(([deviceId, lessonId]) => ({ deviceId, lessonId }));
  }

  appendChange(input) {
    const request = lessonChangeRequest(input);

    const existing = this.#changes.get(request.changeId);
    if (existing) {
      if (!equal(existing.request, request)) throw new Error("Change ID already has a different value");
      return clone(existing);
    }
    const lesson = this.#lessons.get(request.lessonId);
    if (!lesson) return { status: "waiting-for-registration" };
    if (request.baseChangeId) {
      const base = this.#changes.get(request.baseChangeId);
      if (!base) return { status: "waiting-for-dependency" };
      if (base.request.lessonId !== request.lessonId || base.request.recordId !== request.recordId) {
        throw new Error("Base change belongs to a different record");
      }
    }
    for (const changeId of request.resolvesChangeIds) {
      const conflict = this.#changes.get(changeId);
      if (!conflict) return { status: "waiting-for-dependency" };
      if (conflict.status !== "conflict" || conflict.request.lessonId !== request.lessonId
          || conflict.request.recordId !== request.recordId || lesson.resolved.has(changeId)) {
        throw new Error("Resolution must refer to an unresolved conflict on the same record");
      }
    }

    // Separate record heads prevent changes to unrelated students or sections
    // from contending with each other. A stale base becomes preserved evidence.
    const previousHead = lesson.heads.get(request.recordId) || null;
    const version = nextVersion(lesson.latestVersion, "Lesson version");
    const status = previousHead === request.baseChangeId ? "applied" : "conflict";
    const change = { request, version, status, previousHead };
    lesson.latestVersion = version;
    lesson.changes.push(change);
    this.#changes.set(request.changeId, change);
    if (status === "applied") {
      lesson.heads.set(request.recordId, request.changeId);
      for (const changeId of request.resolvesChangeIds) lesson.resolved.add(changeId);
    }
    return clone(change);
  }

  lessonState(lessonId) {
    const lesson = this.#lessons.get(lessonId);
    if (!lesson) return null;
    return clone({
      registration: lesson.registration,
      latestVersion: lesson.latestVersion,
      records: [...lesson.heads].map(([recordId, changeId]) => ({ recordId, changeId, value: this.#changes.get(changeId).request.value })),
      changes: lesson.changes,
      unresolvedConflicts: lesson.changes.filter(change => change.status === "conflict" && !lesson.resolved.has(change.request.changeId))
    });
  }
}

module.exports = { LessonSyncCenterModel, lessonRegistrationRequest, lessonChangeRequest, nextVersion };
