// Optional Home controls. Use V1's own pickers and preview. Keep all comparisons in memory.
(() => {
  "use strict";
  function nextNumber(group) {
    let max = Number(group.lessonSerial || 0);
    for (const p of group.history || []) {
      if (p.excludedFromLessonSequence || p.status === "Test") continue;
      max = Math.max(max, Number(p.lessonNumber || 0), Number(p.lessons?.[0]?.lessonSequence || 0));
    }
    return Number.isSafeInteger(max) && max >= 0 ? max + 1 : null;
  }
  function previewSource(mode, ready) {
    if (mode !== "manual") return mode;
    return ready ? "fig" : "app";
  }
  if (typeof document === "undefined") { module.exports = {nextNumber,previewSource}; return; }
  const api = window.TTRecommendations;
  const host = document.getElementById("ttSources");
  if (!api || !host) return;
  const stores = new WeakMap();
  let group, mode = "manual", name = "", manual, active, message = "", version = 0;
  const store = () => stores.get(group);
  const capture = () => ({
    draft:ttPlannerDraft, picks:ttPickerSelections, pools:ttPickerSubstepCache,
    filters:ttReviewWordFilters, review:ttSectionReviewSubsteps, order:ttSentencePickOrder,
    slots:ttSection8RealSlots, manualSounds:ttSection8SoundElementsManual,
    chart:ttPlannerChartPreview, notice:ttAssistantNotice
  });
  function restore(s) {
    ttPlannerDraft = s.draft;
    ttPickerSelections = s.picks;
    ttPickerSubstepCache = s.pools;
    ttReviewWordFilters = s.filters;
    ttSectionReviewSubsteps = s.review;
    ttSentencePickOrder = s.order;
    ttSection8RealSlots = s.slots;
    ttSection8SoundElementsManual = s.manualSounds;
    ttPlannerChartPreview = s.chart;
    ttAssistantNotice = s.notice;
  }
  const selected = () => active && active.draft === ttPlannerDraft && group === ttPlannerGroup() ? active : null;
  const short = n => {
    const [first,last] = n.trim().split(/\s+/);
    return first + (last ? " "+last[0]+"." : "");
  };
  const awaitingChart = () => {
    const last = (group.history || []).filter(plan => plan.status !== "Test" && !plan.excludedFromLessonSequence &&
      plan.lessons?.[0]?.individualStudentId === group.studentIds?.[name]).at(-1);
    return last && !appState.masterRecords.some(r => r.planId === last.id &&
        r.studentId === group.studentIds[name] && r.total === 15 && Number.isInteger(r.correct));
  };
  const evidence = () => {
    const result = api.recommend(appState,group,name,window);
    if (mode !== "logos" && awaitingChart()) return null;
    return result;
  };
  function contextFor(result) {
    if (mode !== "logos") return api.evidenceKey(appState,group,name,result);
    const h=window.TTLogos.history(appState,group,name,window);
    return JSON.stringify([group.substep,Boolean(awaitingChart()),result.key,h?.rows.map(r=>[r.groupId,r.planId,r.lessonId,
      r.date,r.substep,r.level,r.wordlistPage,r.chartHalf,r.correct,r.wordRecords]),h?.dict]);
  }
  function logosSource(result) {
    const step=result.step, level=result.type, prior=priorSubstep(step);
    const skill=scopeMap.find(s=>s.id===step);
    const lesson={substep:step,readerLevel:level,wordlistPageNumber:result.page};
    return window.TTLogos.plan(appState,group,name,result,window,{
      targets:words=>typeof ttDerivedDictationTargets==="function" ? ttDerivedDictationTargets(skill,words) : null,
      reviewBanks:scopeMap.slice(0,scopeMap.indexOf(skill)).reverse().map(s=>({
        step:s.id,words:ttDictationBookWordsFor(s.id,level,"real")
      })),
      real:ttDictationBookWordsFor(step,level,"real"), nonsense:ttDictationBookNonsensePool(step),
      review:readerWordsFromSubstep(prior,level), reviewSpell:ttDictationBookReviewWordPool([prior],level),
      vowels:vowelSoundList(step),consonants:consonantSoundList(step),welded:ttKnownWeldedValues(step),
      elements:wordElementList(step),sentences:currentDictationSentencesForLesson(lesson,skill,group),
      pages:pageList(skill,"sentences",level).map(Number),passages:ttPassagesForSubstep(step)
    });
  }
  function valid(item) {
    if (!item || group !== ttPlannerGroup() || group.schoolYearId !== appState.activeSchoolYearId ||
        group.studentIds?.[name] !== item.studentId || item.number !== nextNumber(group)) return false;
    const result = evidence();
    return result && item.evidence === contextFor(result);
  }
  function remember() {
    if (selected()) Object.assign(store().get(active.key),capture());
  }
  function nextDate() {
    const start=ttSuggestedLessonStartDate(group);
    return window.TTPlannerEvidence?.calendar(appState,group,start,window.TeachTodayAttendanceCalendar)?.next || start;
  }
  function seed(result, source, key) {
    const d = source.selection;
    const skill = scopeMap.find(s => s.id === result.step);
    if (!skill || !d || !pageList(skill,"wordlist",d.type).map(Number).includes(d.page)) throw Error("page");
    const sentences = pageList(skill,"sentences",d.type);
    const sentence = sentences.find(p => Number(p) === d.sentence) || sentences[0] || "";
    if (mode === "fig" && Number(sentence) !== d.sentence) throw Error("page");
    const passage = d.passage ? ttPassagesForSubstep(skill.id).find(p => p.substep === skill.id &&
      Number(p.readerPageStart) === d.passage) : ttDefaultPassageFor(group,skill);
    if (d.passage && !passage) throw Error("page");
    if (d.slots.some(slot => !scopeMap.some(s => s.id === slot.substep))) throw Error("page");
    const draft = { groupId:group.id, substep:skill.id, level:d.type,wordlist:d.page,sentence,
      passageId:passage?.id || "",passageApproach:group.section9Story?.approach || "comprehension-sos",
      lessonType:manual.draft.lessonType || ttPreferredLessonType(group),
      flashSections:[...(manual.draft.flashSections || ["1","2","3","5"])],
      reviewSubsteps:[priorSubstep(skill.id)], scheduledDate:nextDate(),
      sentenceSelectionMode:"teacher-selected", individualSource:mode };
    const review = ttDefaultSectionReviewSubsteps(skill,d.type);
    for (const section of ["section2","section2B","section3","section7"]) review[section]=[priorSubstep(skill.id)];
    const picks = ttClone(d.picks);
    if (mode !== "logos") {
      for (const id of Object.keys(picks)) if (!picks[id].length) delete picks[id];
    }
    const state = {draft,picks,review,pools:{},filters:{},order:[],chart:{key:"",page:0},notice:"",
      slots:d.slots.length === 5 ? ttClone(d.slots) : [],
      manualSounds:Boolean(picks.dictationSounds && picks.dictationElements)};
    store().set(key,state);
    return state;
  }
  function change(next, student, reset = false) {
    if (ttPlannerActionPending || ttPlannerEditingPlanId || group !== ttPlannerGroup()) return;
    version++;
    remember();
    if (next === "fig" && mode !== "fig") queueMicrotask(() => api.refresh());
    if (mode === "manual") manual = capture();
    restore(manual);
    mode = next;
    name = student;
    active = null;
    message = "";
    const previousId = appState.selectedGroupId;
    try {
      if (mode !== "manual" && name) {
        const result = evidence();
        if (!result) message = "No linked 15-word chart for this student yet.";
        else {
          const context = contextFor(result);
          const source = mode === "fig" ? api.get(appState,context) : mode === "logos" ? logosSource(result) : result;
          if (!source && mode === "logos") message = "Check linked records and the available dictation bank before planning.";
          else if (!source) message = "No matching lesson yet. Open a Mr. Fig file or check Drive.";
          else if (!source.selection) message = "This file has notes only. Open a Customize lesson file.";
          else {
            const number = nextNumber(group);
            const key = JSON.stringify([mode,number,context]);
            const state = (!reset && store().get(key)) || seed(result,source,key);
            state.source ||= {original:JSON.stringify([source.selection,source.reason,source.values]),reason:source.reason,notes:source.values,
              half:source.selection.half,page:source.selection.page};
            active = {draft:state.draft,key,number,evidence:context,studentId:group.studentIds[name],...state.source};
            restore(state);
          }
        }
      }
      ttRenderHomeModePicker(true);
      ttRenderPlannerPanel();
    } catch {
      active = null;
      restore(manual);
      message = "This recommendation could not load. My Lesson is unchanged.";
      ttRenderPlannerPanel();
    } finally { appState.selectedGroupId = previousId; }
  }
  host.innerHTML = `<div class="src-layout"><div role="group" aria-label="Lesson source" class="src-buttons">
    <button type="button" data-source="manual">My Lesson</button>
    <button type="button" data-source="app">Teach Today</button>
    <button type="button" data-source="fig">Mr. Fig</button>
    <button type="button" data-source="logos">Logos Recommended Lessons</button></div>

    <div class="src-import"><button type="button" id="ttSourceSync" aria-label="Refresh Drive lessons" title="Refresh Drive lessons">↻</button><button id="ttSourceNew" type="button" hidden>Load Drive version</button>
    <label class="src-load">Open lesson file<input type="file" accept=".json,application/json"></label></div></div>
    <div class="src-student" role="group" aria-label="Individual lesson previews"></div>
    <small id="ttSourceStatus" role="status" hidden></small><div class="src-info" role="status"></div><details id="ttSourceNotes"><summary>Teaching notes</summary><ol></ol></details>`;
  const $ = selector => host.querySelector(selector);
  const students = $(".src-student");
  const input = $('input[type="file"]');
  const info = $(".src-info");
  for (const button of host.querySelectorAll("[data-source]")) button.onclick = () => change(button.dataset.source,name || (group.students.length === 1 ? group.students[0] : ""));
  function drawStudents() {
    const choices = group.students.map((student,i) => {
      const button = document.createElement("button");
      button.type = "button";
      const label = short(student);
      button.textContent = group.students.some(n => n !== student && short(n) === label)
        ? label+" ("+(i+1)+")" : label;
      button.setAttribute("aria-pressed",String(mode !== "manual" && name === student));
      try {
        const result = api.recommend(appState,group,student,window);
        if (result && api.get(appState,api.evidenceKey(appState,group,student,result))?.selection) {
          button.dataset.ready = "true";
          button.title = "Mr. Fig lesson available";
          button.setAttribute("aria-label",button.textContent+", Mr. Fig available");
        }
      } catch { /* Keep manual planning available if a record is incomplete. */ }
      button.onclick = () => change(previewSource(mode,button.dataset.ready),student);
      return button;
    });
    const focused = Array.from(students.children).indexOf(document.activeElement);
    students.replaceChildren(...choices);
    if (choices.some(b => b.dataset.ready)) {
      const legend = document.createElement("small");
      legend.className = "src-key";
      legend.textContent = "Mr. Fig ready";
      students.append(legend);
    }
    if (focused >= 0) choices[focused]?.focus({preventScroll:true});
  }
  input.onchange = async () => {
    const file = input.files[0], token = version;
    input.value = "";
    if (!file || !name || ttPlannerActionPending) return;
    try {
      const result = evidence();
      if (!result || !await api.open(file,appState,group,name,result) || token !== version) return;
      change("fig",name,true);
    } catch {
      if (token === version) info.textContent = "Cannot apply this file. Check the student, chart history and file format. Current choices are unchanged.";
    }
  };
  const sync = $("#ttSourceSync");
  const newer = $("#ttSourceNew");
  const driveStatus = $("#ttSourceStatus");
  function updateSync() {
    driveStatus.hidden = mode !== "fig" || !api.native();
    if (driveStatus.hidden) return;
    driveStatus.textContent = api.status();
    newer.hidden = true;
    if (!active || !valid(active)) return;
    const incoming = api.incoming(appState,active.evidence);
    if (incoming?.selection && JSON.stringify([incoming.selection,incoming.reason,incoming.values]) !== active.original) {
      newer.hidden = false;
      driveStatus.textContent += " A different lesson is available. Your edits are still here.";
    }
  }
  sync.onclick = async () => {
    sync.disabled = true;
    driveStatus.textContent = "Checking Drive…";
    try { await api.refresh(true); }
    finally { sync.disabled = false; updateSync(); }
  };
  newer.onclick = () => {
    if (mode !== "fig" || !valid(active) || ttPlannerActionPending ||
        !confirm("Replace only this student’s Mr. Fig draft with the Drive lesson?")) return;
    if (api.useIncoming(appState,active.evidence)) change("fig",name,true);
  };
  document.getElementById("ttRecommendedNext")?.addEventListener("fig-status",() => {
    if (host.hidden || ttPlannerActionPending) return;
    drawStudents();
    if (mode !== "fig") return;
    if (!active && name) change(mode,name);
    updateSync();
  });
  function draw(open) {
    const individual = mode !== "manual";
    host.querySelectorAll("[data-source]").forEach(b=>b.setAttribute("aria-pressed",String(mode===b.dataset.source)));
    drawStudents();
    $(".src-import").hidden = mode !== "fig";
    sync.hidden = !api.native();
    newer.hidden = true;
    updateSync();
    input.disabled = !name;
    info.replaceChildren();
    info.hidden = !individual;
    $("#ttSourceNotes summary").textContent = mode === "logos" ? "Logos • Original recommendations by section" : "Teaching notes";
    $("#ttSourceNotes").hidden = !active?.notes;
    $("ol").replaceChildren();
    if (!individual) return;
    if (!active) {
      info.textContent = message || "Choose a student to see a recommendation.";

      return;
    }
    if (!valid(active)) {
      info.textContent = "The student’s charting or group lesson number changed. Select the source again to update this preview.";
      return;
    }
    const skill = scopeMap.find(s => s.id === ttPlannerDraft.substep);
    const heading = document.createElement("strong");
    const half = Number(ttPlannerDraft.wordlist) === active.page ? " · "+active.half+" half" : "";
    heading.textContent = (active.number || "Next")+"i – "+short(name)+" · "+(skill?.title || ttPlannerDraft.substep)+
      " · p. "+ttPlannerDraft.wordlist+half+" · "+ttLessonDate(ttDateFromKey(ttPlannerDraft.scheduledDate));
    const date = document.createElement("input");
    date.type = "date";
    date.setAttribute("aria-label","Individual lesson start date");
    date.value = ttPlannerDraft.scheduledDate;
    date.onchange = () => {
      if (!selected() || ttPlannerActionPending) return;
      ttPlannerDraft.scheduledDate = date.value || nextDate();
      draw(open);
    };
    const line = document.createElement("div");
    line.className = "src-date";
    line.append(heading,date);
    info.append(line,document.createTextNode(active.reason));
    try {
      const model=window.TTPlannerEvidence?.analyze(appState,group,active.studentId,ttPlannerDraft.substep,
        window.readerChartIndex,ttTodayKey(),window.TeachTodayAttendanceCalendar);
      if(model) renderEvidence(model);
    } catch { /* Optional evidence must never interrupt the original editor. */ }
    if (mode==="logos" && awaitingChart()) {
      const hold=document.createElement("strong");
      hold.textContent="Preview only. Check the last individual lesson before planning another chart.";
      info.append(hold);
    }
    const hint = document.createElement("small");
    hint.textContent = (open ? "Lesson "+ttPlanLessonNumber(open,open.lessons[0],group)+" is still open. Finish it before starting this draft. " : "")+
      "Proposed group number. Edits stay in this session until reload.";
    const warnings = ttLessonStartDateWarnings(group,ttPlannerDraft.scheduledDate);
    if (warnings.length) hint.append(" "+warnings.join(" "));
    info.append(hint);
    for (const note of active.notes || []) {
      const li = document.createElement("li");
      li.textContent = note;
      $("ol").append(li);
    }
  }
  function renderEvidence(m) {
    function add(parent,tag,content,style) {
      const e=document.createElement(tag);
      if(style)e.className=style;
      if(content)e.textContent=content;
      parent.append(e);
      return e;
    }
    const panel=add(info,"div","","src-evidence");
    const trend=add(panel,"div","","src-trend");
    add(trend,"b","Decoding");
    const strip=add(trend,"span","","src-bars");
    for(const r of m.rows.slice(-5)){
      const b=add(strip,"span",String(r.correct));
      b.style.setProperty("--fill",100*r.correct/15+"%");
      b.dataset.met=String(r.correct>=12);
      b.title=r.date.slice(0,10)+" · "+r.level+" p. "+r.wordlistPage+" · "+r.correct+"/15";
      b.setAttribute("aria-label",b.title);
    }
    add(trend,"span","AB avg "+(m.average==null?"—":+m.average.toFixed(1)+"/15"));
    add(trend,"span","AB "+m.done+"/"+m.total+" · N "+m.nDone+"/"+m.n,"src-coverage");
    const improvement=m.rows.length>1&&m.rows.at(-1).correct===15&&m.proof.examples.length?"Latest 15/15 · earlier ":"";
    add(panel,"div",[improvement+m.proof.pattern,...m.proof.examples.slice(0,2)].join("   ·   "),"src-proof");
    const details=add(panel,"details");
    add(details,"summary",[m.action,m.estimate,m.timing].filter(Boolean).join(" · "));
    add(panel,"div",m.projection+" · "+m.pace,"src-goal");
    add(details,"div",m.counts+" · "+m.rows.length+" charted in this substep");
    add(details,"div",m.stats);
    add(details,"div",m.baseline);
    if(m.previousEstimate) add(details,"div","At the earlier average, roughly "+m.previousEstimate+" lessons to the goal. This comparison may omit uncharted work or leave pages uncovered.");
    add(details,"div","Keep time pressure separate from accuracy. If the next check is below 12, review the misses before a teacher decision.");
    add(details,"div","One latest score per linked lesson. Full = chart + assessed real-word spelling. Use 12/15 AB average, finish AB and pass one available N check. Allow three lessons unless you decide otherwise. Extra N pages are for retries.");
    add(details,"div","Two books from the first chart this year. The estimate uses one lesson per AB page plus one available N check, minimum three per substep. Earlier averages reflect charted lessons only.");
    if(m.dates) add(details,"div","Dallas ISD traditional · Mon–Thu through May 26 · "+m.dates.blocked+" days held out for breaks, weather reserves or recorded closures. Campus testing must be marked in Attendance.");
    for(const r of m.rows.slice(-5).reverse()){
      const e=window.TTPlannerEvidence.proof([r]);
      add(details,"div",r.date.slice(0,10)+" · "+r.level+" p. "+r.wordlistPage+" "+(r.chartHalf||"")+" · "+
        (r.first!==r.correct?r.first+" → ":"")+r.correct+"/15 · "+(e.examples.join(", ")||(r.correct===15?"No misses":"Response unavailable")));
    }
  }
  function render(current,open,editing) {
    host.hidden = true;
    if (current !== group || editing || (active && active.draft !== ttPlannerDraft) ||
        (manual && !active && manual.draft !== ttPlannerDraft)) {
      version++;
      group = current;
      active = manual = null;
      mode = "manual";
      name = "";
    }
    if (!group || editing || group.schoolYearId !== appState.activeSchoolYearId ||
        group.status !== "active" || !group.students?.length) return "";
    if (!stores.has(group)) stores.set(group,new Map());
    host.hidden = false;
    draw(open);
    return mode === "manual" ? "" : active ? "individual" : "waiting";
  }
  window.TTPlannerSources = {render,selected:()=>mode==="logos" && awaitingChart()?null:selected(),valid,reset:()=>change(mode,name,true),remember,
    leave() {
      remember();
      if (manual && mode !== "manual") restore(manual);
      version++;
      mode="manual"; active=manual=null; name="";
    }};
})();
