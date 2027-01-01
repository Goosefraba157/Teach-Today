// Standalone reader. No Stage runtime, writes, cloud client, or backup restoration.
(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const fileInput = byId("file"), year = byId("year"), group = byId("group"), person = byId("person");
  const content = byId("content"), cards = byId("cards"), nav = [...document.querySelectorAll("[data-page]")];
  let model, selectedView = "home", request = 0, shown = 20, groups = [], people = [];
  // Same v3 validation and projection as backup-view.js. Keep the two readers independent.
  const list = value => Array.isArray(value) ? value : [];
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => value && Object.hasOwn(value, key) ? value[key] : undefined;
  const text = value => typeof value === "string" ? value.trim() : "";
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
      throw new Error("Choose a Daily or Weekly JSON backup made by the iPad Stage app.");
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
    return { year:state.activeSchoolYearId, drafts:state.lessonDrafts, exportedAt: artifact.exportedAt, counts, ...project(state) };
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
      : selectedView !== "attendance" ? studentCard(row, body) : attendanceCard(row, body, key);
    const groupName = text(model.groups.get(row.groupId)?.name) || "Group not linked";
    summary.append(element("strong", title), element("span", [displayDate(row.date), groupName, secondary].filter(Boolean).join(" · "), "meta"));
    details.append(summary);
    if (body.childNodes.length) details.append(body);
    else details.append(element("p", "No additional details were saved.", "record-body"));
    return details;
  }

  const headings = ["Sounds", "Word building", "Word cards", "Word reading", "Sentence reading",
    "Quick drill", "Spelling", "Dictation", "Connected text", "Fluency"];
  const fields = [
    ["1 SQD Vowels","1 SQD CONSONANTS","1 SQD WELDED","1 SQD ADD TO NOTEBOOK"],
    ["2 REVIEW CONCEPTS","2 REVIEW WORDS","2 CURRENT CONCEPTS","CURRENT WORDS 1","2 ADD TO NOTEBOOK","1 Review Words","Dict Current Words"],
    ["3 SUBSTEPS","3 WC ACTIVITY","WC 3 ADD NEW TO NOTEBOOK","3 WC HIGH FREQUENCY WORDS"],
    ["4 WR Practice Page","4 WR Charting Page","4 WR Activity","4 WR Errors"],
    ["5 SR Student Reader Page","5 SR Notes","5 SR Errors"],
    ["6 QD VOWELS","6 QD CONSONANTS","6 QD WELDED","6 QD WORD ELEMENTS"],
    ["7 TR REVIEW CONCEPTS","7 TR Review Words","7 TR CURRENT CONCEPTS","7 TR CURRENT WORDS","7 TR HIGH FREQUENCY WORDS","7 TR ADD TO NOTEBOOK"],
    ["8 WWD Sounds","8 WWD Word Elements","8 WWD Real Words","8 WWD Nonsense Words",
      "8 WWD HIGH FREQUENCY WORD PHRASES 1","8 WWD HIGH FREQUENCY WORD PHRASES 2","8 WWD HIGH FREQUENCY WORD PHRASES 3","8 WWD SENTENCES"],
    ["9 CTP Source Student Reader Text","9 CTP Vocabulary","9 CTP DEVELOP ORAL EXPRESSIVE LANGUAGE SKILLS WITH RETELL","9 CTP Follow Up ?"],
    ["10 LRF Sources","10 LRF Title","10 LRF Pages","10 LRF Notes"]
  ];
  function savedForm(body, data) {
    valueLine(body,"Concepts",data["CONCEPTS TO WEAVE"]);
    valueLine(body,"Trouble spots",data["TROUBLE SPOTS"]);
    const grid = element("div","","sv-grid");
    fields.forEach((keys,i)=>{
      const section = element("section");
      section.append(element("h3",(i+1)+" · "+headings[i]));
      for (const k of keys) {
        const label = k.replace(/^\d+ (?:SQD |WC |WR |SR |QD |TR |WWD |CTP |LRF )?/,"").toLowerCase();
        valueLine(section,label.charAt(0).toUpperCase()+label.slice(1),data[k]);
      }
      if (section.children.length>1) grid.append(section);
    });
    body.append(grid);
    valueLine(body,"Additional notes",data["Additional Notes"]);
  }

  function lessonNumber(plan,l) {
    const n = plan.lessonNumber || l?.lessonSequence;
    return n ? String(n)+(l?.individualStudentId && !/i$/.test(n) ? "i" : "") : "";
  }

  function lessonCard(row,body) {
    const {record:plan,lesson:l} = row;
    const number = lessonNumber(plan,l);
    const who = l?.individualStudentId && model.members.find(m=>m.key==="id:"+l.individualStudentId && m.groupId===row.groupId);
    const tabs = element("div","","sv-options"), sheet = element("div");
    const versions = ["completed","planned"].filter(k=>object(plan.lessonPlanVersions?.[k]?.fields?.text));
    body.append(tabs,sheet);
    const show = key=>{
      for (const btn of tabs.children) btn.setAttribute("aria-pressed",String(btn.dataset.version===key));
      sheet.replaceChildren();
      if (key!=="planned") {
        valueLine(sheet,"Teacher note",plan.wrapUp?.note || plan.notes,"note");
        valueLine(sheet,"Next step",plan.wrapUp?.recommendation,"note");
      }
      if (key!=="saved") return savedForm(sheet,plan.lessonPlanVersions[key].fields.text);
      for (const item of list(plan.lessons).filter(object)) {
        valueLine(sheet,"Substep",item.substep || plan.substep);
        valueLine(sheet,"Charting",item.wordlistPageNumber ? [item.readerLevel,"p. "+item.wordlistPageNumber,item.chartHalf].filter(Boolean).join(" · ") : "");
        valueLine(sheet,"Sentence page",item.sentencePageNumber);
        for (const [name,words] of [["Review words",item.sectionTwoReviewWords],["Current words",item.sectionTwoCurrentWords || item.realWords],
          ["Word cards",item.sectionThreeCurrentWords],["Sentences",item.readerSentences]]) {
          valueLine(sheet,name,list(words).filter(w=>text(w)).join(" · "));
        }
        for (const block of list(item.dictationPlanOverride).filter(object)) {
          valueLine(sheet,text(block.label)||"Dictation",list(block.values).filter(v=>text(v)).join(" · "));
        }
        valueLine(sheet,"Lesson plan",item.scriptText,"note");
      }
      if (!sheet.childNodes.length) sheet.append(element("p","No lesson detail was saved in this copy."));
    };
    versions.push("saved");
    for (const key of versions) {
      const button = element("button",{completed:"Completed",planned:"Original plan",saved:"Saved lesson"}[key]);
      button.dataset.version=key;
      button.onclick=()=>show(key);
      tabs.append(button);
    }
    show(versions.includes("completed")?"completed":"saved");
    return {title:[row.draft?"Draft":number?"Lesson "+number:text(plan.title)||"Saved lesson",who?.label,l?.substep].filter(Boolean).join(" · "),
      secondary:text(plan.status)};
  }

  function selected() { return groups[Number(group.value)-1]; }
  function setGroups() {
    groups = [...model.groups.values()].filter(g=>!year.value || g.schoolYearId===year.value);
    group.replaceChildren(new Option("All groups","0"), ...groups.map((g,i)=>new Option(text(g.name)||"Group "+(i+1),i+1)));
    setPeople();
  }
  function setPeople() {
    const ids = new Set((selected()?[selected()]:groups).map(g=>g.id));
    const unique = new Map();
    for (const m of model.members) if (ids.has(m.groupId)) unique.set(m.key,m);
    people = [...unique.values()].sort((a,b)=>a.label.localeCompare(b.label));
    person.replaceChildren(new Option("All students","0"),...people.map((m,i)=>new Option(m.label,i+1)));
  }
  const menu = byId("menu");
  menu.onclick=()=>menu.setAttribute("aria-expanded",String(menu.getAttribute("aria-expanded")!=="true"));
  function view(name) {
    menu.setAttribute("aria-expanded","false");
    if (!model) { fileInput.click(); return; }
    selectedView=name;
    shown=20;
    if (name==="home") {group.value="0"; setPeople();}
    render();
    byId("title").focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  function groupCard(g,i) {
    const box=element("div","","home-group-card-shell");
    const btn=element("button","","home-group-card");
    const plans=list(g.history).filter(p=>p?.lessons?.[0] && !p.excludedFromLessonSequence && p.status!=="Test");
    const open=plans.find(p=>p.id && p.id===g.activeLessonPlanId && !["Complete","Incomplete"].includes(p.status));
    const plan=open || plans.at(-1);
    const l=plan?.lessons[0];
    btn.append(element("span",g.time||"Group","home-group-time"),element("strong",g.name||"Group "+(i+1),"home-group-name"),
      element("em",list(g.students).map(shortName).join(", ")||"No students","home-group-students"));
    const position=element("span","","home-group-position");
    for (const [label,value] of [["Substep",l?.substep||g.substep],["Lesson",plan&&lessonNumber(plan,l)]]) {
      const cell=element("span");
      cell.append(element("small",label),element("b",value||"—"));
      position.append(cell);
    }
    const status=element("span","","home-group-status");
    status.append(element("small",plan?.status||"No saved lesson"));
    if (plan?.status==="Complete") status.dataset.lessonState="complete";
    if (l?.lastSectionActivity?.sectionId) status.append(element("small","Last worked · "+text(l.lastSectionActivity.sectionId).replace(/^section/,"Section "),"home-group-last-section"));
    btn.append(position,status);
    btn.onclick=()=>{group.value=String(i+1);setPeople();view("lessons");};
    box.append(btn);
    return box;
  }

  function render() {
    cards.replaceChildren();
    content.replaceChildren();
    const home=selectedView==="home", lessons=selectedView==="lessons";
    for (const btn of nav) {
      if (btn.dataset.page===selectedView) btn.setAttribute("aria-current","page");
      else btn.removeAttribute("aria-current");
    }
    byId("group-label").hidden=home;
    byId("person-label").hidden=home||lessons;
    cards.hidden=!home;
    byId("title").textContent=home?"Plan Today":nav.find(btn=>btn.dataset.page===selectedView).textContent;
    if (home) {
      byId("subtitle").textContent="Choose a group to see its saved lessons.";
      groups.forEach((g,i)=>cards.append(groupCard(g,i)));
      if (!groups.length) content.append(element("p","No groups saved for this year."));
      return;
    }
    const key=lessons?"":people[Number(person.value)-1]?.key;
    const ids=new Set((selected()?[selected()]:groups).map(g=>g.id));
    const rows=model[selectedView==="charts"?"students":selectedView].filter(row=>
      ids.has(row.groupId) && (!key || row.who?.key===key || row.marks?.some(mark=>mark.who.key===key)) &&
      (selectedView!=="charts" || ["Charting","Chart summary"].includes(row.kind)));
    byId("subtitle").textContent=[selected()?.name||"All groups",rows.length+" saved"].join(" · ");
    if (key && ["charts","students"].includes(selectedView)) {
      const charts=rows.filter(r=>r.kind==="Charting" && r.record.total===15 && !r.record.historicalBaseline && Number.isInteger(r.record.correct));
      const step=charts[0]?.record.substep;
      if(step) {
        const history=charts.filter(r=>r.record.substep===step);
        const box=element("div","","sv-summary");
        box.append(element("b","Substep "+step+" · "+history.length+" chart records"),
          element("span","Latest score · "+charts[0].record.correct+" / 15"));
        const meter=element("meter");meter.max=15;meter.value=charts[0].record.correct;meter.setAttribute("aria-label","Latest score");
        box.append(meter,element("span",history.slice(0,10).map(({record:r})=>[r.level,r.wordlistPage&&"p. "+r.wordlistPage,r.chartHalf].filter(Boolean).join(" ")).filter(Boolean).join(" · "),"sv-note"));
        content.append(box);
      }
    }
    if (!rows.length) content.append(element("p","No saved entries match this selection."));
    for(const row of rows.slice(0,shown)) content.append(card(row,key));
    if (rows.length>shown) {
      const more=element("button","Show more");more.id="more";
      more.onclick=()=>{shown+=20;render();};content.append(more);
    }
  }
  function clear() {
    request++;
    model=null; groups=[]; people=[];
    for(const node of [cards,content,year,group,person]) node.replaceChildren();
    for(const id of ["stamp","subtitle","message"]) byId(id).textContent="";
    byId("workspace").hidden=byId("close").hidden=true;
    byId("welcome").hidden=false;
    byId("pick").textContent="Open iPad copy";
    fileInput.value="";
    for(const btn of nav) btn.removeAttribute("aria-current");
    nav[0].setAttribute("aria-current","page");
  }
  function open(next) {
    byId("message").textContent="";
    model=next;
    const years=[...new Set([...model.groups.values()].map(g=>text(g.schoolYearId)).filter(Boolean))].sort().reverse();
    year.replaceChildren(new Option("All years",""),...years.map(y=>new Option(y,y)));
    if (years.includes(model.year)) year.value=model.year;
    for (const g of model.groups.values()) {
      const draft=own(model.drafts,g.id);
      if(object(draft)) model.lessons.unshift({draft:true,groupId:g.id,lesson:draft,record:{status:"Not started",lessons:[draft]},date:draft.draftSavedAt||dateOf(draft)});
    }
    setGroups();
    byId("welcome").hidden=true;
    byId("workspace").hidden=byId("close").hidden=false;
    byId("stamp").textContent="iPad copy · "+displayDate(model.exportedAt,true);
    byId("pick").textContent="Open newer copy";
    view("home");
  }
  for (const btn of nav) btn.onclick=()=>view(btn.dataset.page);
  year.onchange=()=>{setGroups();view(selectedView);};
  group.onchange=()=>{setPeople();view(selectedView);};
  person.onchange=()=>view(selectedView);
  byId("choose").onclick=()=>fileInput.click();
  byId("close").onclick=()=>{clear();byId("choose").focus();};
  window.addEventListener("pagehide",clear);
  fileInput.onchange=async()=>{
    const file=fileInput.files[0];
    if (!file) return;
    clear();
    const ticket=request;
    byId("message").textContent="Opening iPad copy…";
    try {
      if (file.size>64*1024*1024) throw Error("File too large");
      const raw=await file.text();
      if (ticket===request) open(loadBackup(raw));
    } catch {
      if(ticket!==request) return;
      clear();
      byId("message").textContent="Could not open this file. Choose a complete Daily or Weekly Stage JSON up to 64 MB.";
    }
  };
})();
