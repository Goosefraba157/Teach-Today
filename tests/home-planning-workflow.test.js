const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "TeachToday.html"), "utf8");
const source = fs.readFileSync(path.join(root, "teach-today.js"), "utf8");
const appSource = fs.readFileSync(path.join(root, "app.js"), "utf8");

function functionBody(name, nextName) {
  const start = source.indexOf(`function ${name}`);
  const end = nextName ? source.indexOf(`function ${nextName}`, start + 1) : source.length;
  assert.ok(start >= 0, `${name} exists`);
  assert.ok(end > start, `${name} has a bounded body`);
  return source.slice(start, end);
}

test("Home exposes one primary planning surface", () => {
  assert.match(html, /id="ttPlannerCustomizePanel" class="planner-customize-panel">/);
  assert.doesNotMatch(html, /id="ttPlannerCustomizeToggle"/);
  assert.doesNotMatch(html, /id="ttHomeOpenCurrent"/);
  assert.doesNotMatch(html, /id="ttStartLesson"/);
  assert.match(source, /id="ttPlannerOpen" class="preview-open-btn"[^>]*>Start Planned Lesson</);
  assert.doesNotMatch(source, /Continue where I left off/);
});

test("substep 4.1 exposes the closed-syllable discovery lesson", () => {
  assert.match(html, /id="ttOpenIntro41Discovery"[^>]*>Closed Syllable Discovery 4\.1</);
  assert.match(source, /intro41DiscoveryButton\.hidden = skill\.id !== "4\.1"/);
  assert.match(source, /function ttBuildIntro41Scenes\(\)/);
  assert.match(source, /TT_INTRO_41_CLOSED_WORDS = \["fix", "quack", "sent", "fast", "test", "cloth", "step", "list", "script", "fresh", "shrimp"\]/);
  assert.match(source, /kind: "double vowel"/);
  assert.match(source, /ttIntro21Variant = "discovery41"/);
  assert.match(source, /letter\.toLowerCase\(\) === "qu"/);
  assert.match(source, /layout: "syllable-board"/);
  assert.match(source, /TT_INTRO_41_VE_WORDS = \["late", "cake", "wide", "vote", "nine", "time", "rose", "like", "hole", "gave"\]/);
  assert.match(source, /function ttBuildIntro41VeExtensionScenes\(\)/);
  assert.match(source, /classes\.push\("macron"\)/);
  assert.match(source, /classes\.push\("silent-slash"\)/);
  assert.match(source, /consonantDigraphs = new Set\(\["ch", "ck", "ph", "sh", "th", "wh"\]\)/);
  assert.match(source, /classes\.push\("digraph"\)/);
  assert.match(source, /options\.veMarked \? "V-e" : "C"/);
});

test("Home planning snapshot is read-only and uses rendered charting pages", () => {
  assert.match(html, /id="ttPlannerLessonSnapshot"/);
  assert.match(html, /id="ttPlannerChartPreview"/);
  assert.doesNotMatch(html, /id="ttPlannerDuplicatePrevious"/);
  assert.doesNotMatch(html, /id="ttAssistantReadiness"/);
  const preview = functionBody("ttRenderPlannerChartPreview", "ttRenderPlannerLessonSnapshot");
  assert.match(source, /function ttPlannerChartImageSrc[\s\S]*rendered-pages\/reader/);
  assert.match(preview, /Viewing only/);
  assert.match(preview, /ttPlannerChartPreview = \{ key, page: pages\[nextIndex\] \}/);
  assert.doesNotMatch(preview, /saveState|ttPlannerDraft\.wordlist\s*=|ttBuildPlannerLesson/);
  const snapshot = functionBody("ttRenderPlannerLessonSnapshot", "ttBindLessonAssistantActions");
  assert.match(snapshot, /Open lesson · work completed so far/);
  assert.match(snapshot, /Last completed lesson/);
  assert.doesNotMatch(snapshot, /saveState|appState\s*=|\.history\s*=|ttBuildPlannerLesson/);
  assert.match(source, /function ttPlannerReviewRecommendation/);
  assert.match(source, /function ttPlannerEncodingItemsHtml/);
});

test("lesson planning uses one permanent start date with visible schedule warnings", () => {
  assert.match(source, /function ttLessonStartDateKey\(plan, lesson/);
  assert.match(source, /plan\?\.sessions\?\.\["1"\]\?\.date/);
  assert.match(source, /function ttSuggestedLessonStartDate\(group\)/);
  assert.match(source, /\[0, 5, 6\]\.includes\(ttDateFromKey\(today\)\.getDay\(\)\)/);
  assert.match(source, /while \(used\.has\(candidate\)\) candidate = ttNextInstructionDateKey\(candidate\)/);
  assert.match(source, /outside the usual Monday–Thursday teaching schedule/);
  assert.match(source, /Another lesson for this group already starts on this date/);
  assert.match(source, /class="home-lesson-date-long">\$\{escapeHtml\(ttLongLessonDate\(scheduledDate\)\)\}/);
  assert.match(source, /This date stays with the lesson on later teaching days and on its PDFs/);
  const edit = functionBody("ttBeginEditingOpenPlan", "ttDefaultSectionReviewSubsteps");
  assert.match(edit, /scheduledDate: plan \? ttLessonStartDateKey\(plan, lesson\)/);
  const build = functionBody("ttBuildPlannerLesson", "ttOpenPlannerPreviewSection");
  assert.match(build, /const originalStartDate = editingOpenPlan \? ttLessonStartDateKey\(openPlan, originalLesson\) : ""/);
  assert.match(build, /lesson\.lessonStartDate = originalStartDate \|\| scheduledDate/);
  const pdf = functionBody("ttWilsonLessonPlanData", "ttWilsonSection9PlanData");
  assert.match(pdf, /ttDateFromKey\(ttLessonStartDateKey\(plan, lesson\)\)/);
  const lastLesson = functionBody("ttPlannerLastLessonText", "ttFillPlannerCoreSelects");
  assert.match(lastLesson, /ttLongLessonDate\(lastPlan\.savedAt\).*ttLessonTime\(new Date\(lastPlan\.savedAt\)\)/s);
});

test("Home copies the lesson data actions without duplicating their records", () => {
  ["ttHomeSavedToggle", "ttHomeDataToggle", "ttHomeProfile"].forEach((id) => {
    assert.match(html, new RegExp(`id="${id}"`));
  });
  ["ttSavedPanel", "ttDataPanel"].forEach((id) => {
    assert.equal((html.match(new RegExp(`id="${id}"`, "g")) || []).length, 1, `${id} remains a single shared panel`);
  });
  assert.match(html, /id="ttHomeDataPanels" class="shared-data-panels home-data-panels"/);
  assert.match(source, /function ttMountSharedDataPanels\(hostId\)/);
  assert.match(source, /\["ttSavedToggle", "ttHomeSavedToggle"\]/);
  assert.match(source, /\["ttDataToggle", "ttHomeDataToggle"\]/);
  assert.match(source, /\["ttProfile", "ttHomeProfile"\]/);
  assert.match(source, /ttMountSharedDataPanels\("ttHomeDataPanels"\)/);
  assert.match(source, /ttMountSharedDataPanels\("ttLessonDataPanels"\)/);
});

test("an unfinished lesson hides and blocks the new-lesson planner", () => {
  const renderPlanner = functionBody("ttRenderPlannerPanel", "ttRenderPlannerCustomizeState");
  assert.match(renderPlanner, /const openPlan = group \? ttActiveOpenPlan\(group\) : null/);
  assert.match(renderPlanner, /panel\.hidden = !group \|\| Boolean\(openPlan\)/);
  assert.match(renderPlanner, /if \(!group \|\| openPlan\) return/);

  const buildLesson = functionBody("ttBuildPlannerLesson", "ttOpenPlannerPreviewSection");
  const guard = buildLesson.indexOf("const openPlan = ttActiveOpenPlan(group)");
  const groupMutation = buildLesson.indexOf("appState.selectedGroupId = group.id");
  assert.ok(guard >= 0 && groupMutation > guard, "the open-lesson guard runs before group or lesson mutation");
  assert.match(buildLesson.slice(guard, groupMutation), /return;/);
});

test("Home continuity uses direct fresh-ID actions without the iPad system confirm", () => {
  const continuity = functionBody("ttRenderHomeContinuity", "ttCreateDemoGroup");
  assert.match(source, /function ttContinuityPlan\(groupId, planId\)/);
  assert.match(source, /function ttContinuityRecord\(groupId, planId\)/);
  assert.match(source, /function ttResumeOpenPlanFromHome\(groupId, planId, sessionDate, choice = null\)/);
  assert.match(source, /function ttCompleteOpenPlanFromHome\(groupId, planId, nextDate\)/);
  assert.match(continuity, /data-continuity-confirm-close/);
  assert.match(continuity, /ttResumeOpenPlanFromHome\(group\.id, openPlan\.id/);
  assert.match(continuity, /ttCompleteOpenPlanFromHome\(group\.id, openPlan\.id, nextPlanDate\)/);
  assert.doesNotMatch(continuity, /if \(!confirm\(`Keep Lesson/);
  const completeAction = functionBody("ttCompleteOpenPlanFromHome", "ttResumeOpenPlanFromHome");
  assert.match(completeAction, /plan\.status = "Complete"/);
  assert.match(completeAction, /plan\.sessions\[day\]/);
  assert.match(completeAction, /status: "Complete"/);
  assert.match(completeAction, /if \(group\.activeLessonPlanId === plan\.id\) group\.activeLessonPlanId = ""/);
  assert.match(completeAction, /saveState\(\)/);
  const resumeAction = functionBody("ttResumeOpenPlanFromHome", "ttRecordPlanRevision");
  assert.match(resumeAction, /ttOpenPlanInApp\(plan\.id, group\.id\)/);
  assert.match(resumeAction, /!opened \|\| !ttLesson\?\.savedPlanId/);
});

test("opening a lesson prefers its selected group and survives a stale combined host link", () => {
  const opener = functionBody("ttOpenPlanInApp", "section2CardsForWord");
  assert.match(opener, /preferredGroupId = ""/);
  assert.match(opener, /visitedPlanIds = new Set\(\)/);
  assert.match(opener, /if \(!found\?\.plan\)/);
  assert.match(opener, /if \(openedHost\) return true/);
  assert.match(opener, /participant lesson remains a complete, teachable snapshot/);
  assert.match(opener, /return true/);
});

test("Home discards cached continuity messages when returning from Profile", () => {
  assert.match(source, /function ttRefreshHomeAfterPageRestore\(event\)/);
  assert.match(source, /if \(!event\?\.persisted \|\| !document\.body\.classList\.contains\("home-mode"\)\) return/);
  assert.match(source, /appState = loadState\(\)/);
  assert.match(source, /ttPlannerDraft = \{\}/);
  assert.match(source, /ttShowHomeScreen\(groupId\)/);
  assert.match(source, /window\.addEventListener\("pagehide", ttResetHomeContinuityTransientUi\)/);
  assert.match(source, /window\.addEventListener\("pageshow", ttRefreshHomeAfterPageRestore\)/);
});

test("completing and resuming mutate only the selected fresh lesson record", async () => {
  const helperStart = source.indexOf("function ttContinuityRecord");
  const helperEnd = source.indexOf("function ttRecordPlanRevision", helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart);
  const plan = {
    id: "plan-current",
    status: "In progress",
    scheduledDate: "2026-08-25",
    activeDay: "1",
    sessions: { "1": { date: "2026-08-25", status: "In progress" } },
    lessons: [{ id: "lesson-current", scheduledDate: "2026-08-25", evidence: ["preserve-me"] }]
  };
  const older = { id: "plan-older", status: "Complete", lessons: [{ id: "lesson-older" }] };
  const group = { id: "group-current", activeLessonPlanId: plan.id, history: [older, plan] };
  const calls = { save: 0, sync: 0, open: 0, lessonSave: 0, teach: 0 };
  const context = {
    appState: { selectedGroupId: "", groups: [group] },
    ttPlanSessionDay: () => "1",
    ttTodayKey: () => "2026-08-31",
    ttNextPlanningDateKey: () => "2026-08-31",
    ttEnsurePlannerDraft: () => (context.draft = { groupId: group.id }),
    ttSyncCombinedLessonLinks: () => { calls.sync += 1; },
    ttTodaysLessonData: () => ({ chart: [], dictation: [], encoding: [] }),
    ttAttendanceSession: () => null,
    ttReviewSection8BeforeFinish: async () => true,
    ttClone: (value) => JSON.parse(JSON.stringify(value)),
    ttArchiveLessonPlanPdf: () => Promise.resolve(),
    ttCaptureLessonPlanVersion: () => {},
    ttFinishLessonArchives: () => {},
    saveState: () => { calls.save += 1; },
    ttOpenPlanInApp: () => { context.ttLesson = { ...plan.lessons[0], savedPlanId: plan.id }; calls.open += 1; return true; },
    ttSaveCurrentLesson: () => { calls.lessonSave += 1; },
    ttOpenTeachFlow: () => { calls.teach += 1; },
    ttEnsureStageStorageReady: async () => true,
    window: { TeachTodayStageStorage: { flush: async () => {} } },
    console,
    Date
  };
  vm.createContext(context);
  vm.runInContext(`var ttPlannerGroupId = ""; var ttPlannerDraft = {}; var ttLesson = null;\n${source.slice(helperStart, helperEnd)}`, context);

  assert.equal(await context.ttResumeOpenPlanFromHome(group.id, plan.id, "2026-08-31"), true);
  assert.equal(plan.status, "In progress");
  assert.equal(plan.sessions["1"].date, "2026-08-31");
  assert.deepEqual(plan.lessons[0].evidence, ["preserve-me"]);
  assert.deepEqual({ open: calls.open, lessonSave: calls.lessonSave, teach: calls.teach }, { open: 1, lessonSave: 0, teach: 1 });

  assert.equal(await context.ttCompleteOpenPlanFromHome(group.id, plan.id, "2026-09-01"), true);
  assert.equal(plan.status, "Complete");
  assert.equal(plan.sessions["1"].status, "Complete");
  assert.equal(group.activeLessonPlanId, "");
  assert.equal(context.draft.scheduledDate, "2026-09-01");
  assert.deepEqual(plan.lessons[0].evidence, ["preserve-me"]);
  assert.equal(older.status, "Complete");
  assert.deepEqual({ save: calls.save, sync: calls.sync }, { save: 1, sync: 1 });

  const firstCompletedAt = plan.completedAt;
  assert.equal(await context.ttCompleteOpenPlanFromHome(group.id, plan.id, "2026-09-01"), true);
  assert.equal(plan.status, "Complete");
  assert.equal(plan.completedAt, firstCompletedAt);
  assert.equal(group.activeLessonPlanId, "");
  assert.deepEqual(plan.lessons[0].evidence, ["preserve-me"]);
  assert.deepEqual({ save: calls.save, sync: calls.sync }, { save: 2, sync: 1 });
});

test("the one preview action starts the exact planned snapshot", () => {
  const bindPreview = functionBody("ttBindPlannerPreviewActions", "ttPlannerPreviewBlock");
  assert.match(bindPreview, /ttBuildPlannerLesson\(\{ startTeaching: true \}\)/);

  const plannedSnapshot = functionBody("ttPlannerDraftLessonWithSelections", "ttRefreshPreview");
  assert.match(plannedSnapshot, /const lesson = ttPlannerPreviewLesson\(group\)/);
  assert.match(plannedSnapshot, /ttApplyPlannerSelectionsToLesson\(group, skill\)/);
  assert.match(plannedSnapshot, /const planned = ttClone\(ttLesson\)/);
});

test("healthy Stage storage remains ready while its full-storage backup is pending", async () => {
  const warnings = [];
  let backups = 0;
  const context = vm.createContext({
    ttStageLocalOnlyMode: () => true,
    window: { TeachTodayStageStorage: { health: async () => ({ active: true, verified: true, usage: 75, quota: 100 }) } },
    ttQueueStageNativeBackup: () => { backups++; return new Promise(() => {}); },
    ttShowBackupToast: message => warnings.push(message)
  });
  const check = functionBody("ttEnsureStageStorageReady", "ttNormalizeTeachTodayState").split("let ttStageStorageWarningBand")[0];
  vm.runInContext(`async ${check}`, context);
  assert.equal(await context.ttEnsureStageStorageReady(), true);
  assert.equal(backups, 1);
  assert.match(warnings[0], /backup is running in the background/);
});

test("planner draft saves preserve both the previous verified draft and a recovery copy after a failed write", async () => {
  const group = { id: "demo", schoolYearId: "2026-2027" };
  const previous = { draftId: "existing-draft", sectionTwoCurrentWords: ["list"] };
  const drafts = { [group.id]: previous };
  const intended = { groupId: group.id, substep: "2.5", sectionTwoCurrentWords: ["lift", "last"] };
  const copy = new Map();
  let writes = 0;
  const context = vm.createContext({
    appState: { lessonDrafts: drafts },
    ttDraftKey: item => item.id,
    ttClone: structuredClone,
    ttStageLocalOnlyMode: () => true,
    ttStageStorageUpgradePromise: null,
    localStorage: {
      getItem: key => copy.get(key),
      setItem: (key, value) => copy.set(key, value),
      removeItem: key => copy.delete(key)
    },
    saveState: async () => { if (++writes === 1) throw Error("Synthetic storage failure"); }
  });
  vm.runInContext(`async ${functionBody("ttPersistPlannerDraft", "ttOpenPlannerPreviewSection")}`, context);
  await assert.rejects(context.ttPersistPlannerDraft(group, intended), /Synthetic storage failure/);
  assert.equal(drafts[group.id], previous);
  assert.deepEqual(Array.from(context.ttReadPlannerRecovery(group).sectionTwoCurrentWords), intended.sectionTwoCurrentWords);
  assert.equal(context.ttReadPlannerRecovery({ ...group, schoolYearId: "2025-2026" }), null);
  await context.ttPersistPlannerDraft(group, intended);
  assert.equal(drafts[group.id].draftId, previous.draftId);
  assert.deepEqual(drafts[group.id].sectionTwoCurrentWords, intended.sectionTwoCurrentWords);
  assert.notEqual(drafts[group.id], intended);
  assert.equal(group.history, undefined);
  assert.equal(context.ttReadPlannerRecovery(group), null);
});

test("new starts use distinct identities even with a stale serial and reused lesson ID",()=>{
  const group={id:"g",lessonSerial:10,history:[{id:"old",lessonNumber:16,status:"Complete",lessons:[{id:"old"}]}]};
  const ctx=vm.createContext({
    window:{TeachTodaySyncSafety:require("../sync-safety")},appState:{groups:[group],lessonDrafts:{}},
    ttTodayKey:()=>"2027-01-07",ttDateFromKey:s=>s,ttDailyPlanFor:()=>group.history.at(-1),
    ttLessonFileName:()=>"example",ttLessonTabLabel:()=>"example",ttPlanSessionDay:()=>"1",
    ttEnsureLessonWorkflow:(p,l)=>{p.lessonNumber=l.lessonSequence;p.sessions={}},
    ttRecordPlanRevision(){},ttAddLessonTab(){},ttSyncCombinedLessonLinks(){},ttDraftKey:()=>"g"
  });
  vm.runInContext(functionBody("ttRequiredNextNumber","ttRecalculateLessonSerial")+functionBody("ttSaveGeneratedLesson","ttSaveCurrentLesson"),ctx);
  const start=id=>ctx.ttSaveGeneratedLesson({id:"old",individualStudentId:id},group,{id:"1.1"},{starting:true,persist:false});
  const a=start("a"),b=start("b"),c=start();
  assert.deepEqual([a.lessonNumber,b.lessonNumber,c.lessonNumber],[17,18,19]);
  assert.equal(new Set(group.history.map(p=>p.id)).size,4);
  assert.equal(new Set(group.history.map(p=>p.lessons[0].id)).size,4);
  for(const p of [a,b,c])assert.equal(p.lessons[0].savedPlanId,p.id);
  group.lessonSerial="bad";
  assert.throws(()=>start("c"),/counter/);
  assert.equal(group.history.length,4);
});

test("combined links respect the guest sequence and retain the number on later saves",()=>{
  const host={id:"g"},guest={id:"guest",lessonSerial:20,history:[{lessonNumber:24}]};
  const ctx=vm.createContext({window:{TeachTodaySyncSafety:require("../sync-safety")},appState:{groups:[host,guest]},
    ttApplyPlanRosterSnapshot(){},ttClone:structuredClone});
  vm.runInContext(functionBody("ttRequiredNextNumber","ttRecalculateLessonSerial")+functionBody("ttSyncCombinedLessonLinks","ttRecordTime"),ctx);
  const plan={id:"p",participatingGroupIds:["g","guest"],guestLessonNumbers:{guest:24},lessons:[{id:"l"}]};
  ctx.ttSyncCombinedLessonLinks(plan,host);
  assert.equal(guest.history[1].lessonNumber,25);
  guest.lessonSerial=26;
  ctx.ttSyncCombinedLessonLinks(plan,host);
  assert.equal(guest.history.length,2);
  assert.equal(guest.history[1].lessonNumber,25);
  assert.equal(guest.lessonSerial,26);
});

test("new lessons never overwrite a completed or incomplete same-day plan", () => {
  const saveGenerated = functionBody("ttSaveGeneratedLesson", "ttSaveCurrentLesson");
  assert.match(saveGenerated, /!\["Complete", "Incomplete", "Test"\]\.includes\(dailyPlan\.status\)/);
  assert.match(source, /openPlan\.closedReason = "Teacher chose End & Plan New"/);
  assert.match(source, /ttSyncCombinedLessonLinks\(openPlan, group\)/);
});

test("Section 2 review filters are additive, independent, and view-only", () => {
  assert.match(source, /section2B: \"section2ReviewB2\"/);
  assert.match(source, /"section2B", skill/);
  const substepButtons = functionBody("ttSubstepBubblesHtml", "ttReviewConceptLabel");
  assert.match(substepButtons, /\["section2", "section2B", "section3"\]\.includes\(sectionKey\)/);
  assert.match(substepButtons, /const endIndex = allPrior && currentIndex > 0 \? currentIndex : currentIndex \+ 1/);
  assert.match(substepButtons, /scopeMap\.slice\(firstIndex, endIndex\)/);
  assert.match(source, /pageConceptGroups\?\.\(substep, level\)/);
  assert.match(source, /nonsensePageGroup\?\.\(substep\)/);
  assert.match(source, /label: "N words"/);
  assert.match(source, /label: "N \/all\/ words"/);
  assert.match(source, /"Bonus Letter 1\.4"/);
  assert.match(source, /"V E Syllable - V-r-e"/);
  assert.match(source, /"Closed Syllable - Final E Marker - Final se ve"/);
  assert.match(source, /planner-concept-pages/);

  const filterHandler = functionBody("ttSetReviewWordFilter", "ttTogglePlannerChip");
  assert.match(filterHandler, /ttReviewWordFilters\[pickerId\]/);
  assert.doesNotMatch(filterHandler, /ttPickerSelections|saveState/);

  const applySelections = functionBody("ttApplyPlannerSelectionsToLesson", "ttKnownWeldedValues");
  assert.doesNotMatch(applySelections, /ttReviewWordFilters/);
  ["ang", "ing", "ong", "ung", "ank", "ink", "onk", "unk"].forEach((sound) => {
    assert.match(appSource, new RegExp(`\\[\"2\\.1\", \"${sound}\"\\]`));
  });
});

test("Section 2 recommendations use Reader charting pages with a four-real two-nonsense review mix", () => {
  const readerReal = functionBody("ttSection2ReaderRealWords", "ttSection2ReviewPreselect");
  assert.match(readerReal, /readerWordsFromSubstep\(substep, level\)/);
  assert.doesNotMatch(readerReal, /dictationWordsFor|ttDictationBook/);

  const preselect = functionBody("ttSection2ReviewPreselect", "ttPlannerReviewSourceHtml");
  assert.match(preselect, /const realTarget = Math\.min\(4, total\)/);
  assert.match(preselect, /ttSection2ReaderNonsenseWords\(substep\)/);
  assert.match(preselect, /scopeMap\.slice\(0, currentIndex\)/);
  assert.match(preselect, /flatMap\(ttSection2ReaderNonsenseWords\)/);

  const defaults = functionBody("ttDefaultSectionReviewSubsteps", "ttRenderPlannerPanel");
  assert.match(defaults, /section2: \[section2\]/);
  assert.match(defaults, /section2B: \[section2B\]/);
  assert.match(defaults, /ttRandomReaderReviewSubstep\(skill, level/);

  const planner = functionBody("ttPlannerSectionsHtml", "ttPlannerScheduleBarHtml");
  assert.match(planner, /readerOnly: true/);
  assert.match(planner, /mixReaderNonsense: true/);
  assert.match(planner, /sectionTwoCurrentWords \|\| \[\]\)\.slice\(0, 6\)/);
  assert.match(planner, /sectionTwoCurrentWordsB2 \|\| \[\]\)\.slice\(0, 6\)/);

  const saved = functionBody("ttApplyPlannerSelectionsToLesson", "ttKnownWeldedValues");
  assert.match(saved, /source: "reader-charting-pages"/);
  assert.match(saved, /reviewSubstep/);
  assert.match(saved, /reviewDay2Substep/);
});

test("Section 3 planning selects one prior concept and one current concept", () => {
  const defaults = functionBody("ttDefaultSectionReviewSubsteps", "ttRenderPlannerPanel");
  assert.match(defaults, /section3: \[section2\]/);
  assert.match(defaults, /section3Current: \[skill\.id\]/);

  const planner = functionBody("ttPlannerSectionsHtml", "ttPlannerScheduleBarHtml");
  assert.match(planner, /"section3Review", "Review cards · one concept"/);
  assert.match(planner, /"section3Current", "Current cards · one concept"/);
  assert.match(planner, /autoConcept: true/);
  assert.match(planner, /conceptOnly: true/);
  assert.match(planner, /selectionDriven: true/);
  assert.match(planner, /readerOnly: true/);
  assert.match(planner, /sourceWords: chartWords/);

  const reviewPicker = functionBody("ttPlannerReviewPickerHtml", "ttSmartPreselect");
  assert.match(reviewPicker, /options\.sourceWords/);
  assert.match(reviewPicker, /ttSection2ReaderRealWords\(currentSubstep, level\)/);

  const applySelections = functionBody("ttApplyPlannerSelectionsToLesson", "ttKnownWeldedValues");
  assert.match(applySelections, /sectionThreeReviewSubstep/);
  assert.match(applySelections, /sectionThreeReviewConcept/);
  assert.match(applySelections, /sectionThreeCurrentSubstep/);
  assert.match(applySelections, /sectionThreeCurrentConcept/);
  assert.match(applySelections, /planningSelections = \{/);
});

test("Fat Stack is derived by group and school year with teacher-selectable miss thresholds", () => {
  assert.match(html, /data-mode="fat"[^>]*>Fat Stack</);
  assert.match(html, /data-fat-threshold="all"/);
  assert.match(html, /data-fat-threshold="1"/);
  assert.match(html, /data-fat-threshold="2"/);
  assert.match(html, /data-fat-threshold="3"/);

  const entries = functionBody("ttFatStackEntries", "ttFatStackForThreshold");
  assert.match(entries, /ttGroupChartRecords\(group\)/);
  assert.match(entries, /ttSchoolYearForChartRecord\(record\) === schoolYearId/);
  assert.match(entries, /ttMissWordsFromChartRecord\(record\)/);
  assert.match(entries, /prior\.count \+= 1/);
  assert.match(entries, /b\.count - a\.count/);

  const thresholds = functionBody("ttFatStackForThreshold", "ttFatStackCard");
  assert.match(thresholds, /entry\.count === 1/);
  assert.match(thresholds, /entry\.count === 2/);
  assert.match(thresholds, /entry\.count >= 3/);
  assert.doesNotMatch(source, /group\.fatStack\s*=/);
  const misses = functionBody("ttMissWordsFromChartRecord", "ttSection2RelevantMisses");
  assert.match(misses, /item\.section === record\.chartHalf/);
});

test("the default Lesson Deck follows the requested teaching order", () => {
  assert.match(html, /class="card-mode active" data-mode="lesson"/);
  const deck = functionBody("ttSection3LessonDeck", "wordPartCardsForMode");
  const ordered = [
    "const fat =",
    "const review =",
    "const current =",
    "const hfw =",
    "const wordParts = ttSection3RequiredElementCards",
    "const deck = [...fat, ...review, ...current, ...hfw, ...wordParts]"
  ];
  let cursor = -1;
  ordered.forEach((needle) => {
    const next = deck.indexOf(needle);
    assert.ok(next > cursor, `${needle} appears in order`);
    cursor = next;
  });
  assert.match(deck, /ttWeightedFatStackSample\(ttFatStackEntries\(ttActiveGroup\(\)\), 10/);
  assert.match(deck, /section3ReviewCards\(lesson\)\.slice\(0, 3\)/);
  assert.match(deck, /section3CurrentCards\(lesson\)\.slice\(0, 3\)/);
  const required = functionBody("ttSection3RequiredElementCards", "ttSection3LessonDeck");
  assert.match(required, /ttSection3PageElementCards\(lesson, "welded", 2\)/);
  assert.match(required, /Math\.max\(0, 2 - currentWelded\.length\)/);
  assert.match(required, /ttSection3EarlierElementCards\(lesson, "prefixes", 2, seed\)/);
  assert.match(required, /ttSection3PageElementCards\(lesson, "prefixes", 2\)/);
  assert.match(required, /ttSection3PageElementCards\(lesson, "latin", 2\)/);
  assert.match(required, /Math\.max\(0, 2 - currentLatin\.length\)/);
  assert.match(required, /ttSection3IntroducedCards\(lesson\.substep, "suffixes", 2\)/);

  const currentPage = functionBody("ttSection3PageElementCards", "ttSection3EarlierElementCards");
  assert.match(currentPage, /findPage\?\.\(substep, level, lesson\.wordlistPageNumber\)/);
  assert.match(currentPage, /wordMetadata\?\.\(substep, word\)/);

  const refresh = functionBody("ttRefreshSection", "ttChooseReaderPage");
  assert.match(refresh, /sectionThreeDeckSeed/);
  assert.doesNotMatch(refresh, /delete ttLesson\.sectionThreeReviewWords/);
  assert.doesNotMatch(refresh, /delete ttLesson\.sectionThreeCurrentWords/);
});

test("Section 3 HFW separates current-step and chosen prior-step cards", () => {
  assert.match(html, /id="ttSection3HfwStep"/);
  assert.match(html, /id="ttSection3HfwReviewStep"/);
  const choices = functionBody("ttFillSection3HfwReviewChoices", "ttFatStackEntries");
  assert.match(choices, /scopeMap\.slice\(0, currentIndex\)/);
  assert.match(choices, /priorSubstep\(currentSubstep\)/);
  const deck = functionBody("section3DeckForMode", "ttFillSection3HfwReviewChoices");
  assert.match(deck, /ttSection3HfwStep/);
  assert.match(deck, /ttSection3HfwReviewStep/);
  assert.match(deck, /hfwWordsForSubstep\(currentSubstep, lesson\)/);
  assert.match(deck, /hfwWordsForSubstep\(reviewSubstep, lesson\)/);
});

test("planner shows late saved work, keeps lesson links, and isolates groups with overlapping dates", () => {
  const scheduled = "2026-12-01";
  const recorded = "2026-12-07T17:21:00Z";
  const dateKey = value => String(value || "").slice(0, 10);
  const plan = (id, number, options = {}) => ({
    id, status: "Complete", lessonNumber: number, savedAt: scheduled, sessions: { "1": { date: scheduled } },
    lessons: [{ id: id + "-lesson", substep: "2.3", reader: 2, wordlistPageNumber: 64 }], ...options
  });
  const first = plan("first", 16);
  const second = plan("second", 17);
  const other = plan("other", 4);
  const groupA = {
    id: "group-a", name: "Synthetic A", schoolYearId: "2026-2027", history: [first, second],
    dictationAssessments: [{
      planId: first.id, lessonId: first.lessons[0].id, student: "Sample B", studentId: "b",
      date: recorded, categories: { "5 real words": ["lamp", "nest", "soft", "mint", "risk"] },
      missesByCategory: { "5 real words": ["mint", "risk"] }
    }]
  };
  const groupB = { id: "group-b", name: "Synthetic B", schoolYearId: groupA.schoolYearId, history: [other] };
  const guest = {
    id: "guest", name: "Synthetic Guest", schoolYearId: groupA.schoolYearId,
    history: [plan("guest-link", 7, { hostPlanId: first.id, hostGroupId: groupA.id, combinedParticipation: true,
      participantStudentIds: ["guest-student"], lessons: first.lessons })]
  };
  const chart = (id, name, group, options) => ({
    id, studentId: id, student: name, groupId: group.id, group: group.name, date: recorded,
    correct: 12, seconds: 35, ...options
  });
  const state = { groups: [groupA, groupB, guest], masterRecords: [
    chart("a", "Sample A", groupA, { planId: first.id, lessonId: first.lessons[0].id }),
    chart("guest-student", "Guest A", groupA, { planId: first.id }),
    chart("c", "Sample A", groupB, { planId: other.id, correct: 15, date: scheduled }),
    chart("legacy", "Legacy A", groupA, { date: scheduled }),
    chart("legacy-b", "Legacy B", groupB, { date: scheduled }),
    chart("wrong-link", "Conflicting link", groupA, { planId: first.id, lessonId: second.lessons[0].id, date: scheduled }),
    chart("wrong-year", "Earlier year", groupA, { schoolYearId: "2025-2026" }),
    chart("drill", "Sound drill", groupA, { type: "soundsDrill" })
  ] };
  const saved = JSON.stringify(state);
  const host = {};
  const context = vm.createContext({
    appState: state, window: { TeachTodayDictationProfile: require("../dictation-profile.js") }, dateKey,
    ttById: () => host, ttActiveOpenPlan: () => null, ttRenderPlannerChartPreview: () => {},
    ttPlanSessionDay: () => "1", ttPlanLessonNumber: plan => plan.lessonNumber,
    ttCompletedSectionSummary: () => ({ done: [], skipped: [] }), ttLongLessonDate: dateKey,
    formatSnapshotDate: dateKey, ttRecordTime: record => Date.parse(record.date), escapeHtml: String,
    ttMissWordsFromChartRecord: () => [], ttKnownWeldedValues: () => [],
    knownLatinBaseValues: () => [], knownPrefixValues: () => [], knownSuffixValues: () => []
  });
  vm.runInContext(functionBody("ttPlannerRecordDay", "ttPlannerChartImageSrc"), context);
  vm.runInContext(functionBody("ttRenderPlannerLessonSnapshot", "ttBindLessonAssistantActions"), context);
  const evidenceA = context.ttPlannerGroupEvidence(groupA);
  const brief = context.ttPlannerRecentEvidenceHtml(evidenceA, "2.3");
  assert.match(brief, /Latest charting · 2026-12-07/);
  assert.match(brief, /Sample A.*12\/15/);
  assert.match(brief, /Latest dictation · 2026-12-07.*Sample B 3\/5 real words.*mint.*risk/);
  assert.doesNotMatch(brief, /Earlier year|Sound drill/);

  context.ttRenderPlannerLessonSnapshot(groupA, {}, {}, evidenceA);
  const [newer, older] = host.innerHTML.split("</article>");
  assert.match(newer, /Lesson 17.*No charting was saved/);
  assert.doesNotMatch(newer, /Sample A|Legacy A|Conflicting link/);
  assert.match(older, /Lesson 16.*2026-12-07.*Sample A.*Sample B 3\/5 real words/);
  assert.doesNotMatch(older, /Legacy A|Conflicting link/);

  const evidenceB = context.ttPlannerGroupEvidence(groupB);
  context.ttRenderPlannerLessonSnapshot(groupB, {}, {}, evidenceB);
  assert.match(host.innerHTML, /Lesson 4.*Sample A.*15\/15.*Legacy B/);
  assert.doesNotMatch(host.innerHTML, /Sample B|Guest A/);
  const guestBrief = context.ttPlannerRecentEvidenceHtml(context.ttPlannerGroupEvidence(guest), "2.3");
  assert.match(guestBrief, /Guest A/);
  assert.doesNotMatch(guestBrief, /Sample A|Sample B/);
  assert.equal(JSON.stringify(state), saved);
});
