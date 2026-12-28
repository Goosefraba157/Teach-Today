(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const fileInput = byId("backup-file");
  const groupFilter = byId("group-filter");
  const studentFilter = byId("student-filter");
  const results = byId("results");
  const tabs = [...document.querySelectorAll("[data-view]")];
  const viewTitles = { lessons: "Lessons", students: "Student records", attendance: "Attendance" };
  const pageSize = 20;
  const maxFileSize = 64 * 1024 * 1024;
  const list = value => Array.isArray(value) ? value : [];
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => value && Object.hasOwn(value, key) ? value[key] : undefined;
  const text = value => typeof value === "string" ? value.trim() : "";
  let model = null;
  let request = 0;
  let selectedView = "lessons";
  let shown = pageSize;
  let studentOptions = [];

  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function timestamp(value) {
    const raw = text(value);
    if (!raw) return NaN;
    return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw);
  }

  function displayDate(value, withTime = false) {
    const time = timestamp(value);
    if (!Number.isFinite(time)) return "Date not saved";
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium", ...(withTime ? { timeStyle: "short" } : {})
    }).format(time);
  }

  function dateOf(record) {
    return record.sessionDate || record.scheduledDate || record.date || record.displayDate || record.savedAt || record.createdAt;
  }

  function shortName(name) {
    const parts = text(name).split(/\s+/).filter(Boolean);
    const initial = parts.at(-1)?.match(/[\p{L}\p{N}]/u)?.[0];
    return parts.length > 1 && initial ? `${parts[0]} ${initial.toLocaleUpperCase()}.` : parts[0] || "Student";
  }

  function loadBackup(content) {
    let artifact;
    try { artifact = JSON.parse(content); }
    catch { throw new Error("This file could not be read as a Teach Today backup."); }
    const state = artifact?.appState;
    if (artifact?.kind !== "TeachTodayBackup" || artifact.version !== 3 || artifact.source?.type !== "local-device-state"
        || artifact.source.mode !== "stage-local" || !object(state)) {
      throw new Error("Choose a Daily, Weekly or Monthly JSON backup made by the iPad Stage app.");
    }
    if (!Number.isFinite(timestamp(artifact.exportedAt)) || !Array.isArray(state.groups)
        || !Array.isArray(state.masterRecords) || !Array.isArray(state.rosterStudents)
        || state.groups.some(group => !object(group) || !text(group.id))
        || new Set(state.groups.map(group => group.id)).size !== state.groups.length) {
      throw new Error("The checkpoint is missing its saved date or classroom records.");
    }
    const counts = {
      groups: state.groups.length, rosterStudents: state.rosterStudents.length, masterRecords: state.masterRecords.length,
      lessons: state.groups.reduce((count, group) => count + list(group.history).length, 0),
      attendanceSessions: Object.values(state.attendanceSessions || {}).reduce((count, days) => count + Object.keys(days || {}).length, 0),
      historicalWrsReviewNotes: list(state.historicalWrsReviewNotes).length
    };
    if (!Object.entries(counts).every(([key, count]) => own(artifact.evidenceSummary, key) === count)) {
      throw new Error("The backup’s saved record counts do not match. Choose another verified iPad backup.");
    }
    return { exportedAt: artifact.exportedAt, counts, comparison: comparisonRows(state), ...project(state) };
  }

  function project(state) {
    const groups = new Map(state.groups.map(group => [group.id, group]));
    const roster = new Map(state.rosterStudents.filter(row => object(row) && text(row.studentId)).map(row => [row.studentId, row]));
    const members = [];
    function student(groupId, id, name) {
      const group = groups.get(groupId);
      const stableId = text(id) || text(own(group?.studentIds, name));
      const rosterRow = roster.get(stableId);
      const savedName = rosterRow?.displayName || rosterRow?.name || name;
      return {
        key: stableId ? `id:${stableId}` : `group:${groupId}:${text(name).toLocaleLowerCase()}`,
        label: shortName(savedName), groupId
      };
    }
    for (const group of groups.values()) {
      for (const name of list(group.students)) if (text(name)) members.push(student(group.id, "", name));
    }
    const lessons = [];
    const students = [];
    const attendance = [];
    const charts = new Set();
    function evidence(kind, record, groupId) {
      if (!object(record)) return;
      const who = student(groupId, record.studentId, record.student || record.studentName || record.name);
      members.push(who);
      students.push({ kind, record, groupId, who, date: dateOf(record) });
    }
    for (const row of state.masterRecords) {
      if (!object(row)) continue;
      const groupId = row.groupIdAtTime || row.groupId || row.homeGroupIdAtTime || "";
      const kind = row.type === "soundsDrill" ? "Sound drill" : row.chartHalf || row.wordlistPage || list(row.wordRecords).length ? "Charting" : "Assessment";
      if (text(row.id)) charts.add(row.id);
      evidence(kind, row, groupId);
    }
    for (const row of list(state.readingFluencyRecords)) {
      if (row?.clearedAt || row?.assessmentStatus === "cleared") continue;
      evidence("Reading fluency", row, row?.groupId || "");
    }
    for (const group of groups.values()) {
      for (const plan of list(group.history).filter(object)) {
        const lesson = list(plan.lessons)[0];
        lessons.push({ record: plan, lesson, groupId: group.id, date: plan.lessonStartDate || dateOf(lesson || {}) || dateOf(plan) });
      }
      for (const row of list(group.chartResults)) if (!charts.has(row?.recordId)) evidence("Chart summary", row, group.id);
      for (const row of list(group.encodingObservations)) evidence("Encoding observation", row, group.id);
      for (const row of list(group.dictationMisses)) evidence("Dictation record", row, group.id);
    }
    for (const [groupId, days] of Object.entries(state.attendanceSessions || {})) {
      if (!object(days)) continue;
      for (const [date, session] of Object.entries(days)) {
        if (!object(session)) continue;
        const marks = new Map();
        for (const [name, value] of Object.entries(session.attendance || {})) {
          if (typeof value !== "boolean") continue;
          const who = student(groupId, "", name);
          marks.set(who.key, { who, value });
        }
        for (const [id, value] of Object.entries(session.attendanceByStudentId || {})) {
          if (typeof value !== "boolean") continue;
          const previous = marks.get(`id:${id}`);
          const who = previous?.who || student(groupId, id, "");
          marks.set(who.key, { who, value });
        }
        const entries = [...marks.values()];
        members.push(...entries.map(row => row.who));
        attendance.push({ record: session, groupId, date, marks: entries });
      }
    }
    for (const rows of [lessons, students, attendance]) rows.sort((a, b) => (timestamp(b.date) || 0) - (timestamp(a.date) || 0));
    return { groups, members, lessons, students, attendance, defaultGroup: groups.has(state.selectedGroupId) ? state.selectedGroupId : "" };
  }

  function valueLine(body, label, value, className) {
    const content = typeof value === "number" ? String(value) : text(value);
    if (!content) return;
    const line = element("p", "", className);
    if (label) line.append(element("strong", `${label} `));
    line.append(document.createTextNode(content));
    body.append(line);
  }

  function valuesList(body, values) {
    if (!values.length) return;
    const items = element("ul");
    for (const value of values) items.append(element("li", value));
    body.append(items);
  }

  function spellingChoices(details) {
    const parts = list(details?.parts).filter(object).map(part => [
      text(part.expected), part.omitted ? "omitted" : text(part.written) || text(part.said) || text(part.heard) || "marked"
    ].filter(Boolean).join(" → "));
    for (const item of list(details?.insertions).filter(object)) {
      parts.push(`Added ${text(item.written) || text(item.said) || text(item.heard) || "marked insertion"}`);
    }
    return parts.join(" · ");
  }

  function lessonCard(row, body) {
    const { record, lesson } = row;
    const number = record.lessonNumber || lesson?.lessonSequence;
    valueLine(body, "Substep", lesson?.substep || record.substep);
    valueLine(body, "Teacher note", record.wrapUp?.note || record.notes, "note");
    valueLine(body, "Next step", record.wrapUp?.recommendation, "note");
    valueLine(body, "Lesson plan", lesson?.scriptText, "note");
    return { title: number ? `Lesson ${number}` : text(record.title) || "Saved lesson", secondary: text(record.status) };
  }

  function studentCard(row, body) {
    const { record, kind, who } = row;
    const score = Number.isFinite(record.correct) ? `${record.correct}${Number.isFinite(record.total) ? ` / ${record.total}` : ""}` : "";
    valueLine(body, "Score", score);
    valueLine(body, "Seconds", record.seconds);
    valueLine(body, "Words correct per minute", record.wcpm);
    valueLine(body, "Reader page", record.wordlistPage || record.page);
    valueLine(body, "Passage", record.passageTitle || record.source?.passageTitle);
    valueLine(body, "Observed item", record.item);
    valueLine(body, "Recorded spelling", spellingChoices(record.spellingDetails));
    valueLine(body, "Note", record.notes || record.note, "note");
    valueLine(body, "Recommendation", record.recommendation);
    const markedWords = list(record.wordRecords).filter(word => object(word) && (word.said || word.decodingDetails || word.correct === false) && (!record.chartHalf || word.section === record.chartHalf));
    if (markedWords.length) {
      valuesList(body, markedWords.map(word => [text(word.word), word.said && `said ${text(word.said)}`, spellingChoices(word.decodingDetails)].filter(Boolean).join(" · ")));
    } else {
      valueLine(body, "Missed items", [...list(record.wrongWords), ...list(record.misses)].map(text).filter(Boolean).join(", "));
    }
    return { title: `${who.label} · ${kind}`, secondary: [text(record.substep), text(record.category), score && `${score} correct`].filter(Boolean).join(" · ") };
  }

  function attendanceCard(row, body, key) {
    const status = row.record.status === "no-session" ? "No session" : row.record.status === "confirmed" ? "Confirmed" : "Unconfirmed";
    const marks = row.marks.filter(mark => !key || mark.who.key === key);
    valuesList(body, marks.map(mark => `${mark.who.label} · ${mark.value ? "Present" : "Absent"}`));
    valueLine(body, "Group-day note", row.record.note, "note");
    valueLine(body, "Lessons", list(row.record.lessonNumbers).filter(number => typeof number === "number" || typeof number === "string").join(", "));
    return { title: status, secondary: marks.length ? `${marks.length} marked` : "" };
  }

  function card(row, key) {
    const details = element("details", "", "record");
    const summary = element("summary");
    const body = element("div", "", "record-body");
    const { title, secondary } = selectedView === "lessons" ? lessonCard(row, body)
      : selectedView === "students" ? studentCard(row, body) : attendanceCard(row, body, key);
    const groupName = text(model.groups.get(row.groupId)?.name) || "Group not linked";
    summary.append(element("strong", title), element("span", [displayDate(row.date), groupName, secondary].filter(Boolean).join(" · "), "record-meta"));
    details.append(summary);
    if (body.childNodes.length) details.append(body);
    else details.append(element("p", "No additional details were saved.", "record-body"));
    return details;
  }

  function selectedGroup() { return [...model.groups.keys()][Number(groupFilter.value) - 1] || ""; }

  function renderStudents() {
    const groupId = selectedGroup();
    const students = new Map();
    for (const person of model.members) {
      if ((!groupId || groupId === person.groupId) && !students.has(person.key)) students.set(person.key, person);
    }
    studentOptions = [...students.values()].sort((a, b) => a.label.localeCompare(b.label));
    studentFilter.replaceChildren(new Option("All students", "0"), ...studentOptions.map((person, index) => new Option(person.label, String(index + 1))));
  }

  function render() {
    const groupId = selectedGroup();
    const key = selectedView === "lessons" ? "" : studentOptions[Number(studentFilter.value) - 1]?.key;
    const rows = model[selectedView].filter(row => (!groupId || row.groupId === groupId)
      && (!key || row.who?.key === key || row.marks?.some(mark => mark.who.key === key)));
    byId("student-label").hidden = selectedView === "lessons";
    byId("result-title").textContent = viewTitles[selectedView];
    byId("result-count").textContent = rows.length ? `Showing ${Math.min(shown, rows.length)} of ${rows.length}` : "0 saved";
    byId("show-more").hidden = rows.length <= shown;
    results.replaceChildren(...(rows.length ? rows.slice(0, shown).map(row => card(row, key)) : [element("p", "No saved entries for this selection.", "empty")]));
    for (const button of tabs) button.setAttribute("aria-pressed", String(button.dataset.view === selectedView));
  }

  function message(value, error = false) {
    const status = byId("file-status");
    status.textContent = value;
    status.dataset.error = String(error);
    status.hidden = !value;
  }

  // Only stable IDs participate. Names are for display and never become join keys.
  function comparisonRows(state) {
    const rows = new Map();
    let uncovered = 0;
    const roster = new Map(state.rosterStudents.filter(object).map(row =>
      [row.studentId, shortName(row.displayName || row.name)]));
    const student = id => roster.get(id) || "Student";
    function add(key, label, fields) {
      const id = JSON.stringify(key);
      rows.set(id, rows.has(id) ? null : { label, fields });
    }
    for (const kind of ["masterRecords", "readingFluencyRecords"]) {
      for (const row of list(state[kind])) {
        if (!text(row?.id)) { uncovered++; continue; }
        const label = kind === "masterRecords" ? "Score" : "Fluency";
        add([kind, row.id], student(row.studentId) + " · " + label + " · " + displayDate(dateOf(row)), row);
      }
    }
    for (const group of state.groups) {
      for (const row of list(group.history)) {
        if (!text(row?.id)) { uncovered++; continue; }
        add(["lesson", group.id, row.id], "Lesson " + (row.lessonNumber || "") + " · " + displayDate(dateOf(row)), row);
      }
      for (const [day, session] of Object.entries(own(state.attendanceSessions, group.id) || {})) {
        const marks = new Map();
        const aliases = new Set();
        const ids = group.studentIds || {};
        for (const [name, present] of Object.entries(session?.attendance || {})) {
          const id = text(own(ids, name));
          if (!id || typeof present !== "boolean" || aliases.has(id)
              || Object.values(ids).filter(value => value === id).length !== 1) {
            uncovered++;
            continue;
          }
          aliases.add(id);
          marks.set(id, present);
        }
        for (const [id, present] of Object.entries(session?.attendanceByStudentId || {})) {
          if (!text(id) || typeof present !== "boolean") { uncovered++; continue; }
          // Stable marks are authoritative, as in the attendance viewer.
          if (marks.has(id) && marks.get(id) !== present) uncovered++;
          marks.set(id, present);
        }
        for (const [id, present] of marks) {
          add(["attendance", group.id, day, id], student(id) + " · " + displayDate(day), { present });
        }
      }
    }
    for (const [groupId, days] of Object.entries(state.attendanceSessions || {})) {
      if (!state.groups.some(group => group.id === groupId)) uncovered += Object.keys(days || {}).length;
    }
    return { rows, uncovered };
  }

  function compareCopies(first, second) {
    const [before, after] = [first, second].sort((a, b) => timestamp(a.exportedAt) - timestamp(b.exportedAt));
    if (timestamp(before.exportedAt) === timestamp(after.exportedAt)) throw new Error("Choose two different backup times.");
    const rows = [];
    const visible = new Set(["correct", "total", "wcpm", "present", "status", "lessonNumber", "scheduledDate"]);
    const format = value => value === undefined ? "unset" : value === true ? "yes" : value === false ? "no" : String(value).slice(0, 60);
    let missing = before.comparison.uncovered + after.comparison.uncovered;
    for (const id of new Set([...before.comparison.rows.keys(), ...after.comparison.rows.keys()])) {
      const a = before.comparison.rows.get(id), b = after.comparison.rows.get(id);
      if (a === null || b === null) { missing++; continue; }
      if (!a || !b) { rows.push((a || b).label + (a ? " · Only in earlier copy" : " · Only in later copy")); continue; }
      const changed = [];
      for (const field of new Set([...Object.keys(a.fields), ...Object.keys(b.fields)])) {
        const left = own(a.fields, field), right = own(b.fields, field);
        if (JSON.stringify(left) === JSON.stringify(right)) continue;
        if (visible.has(field)) changed.push(field + " " + format(left) + " → " + format(right));
        else if (!/id$|name|student|savedAt|updatedAt/i.test(field)) changed.push(field + " changed");
      }
      if (changed.length) rows.push(b.label + " · " + changed.join(", "));
    }
    byId("compare-summary").textContent = displayDate(before.exportedAt, true) + " → " + displayDate(after.exportedAt, true)
      + (missing ? " · Incomplete comparison. " + missing + " unresolved marks or records. Review both copies." : "")
      + (missing && !rows.length ? "" : " · " + rows.length + " differences in compared records") + (rows.length > 200 ? " (first 200 shown)" : "");
    byId("compare-results").replaceChildren(...rows.slice(0, 200).map(row => element("li", row)));
  }

  function clearComparison() {
    byId("compare-file").value = "";
    byId("compare-results").replaceChildren();
    byId("compare-summary").textContent = "";
    byId("compare-panel").open = false;
  }

  byId("compare-file").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file || !model) return;
    const current = ++request;
    event.target.value = "";
    byId("compare-results").replaceChildren();
    byId("compare-summary").textContent = "Comparing copies…";
    try {
      if (file.size > maxFileSize) throw new Error("Choose a smaller backup.");
      const content = await file.text();
      if (current === request) compareCopies(model, loadBackup(content));
    } catch (error) {
      if (current === request) byId("compare-summary").textContent = error.message;
    }
  });

  function showBackup(next) {
    clearComparison();
    model = next;
    shown = pageSize;
    selectedView = "lessons";
    groupFilter.replaceChildren(new Option("All groups", "0"), ...[...model.groups.values()].map((group, index) =>
      new Option([text(group.name) || "Group", text(group.schoolYearId)].filter(Boolean).join(" · "), String(index + 1))));
    groupFilter.value = String([...model.groups.keys()].indexOf(model.defaultGroup) + 1);
    renderStudents();
    const created = byId("backup-date");
    created.textContent = displayDate(model.exportedAt, true);
    created.dateTime = model.exportedAt;
    byId("backup-counts").textContent = `${model.counts.groups} groups · ${model.counts.lessons} saved lessons · ${model.counts.attendanceSessions} attendance entries`;
    byId("file-label").textContent = "Open another backup";
    byId("backup-view").hidden = false;
    render();
  }

  function closeBackup() {
    request += 1;
    clearComparison();
    model = null;
    studentOptions = [];
    fileInput.value = "";
    results.replaceChildren();
    groupFilter.replaceChildren();
    studentFilter.replaceChildren();
    byId("backup-date").textContent = "";
    byId("backup-date").removeAttribute("datetime");
    byId("backup-counts").textContent = "";
    byId("result-count").textContent = "";
    byId("backup-view").hidden = true;
    byId("file-label").textContent = "Open backup";
    message("");
  }

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const current = ++request;
    message("Opening backup…");
    try {
      if (file.size > maxFileSize) throw new Error("This backup is too large for this viewer. Open it on a computer using your regular Teach Today tools.");
      const content = await file.text();
      if (current !== request) return;
      showBackup(loadBackup(content));
      message("");
    } catch (error) {
      if (current === request) message(`${error.message || "Could not open this backup."}${model ? " The previous backup is still open." : ""}`, true);
    } finally {
      if (current === request) fileInput.value = "";
    }
  });

  for (const tab of tabs) tab.addEventListener("click", () => { selectedView = tab.dataset.view; shown = pageSize; render(); });
  groupFilter.addEventListener("change", () => { shown = pageSize; renderStudents(); render(); });
  studentFilter.addEventListener("change", () => { shown = pageSize; render(); });
  byId("show-more").addEventListener("click", () => { shown += pageSize; render(); });
  byId("close-backup").addEventListener("click", () => { closeBackup(); fileInput.focus(); });
  window.addEventListener("pagehide", closeBackup);
})();
