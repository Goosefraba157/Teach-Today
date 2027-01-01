// The pilot reads evidence only. Its editor never enters the official planner.
(() => {
  "use strict";
  // Preserve the published chart inputs for the local Logos planner. Its private
  // review files match the exact resulting selection, including field order.
  // Do not send Teach Today or Mr. Fig choices to this source.
  function logosChartBase(state,group,student,indexes) {
    const id=group.studentIds?.[student];
    if(!id || !group.id || !group.students.includes(student)) return null;
    const rows=indexes.TTPlannerEvidence.linked(state,group,id).filter(r=>r.groupId===group.id);
    const last=rows.at(-1);
    if(!last) return null;
    if((state.masterRecords||[]).some(r=>r.studentId===id && r.schoolYearId===group.schoolYearId &&
      r.groupId===group.id && !r.historicalBaseline && r.total===15 && Number.isInteger(r.correct) &&
      !["A","AB","N"].includes(r.level) && Date.parse(r.date)>=Date.parse(last.date) &&
      group.history?.some(p=>p.id===r.planId&&!p.excludedFromLessonSequence&&p.status!=="Test"&&
        p.lessons?.some(l=>l.id===r.lessonId&&(!l.individualStudentId||l.individualStudentId===id))))) return null;
    const step=last.substep,bank=indexes.readerChartIndex?.[step];
    if(!bank?.[last.level]?.[last.wordlistPage]) return null;
    const level=last.level==="N" ? (bank.AB ? "AB" : "A") : last.level;
    const pages=k=>Object.keys(bank[k]||{}).map(Number).sort((a,b)=>a-b);
    const here=rows.filter(r=>r.substep===step);
    const attempts=[...new Map(here.filter(r=>r.level===level).map(r=>[r.planId,r])).values()];
    const ready=attempts.length>0 && attempts.reduce((n,r)=>n+r.correct,0)>=12*attempts.length;
    const unused=pages(level).filter(p=>!attempts.some(r=>Number(r.wordlistPage)===p));
    let page=Number(last.wordlistPage),type=last.level;
    if(type==="N") page=pages("N").find(p=>p>page)||page;
    else if(last.correct>=12 || ready){
      if(unused.length) page=unused.find(p=>p>page)||unused[0];
      else if(ready && new Set(here.map(r=>r.planId)).size>=2 && pages("N").length){
        type="N";page=pages("N")[0];
      }
    }
    const half=page===Number(last.wordlistPage)&&type===last.level&&last.chartHalf==="bottom"?"top":"bottom";
    if(bank[type][page][half[0]]?.length!==15)return null;
    const sentences=indexes.readerSentenceIndex?.[step]?.[level]||{};
    const suggested=indexes.TeachTodayEnhancedPlanning?.findSentenceRecommendation?.(step,level,page)?.p;
    const sentence=Number(sentences[suggested]?suggested:Object.keys(sentences)[0])||null;
    // The published selection serializes picks and slots before passage. Logos fills both.
    return {step,page,type,score:last.correct,date:last.date,selection:{page,type,sentence,half,picks:{},slots:[]},
      minimum:indexes.TTPlannerEvidence.pageLoad(indexes.readerChartIndex,step).min,
      key:JSON.stringify([group.schoolYearId,group.id,id,last.planId,last.date,last.correct,last.full])};
  }
  function recommend(state, group, student, indexes) {
    const id = group.studentIds?.[student];
    if (!id || !group.id || !group.students.includes(student)) return null;
    const plans = new Map((group.history || []).filter(p => p.id && !p.excludedFromLessonSequence
      && p.status !== "Test").map(p => [p.id,p]));
    const matches = r => r.studentId === id && r.schoolYearId === group.schoolYearId
      && r.planId && r.lessonId && plans.get(r.planId)?.lessons?.some(l => l.id === r.lessonId);
    const api = typeof document === "undefined" ? require("./planner-evidence") : indexes.TTPlannerEvidence;
    if (!api?.planChart) return null;
    const all = api.linked(state.groups ? state : {...state,groups:[group]},group,id);
    const rows = all.filter(r => r.groupId === group.id);
    const last = rows.at(-1);
    if (!last || !indexes.readerChartIndex?.[last.substep]?.[last.level]?.[last.wordlistPage]) return null;
    // Never fall back to an older supported chart after a newer unsupported assessment.
    if ((state.masterRecords || []).some(r => matches(r) && r.groupId === group.id && !r.historicalBaseline &&
        r.total === 15 && Number.isInteger(r.correct) && r.correct >= 0 && r.correct <= 15 &&
        !["A","AB","N"].includes(r.level) && Date.parse(r.date) >= Date.parse(last.date))) return null;
    const decision = api.planChart(all,last.substep,indexes.readerChartIndex);
    if (!decision) return null;
    const {average,choice,canMove} = decision;
    const count = decision.rows.length;
    const plan = plans.get(last.planId);
    const lesson = plan.lessons.find(l => l.id === last.lessonId);
    const assessments = (group.dictationAssessments || []).filter(matches);
    const encoded = assessments.some(r => r.planId === last.planId && r.lessonId === last.lessonId
      && r.assessmentStatus === "assessed" && r.assessedCategories?.includes("5 real words"));
    // The evidence identity and legacy Fig files stay anchored to the chart actually taught.
    const {step,page,type,half} = choice || {step:last.substep,page:Number(last.wordlistPage),type:last.level,half:last.chartHalf||"bottom"};
    const bank = indexes.readerChartIndex[step];
    const level = type === "N" ? (bank.AB ? "AB" : "A") : type;
    const reason = !choice ? decision.action+". Review placement before repeating the last chart." :
      canMove ? "The real-word average and required checks meet 12/15. Preview the next substep." :
      type === "N" ? "Check transfer with unfamiliar nonsense words before advancing." :
      average >= 12 || last.correct >= 12 ? "Review earlier misses briefly, then check the suggested page." :
      "Practice the missed patterns before checking accuracy again.";
    const entry = bank[type][page];
    const check = entry[half === "top" ? "t" : "b"] || [];
    if (check.length !== 15) return null;
    const review = [...new Set(rows.slice().reverse().filter(r => r.level !== "N")
      .flatMap(r => r.wrongWords || []).filter(w => typeof w === "string" && !check.includes(w)))].slice(0,6);
    const dict = indexes.teachTodayDictationWordIndex?.substeps || {};
    const prior = rows.slice().reverse().find(r => r.substep !== step)?.substep;
    const pool = (dict[step]?.r || []).filter(w => !check.includes(w) && !review.includes(w));
    const recent = new Set(assessments.flatMap(r => r.categories?.["5 real words"] || []));
    const unused = words => words.filter(w => !recent.has(w) && !review.includes(w) && !check.includes(w));
    // Spread the check across word families instead of taking an alphabetical run.
    const families = new Set();
    function varied(words, limit) {
      const chosen = [];
      for (const word of words) {
        const family = word.slice(0,3);
        if (families.has(family)) continue;
        families.add(family);
        chosen.push(word);
        if (chosen.length === limit) break;
      }
      return chosen;
    }
    const previous = varied(unused(dict[prior]?.r || []),2);
    const independent = [...new Set([...previous,...varied(unused(pool),5-previous.length),...unused(pool)])].slice(0,5);
    const available = pool.filter(w => !independent.includes(w));
    families.clear();
    const practice = [...new Set([...varied(available,5),...available])];
    const build = type === "N" ? practice.slice(0,6) : (entry[half === "top" ? "b" : "t"] || [])
      .filter(w => !check.includes(w) && !independent.includes(w)).slice(0,7);
    const sounds = [...new Set([...review,...build].flatMap(w =>
      w.toLowerCase().match(/^(?:str|spr|scr|spl|[bcdfghjklmnprstvwz][lr])|[aeiou]n[gk]|ind|ild|old|sh|ch|th|ck|ph|tch|[aeiou]/g) || []))].slice(0,9);
    const sentences = indexes.readerSentenceIndex?.[step]?.[level] || {};
    const suggested = indexes.TeachTodayEnhancedPlanning?.findSentenceRecommendation?.(step,level,page)?.p;
    const sentence = sentences[suggested] ? suggested : Object.keys(sentences)[0];
    const story = step === last.substep ? lesson.section9Story : null;
    const fields = [
      ["Sound review", sounds.join(" · ")],
      ["Word building", [review.length && "Review: "+review.join(", "),build.length && "Build: "+build.join(", ")].filter(Boolean).join("\n")],
      ["Word cards", practice.slice(5,12).join(", ")],
      ["Decoding check", step+" "+type+" · p. "+page+" · "+half+" half\n"+check.join(", ")],
      ["Sentence reading", sentence ? "p. "+sentence+"\n"+(sentences[sentence].s || []).slice(0,2).join("\n") : ""],
      ["Sound dictation", sounds.slice(0,5).join(", ")],
      ["Spelling practice", practice.slice(0,5).join(", ")],
      ["Independent dictation", independent.join(", ")],
      ["Connected text", step === last.substep ? [story?.title,story?.readerPageStart || lesson.passagePageNumber].filter(Boolean).join(" · p. ") : "Choose a passage for "+step]
    ];
    const slots = independent.map(word => ({word,substep:dict[step]?.r?.includes(word) ? step : prior}));
    const picks = {section2Review:review, section2Current:build, section3Current:practice.slice(5,12),
      section7Current:practice.slice(0,5)};
    return {selection:{page,type,sentence:Number(sentence)||null,half,picks,slots},fields,reason,page,type,count,average,encoded,
      step:last.substep,targetStep:step,minimum:decision.min,score:last.correct,date:last.date,
      previous:plan.lessonNumber || lesson.lessonSequence, key:JSON.stringify([group.schoolYearId,group.id,id,last.planId,last.date,last.correct,encoded])};
  }
  // Match a teacher-selected lesson to its evidence without including roster identifiers in the file.
  function evidenceKey(state, group, name, result) {
    const id = group.studentIds[name];
    const evidence = state.masterRecords.filter(r => r.studentId === id && r.schoolYearId === group.schoolYearId
      && !r.historicalBaseline && r.total === 15 && Number.isInteger(r.correct))
      .map(r => JSON.stringify([r.date,r.planId,r.lessonId,r.substep,r.level,r.wordlistPage,r.chartHalf,r.correct,r.wrongWords])).sort();
    return JSON.stringify([result.key,evidence]);
  }

  async function evidenceTag(state, group, name, result) {
    const bytes = new TextEncoder().encode(evidenceKey(state,group,name,result));
    const hash = await crypto.subtle.digest("SHA-256",bytes);
    return Array.from(new Uint8Array(hash),byte => byte.toString(16).padStart(2,"0")).join("");
  }

  // Only accept lesson content. Identity, dates, numbering and saved-plan flags belong to V1.
  function unpackSelection(data) {
    if (!data) return null;
    const allowed = new Set(["section2Review","section2Current","section2ReviewB2","section2CurrentB2",
      "section3Review","section3Current","section6Vowels","section6Consonants","section6Welded","section6Elements",
      "section7Review","section7Current","section7Nonsense","section7Hfw","dictationSounds","dictationElements",
      "dictationNonsense","dictationPhrases","dictationSentences","readerSentences"]);
    const safe = v => typeof v === "string" && v.trim() && v.length <= 240 && !/[<>\x00-\x1f]/.test(v);
    const {page,type,half,sentence,picks,slots,passage} = data;
    if (!Number.isSafeInteger(page) || !Number.isSafeInteger(sentence) || !["A","AB","N"].includes(type)
        || !["top","bottom"].includes(half) || (passage != null && !Number.isSafeInteger(passage))
        || !picks || !Object.keys(picks).length || Object.entries(picks).some(([k,v]) =>
          !allowed.has(k) || !Array.isArray(v) || v.length > 30 || !v.every(safe))
        || !Array.isArray(slots) || slots.length !== 5 || slots.some(s =>
          !safe(s?.word) || typeof s.substep !== "string" || !/^\d{1,2}\.\d+$/.test(s.substep))) throw Error("format");
    if (data.substep != null && (typeof data.substep !== "string" || !/^\d{1,2}\.\d+$/.test(data.substep))) throw Error("format");
    return {page,type,half,sentence,passage,...(data.substep ? {substep:data.substep} : {}),picks,slots:slots.map(({word,substep})=>({word,substep}))};
  }

  function readFig(text, tag) {
    const file = JSON.parse(text);
    const valid = value => typeof value === "string" && value.trim() && value.length <= 3000;
    if (file?.format !== "tt-fig-1" || !valid(file.focus) || !Array.isArray(file.sections)
        || file.sections.length !== 9 || !file.sections.every(valid)) throw Error("format");
    if (!tag || file.evidence !== tag) throw Error("mismatch");
    return { reason:file.focus, values:file.sections, selection:unpackSelection(file.customize) };
  }

  // Stage owns the file so its existing drive.file grant can read later in-place updates.
  // Never use the backup upload path or modify an existing file during polling.
  const inboxName = "Mr. Fig Stage Inbox.json";
  async function readInbox(request, create) {
    async function find(query) {
      const fields = "nextPageToken,incompleteSearch,files(id,shared,ownedByMe,size,mimeType)";
      const result = await request("files?spaces=drive&pageSize=2&fields="+encodeURIComponent(fields)
        +"&q="+encodeURIComponent("trashed=false and 'me' in owners and "+query));
      const files = result.files;
      if (!Array.isArray(files) || result.incompleteSearch || result.nextPageToken || files.length > 1
          || files.some(f => !f.ownedByMe || f.shared !== false || !/^[\w-]+$/.test(f.id))) throw Error("private");
      return files[0];
    }
    const root = await find("mimeType='application/vnd.google-apps.folder' and name='Teach Today Backups'");
    if (!root) throw Error("folder");
    const file = await find("'"+root.id+"' in parents and name='"+inboxName+"'");
    if (!file) {
      await create(root.id);
      return [];
    }
    if (file.mimeType !== "application/json" || !(Number(file.size) > 0 && Number(file.size) <= 524288)) throw Error("format");
    const data = await request("files/"+file.id+"?alt=media");
    if (data?.format !== "tt-fig-inbox-1" || !Array.isArray(data.lessons) || data.lessons.length > 100) throw Error("format");
    const seen = new Set();
    for (const item of data.lessons) {
      if (!/^[a-f0-9]{64}$/.test(item?.evidence) || seen.has(item.evidence)) throw Error("format");
      readFig(JSON.stringify(item),item.evidence);
      seen.add(item.evidence);
    }
    return data.lessons;
  }

  async function stageInbox() {
    // A separate short-lived grant keeps failed reads out of the backup status UI.
    let token = await ttNativeDriveAccessToken({interactive:false});
    const send = async (url, options = {}) => {
      for (let attempt=0; attempt<2; attempt++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(),20000);
        try {
          const response = await fetch(url,{...options,cache:"no-store",redirect:"error",
            signal:controller.signal,headers:{...options.headers,Authorization:"Bearer "+token}});
          if (response.status === 401 && !attempt) {
            token = await ttNativeDriveAccessToken({interactive:false});
            continue;
          }
          if (!response.ok) throw Error("drive");
          return await response.json();
        } finally { clearTimeout(timeout); }
      }
    };
    return readInbox(path => send("https://www.googleapis.com/drive/v3/"+path),async parent => {
      const boundary = "fig-"+crypto.randomUUID();
      const metadata = {name:inboxName,parents:[parent],mimeType:"application/json"};
      const body = [metadata,{format:"tt-fig-inbox-1",lessons:[]}].map(value =>
        "--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(value)+"\r\n").join("")+"--"+boundary+"--\r\n";
      const created = await send("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",{
        method:"POST",headers:{"Content-Type":"multipart/related; boundary="+boundary},body
      });
      if (!created?.id) throw Error("drive");
    });
  }

  async function matchInbox(state, lessons, indexes) {
    const matches = new Map();
    if (!lessons.length) return matches;
    const byTag = new Map(lessons.map(item => [item.evidence,item]));
    for (const group of state.groups || []) {
      if (group.status !== "active" || group.schoolYearId !== state.activeSchoolYearId) continue;
      for (const name of group.students || []) {
        const result = recommend(state,group,name,indexes);
        if (!result) continue;
        const key = evidenceKey(state,group,name,result);
        const tag = await evidenceTag(state,group,name,result);
        const lesson = byTag.get(tag);
        if (lesson) matches.set("fig/"+key,readFig(JSON.stringify(lesson),tag));
      }
    }
    return matches;
  }

  if (typeof document === "undefined") {
    module.exports = Object.assign(recommend,{logosChartBase,evidenceTag,readFig,readInbox,matchInbox});
    return;
  }
  const library = document.getElementById("ttHomeLessonLibrary");
  if (!library || !window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal
      || document.getElementById("ttRecommendedNext")) return;
  const template = document.createElement("template");
  template.innerHTML = '<button id="ttRecommendedNext" class="home-data-button" type="button" aria-haspopup="dialog"><img src="assets/home-icons/file-earmark-text.svg" alt="" aria-hidden="true"><span class="home-nav-text">Recommended Next Lesson</span></button>';
  const launch = template.content.firstElementChild;
  let ready = new Map(), lastState, pending, lastCheck = 0;
  let status = "Checking the Stage inbox…";
  const native = () => typeof ttNativeDriveAvailable === "function" && ttNativeDriveAvailable();
  function announce(message) {
    status = message;
    const count = lastState === appState ? ready.size : 0;
    launch.querySelector("span").textContent = "Recommended Next Lesson"+(count ? " · "+count+" ready" : "");
    launch.dispatchEvent(new Event("fig-status"));
  }
  async function refresh(force = false) {
    if (!native() || document.hidden || pending || typeof appState === "undefined") return;
    if (!force && Date.now()-lastCheck < 30000) return;
    lastCheck = Date.now();
    if (!navigator.onLine) { announce("Offline. Rechecking when online."); return; }
    pending = true;
    try {
      const lessons = await stageInbox();
      const state = appState;
      const matched = await matchInbox(state,lessons,window);
      if (state !== appState) return;
      lastState = state;
      ready = matched;
      const time = new Date().toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
      announce("Drive checked "+time+" · "+(matched.size ? matched.size+(matched.size===1?" matching lesson ready.":" matching lessons ready.")
        : lessons.length ? "No current matches. Check for newer charting." : "Stage inbox empty. You can also open a lesson file below."));
    } catch (error) {
      announce(({folder:"No Stage backup folder found. Check the account in Records.",
        private:"Check for duplicate or shared Stage inboxes or backup folders.",
        format:"The Stage inbox needs a valid lesson collection."})[error.message]
        || "Drive unavailable. Retry or reconnect Google Drive in Records.");
    } finally { pending = false; }
  }

  const drafts = new WeakMap();
  window.TTRecommendations = {
    recommend, logosChartBase, evidenceKey, native, refresh, status:()=>status,
    incoming(state,key) { return state === lastState && ready.get("fig/"+key); },
    useIncoming(state,key) {
      if (!this.incoming(state,key)?.selection) return false;
      drafts.get(state)?.delete("fig/"+key);
      return true;
    },
    get(state,key) { return drafts.get(state)?.get("fig/"+key) || (state === lastState && ready.get("fig/"+key)); },
    async open(file,state,group,name,result) {
      if (file.size > 65536) throw Error("format");
      const key = evidenceKey(state,group,name,result);
      const tag = await evidenceTag(state,group,name,result);
      const lesson = readFig(await file.text(),tag);
      if (state !== appState || key !== evidenceKey(state,group,name,result)) throw Error("mismatch");
      const cache = drafts.get(state) || new Map();
      if (cache.has("fig/"+key) && !window.confirm("Replace the imported Mr. Fig file for this student?")) return false;
      cache.set("fig/"+key,lesson);
      drafts.set(state,cache);
      return true;
    }
  };
  launch.addEventListener("click", () => {
    const host = document.createElement("div");
    const root = host.attachShadow({mode:"open"});
    root.innerHTML = `
      <style>
        dialog{width:min(760px,94vw);max-width:94vw;max-height:90dvh;padding:0;border:0;border-radius:20px;color:#19384b;background:#f5f8fa;font:15px/1.45 system-ui;box-shadow:0 20px 80px #09283844}
        dialog::backdrop{background:#102a43a8}
        header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
        header,footer{position:sticky;background:white;padding:14px 20px;z-index:1}
        header{top:0;border-bottom:1px solid #dce5ec}footer{bottom:0;border-top:1px solid #dce5ec}
        h2{font-size:clamp(17px,3vw,22px);margin:0}small{font-size:13px;color:#486379}
        main{padding:16px 20px}.row label{flex:1;min-width:130px}
        #student{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
        #student button{padding:6px 10px;min-height:36px;font-size:14px;border-radius:18px}
        #student button[aria-pressed=true]{background:#10675f;color:white}
        label{display:block;font-weight:650}select,textarea,button{font:inherit;color:inherit;border:1px solid #bdcfd8;background:white;border-radius:10px;padding:10px;box-sizing:border-box}
        select,textarea{width:100%;margin-top:5px;font-weight:400;font-size:16px}
        button{cursor:pointer;font-weight:650}footer button{background:#126663;color:white;border:none;padding-inline:22px}
        .tabs{display:flex;gap:5px;background:#e3ebef;padding:4px;border-radius:13px;margin-bottom:14px}
        .tabs button{flex:1;border:0;background:transparent;font-size:14px}
        .tabs button[aria-pressed=true]{background:#126663;color:white}
        #file{max-width:100%;margin:10px 0}#feedback{color:#9b382a;margin:0}
        #note{background:#e1f3ef;color:#12514d;border-radius:12px;padding:14px;white-space:pre-line}
        #fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        #fields label:last-child{grid-column:1/-1}textarea{resize:vertical;display:block}
        @media(max-width:560px){#fields{grid-template-columns:1fr}header,footer,main{padding:12px}footer small{max-width:65%}}
      </style>
      <dialog aria-labelledby="title"><header><div><small>Individual pilot</small><h2 id="title">Recommended Next Lesson</h2></div><button id="close">Close</button></header>
      <main><div class="tabs" role="group" aria-label="Recommendation source"><button id="auto" aria-pressed="true">Teach Today</button><button id="fig" aria-pressed="false">Mr. Fig Recommended Lesson</button></div>
      <div class="row"><label>Group<select id="group"></select></label><div id="student" role="group" aria-label="Student"></div></div>
      <div id="importer" hidden><div id="drive" hidden><p id="status" role="status"></p><button id="refresh">Check Drive now</button></div><label>Open lesson from Files or Google Drive<input id="file" type="file" accept=".json,application/json"></label>
      <small>Choose a Mr. Fig lesson file. Full backups are not supported.</small><p role="alert" id="feedback"></p></div>
      <p id="note" role="status"></p><div id="fields"></div></main>
      <footer><small>Edits stay here until reload. No official lesson is saved.</small><button id="done">Done</button></footer></dialog>`;
    const $ = id => root.getElementById(id);
    const dialog = root.querySelector("dialog");
    document.body.append(host);
    // Do not let teaching shortcuts handle keystrokes inside the editor.
    dialog.addEventListener("keydown", event => event.stopPropagation());
    dialog.onclose = () => host.remove();
    $("close").onclick = $("done").onclick = () => dialog.close();
    dialog.showModal();
    const fail = () => {
      $("fields").replaceChildren();
      $("note").textContent = "No supported chart found. This pilot needs a linked 15-word A, AB or N result.";
    };
    try {
      const state = appState;
      const groups = state.groups.filter(g => g.status === "active" && g.students?.length &&
        (!state.activeSchoolYearId || g.schoolYearId === state.activeSchoolYearId));
      const selected = () => groups[$("group").selectedIndex];
      const cache = drafts.get(state) || new Map();
      drafts.set(state,cache);
      let fig = false, generation = 0, studentIndex = -1;
      function clearPicker() {
        generation++;
        $("file").value = "";
        $("file").disabled = true;
        $("feedback").textContent = "";
      }
      const show = () => {
        clearPicker();
        $("importer").hidden = !fig;
        fail();
        try {
          const group = selected();
          const name = group?.students[studentIndex];
          if (!name || state !== appState) {
            $("note").textContent = "Choose a student to see a lesson.";
            return;
          }
          const result = recommend(state,group,name,window);
          if (!result) return;
          const key = fig ? "fig/"+evidenceKey(state,group,name,result) : result.key;
          let reason = result.reason;
          if (fig) {
            $("file").disabled = false;
            const token = generation;
            $("file").onchange = async () => {
              const file = $("file").files[0];
              if (!file) return;
              $("file").disabled = true;
              try {
                if (file.size > 65536) throw Error("format");
                const text = await file.text();
                const tag = await evidenceTag(state,group,name,result);
                const lesson = readFig(text,tag);
                if (token !== generation || !dialog.open || appState !== state) return;
                if (cache.has(key) && !window.confirm("Replace this session’s Mr. Fig draft with the selected file?")) return;
                cache.set(key,lesson);
                show();
              } catch (error) {
                if (token === generation) $("feedback").textContent = error.message === "mismatch"
                  ? "Student or chart history does not match. Check the student or request a fresh lesson."
                  : "Could not open this lesson. Use a valid Mr. Fig JSON file in a secure browser.";
              } finally {
                if (token === generation) { $("file").disabled = false; $("file").value = ""; }
              }
            };
            if (state === lastState && ready.has(key) && !cache.has(key)) {
              const incoming = ready.get(key);
              cache.set(key,{...incoming,values:incoming.values.slice(),fromDrive:true});
            }
            const saved = cache.get(key);
            if (!saved) {
              $("note").textContent = "Ready for a lesson file. Latest chart: "+new Date(result.date).toLocaleDateString()+".";
              return;
            }
            reason = saved.reason;
          }
          const avg = result.average == null ? "" : " · Average "+result.average.toFixed(1)+"/15";
          $("note").textContent = result.step+" · "+result.count+" charted lessons"+(result.previous ? " · Last lesson "+result.previous : "")
            +"\nSection 4 "+result.score+"/15"+avg+" · Section 8 "+(result.encoded?"recorded":"pending")
            +" · "+new Date(result.date).toLocaleDateString()+"\n"+reason;
          const values = fig ? cache.get(key).values : cache.get(key) || result.fields.map(([,value]) => value);
          result.fields.forEach(([title],i) => {
            const label = document.createElement("label");
            label.textContent = (i+1)+" · "+title;
            const box = document.createElement("textarea");
            box.rows = i === 3 || i === 4 ? 4 : 2;
            box.placeholder = "Add a selection";
            box.value = values[i];
            box.oninput = () => { values[i] = box.value; if (!fig) cache.set(key,values); };
            label.append(box);
            $("fields").append(label);
          });
        } catch { fail(); }
      };
      function switchSource(value) {
        fig = value;
        $("auto").setAttribute("aria-pressed",String(!fig));
        $("fig").setAttribute("aria-pressed",String(fig));
        show();
      }
      if (native()) {
        $("drive").hidden = false;
        const update = () => {
          $("status").textContent = status;
          const group = selected();
          if (!group || state !== lastState || appState !== state) return;
          group.students.forEach((name,i) => {
            const result = recommend(state,group,name,window);
            const option = $("student").children[i];
            if (!option) return;
            const key = result && "fig/"+evidenceKey(state,group,name,result);
            option.textContent = option.textContent.replace(/ · Ready$/, "")+(ready.has(key) ? " · Ready" : "");
            if (fig && i === studentIndex && key && ready.has(key)) {
              const current = cache.get(key);
              if (!current && !$("file").disabled) show();
              else if (current?.fromDrive && JSON.stringify(current.values) !== JSON.stringify(ready.get(key).values)) {
                $("status").textContent += " Your open draft is preserved. Reopen after reload to use the Drive version.";
              }
            }
          });
        };
        launch.addEventListener("fig-status",update);
        dialog.addEventListener("close",() => launch.removeEventListener("fig-status",update),{once:true});
        $("refresh").onclick = () => { if (!pending) { $("status").textContent = "Checking…"; refresh(true); } };
        $("group").addEventListener("change",() => queueMicrotask(update));
        queueMicrotask(update);
        refresh();
      }
      $("auto").onclick = () => switchSource(false);
      $("fig").onclick = () => switchSource(true);
      function pick() {
        clearPicker();
        studentIndex = -1;
        $("student").replaceChildren();
        selected()?.students.forEach((name,i) => {
          const [first,last] = name.trim().split(/\s+/);
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = first+(last?" "+last[0]+".":"");
          button.setAttribute("aria-pressed","false");
          button.onclick = () => {
            studentIndex = i;
            for (const b of $("student").children) b.setAttribute("aria-pressed",String(b === button));
            show();
          };
          $("student").append(button);
        });

        $("fields").replaceChildren();
        if (selected()?.students.length === 1) return $("student").firstChild.click();
        $("note").textContent = "Choose a student to preview an editable lesson from their saved charting.";
      }
      groups.forEach(g => $("group").add(new Option(g.name,g.id)));
      $("group").value = groups.find(g => g.id === state.selectedGroupId)?.id || groups[0]?.id || "";
      $("group").onchange = pick;
      pick();
    } catch { fail(); }
  });
  library.after(launch);
  if (document.documentElement.dataset.teachTodayNativeDrive === "1") {
    window.addEventListener("online",() => refresh(true));
    window.addEventListener("pageshow",() => refresh());
    document.addEventListener("visibilitychange",() => { if (!document.hidden) refresh(true); });
    setTimeout(() => refresh(),5000);
    setInterval(() => refresh(),5*60*1000);
  }
})();
