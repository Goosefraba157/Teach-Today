// The pilot reads evidence only. Its editor never enters the official planner.
(() => {
  "use strict";
  function recommend(state, group, student, indexes) {
    const id = group.studentIds?.[student];
    if (!id || !group.id || !group.students.includes(student)) return null;
    const plans = new Map((group.history || []).filter(p => p.id && !p.excludedFromLessonSequence
      && p.status !== "Test").map(p => [p.id,p]));
    const matches = r => r.studentId === id && r.schoolYearId === group.schoolYearId
      && r.planId && r.lessonId && plans.get(r.planId)?.lessons?.some(l => l.id === r.lessonId);
    const rows = (state.masterRecords || []).filter(r => matches(r) && r.groupId === group.id
      && !r.historicalBaseline && Number.isFinite(Date.parse(r.date))
      && r.total === 15 && Number.isInteger(r.correct) && r.correct >= 0 && r.correct <= 15)
      .sort((a,b) => Date.parse(a.date) - Date.parse(b.date));
    const last = rows.at(-1);
    if (!last) return null;
    const step = last.substep;
    const bank = indexes.readerChartIndex?.[step];
    const level = last.level === "N" ? (bank?.AB ? "AB" : "A") : last.level;
    if (!["AB","A"].includes(level) || !bank?.[last.level]?.[last.wordlistPage]) return null;
    const pages = type => Object.keys(bank[type] || {}).map(Number).sort((a,b) => a-b);
    const attempts = [...new Map(rows.filter(r => r.substep === step && r.level === level)
      .map(r => [r.planId,r])).values()];
    const average = attempts.length ? attempts.reduce((n,r) => n+r.correct,0) / attempts.length : null;
    const remaining = pages(level).filter(p => !attempts.some(r => Number(r.wordlistPage) === p));
    const plan = plans.get(last.planId);
    const lesson = plan.lessons.find(l => l.id === last.lessonId);
    const assessments = (group.dictationAssessments || []).filter(matches);
    const encoded = assessments.some(r => r.planId === last.planId && r.lessonId === last.lessonId
      && r.assessmentStatus === "assessed" && r.assessedCategories?.includes("5 real words"));
    const count = new Set(rows.filter(r => r.substep === step).map(r => r.planId)).size;
    let page = Number(last.wordlistPage), type = last.level;
    let reason = "Practice the missed patterns and check the other half.";
    const ready = average !== null && average >= 12;
    if (type === "N") {
      reason = ready && last.correct >= 12 && count >= 3
        ? "Review for advancement. Both the average and nonsense check meet 12/15."
        : "Review the nonsense check before advancing. Consider a teacher decision if progress has stalled.";
      page = pages("N").find(p => p > page) || page;
    } else if (last.correct >= 12 || ready) {
      if (remaining.length) {
        page = remaining.find(p => p > page) || remaining[0];
        reason = "Continue to an unused page. Review earlier misses briefly.";
      } else if (ready && count >= 2 && pages("N").length) {
        page = pages("N")[0];
        type = "N";
        reason = "Check transfer with unfamiliar nonsense words before advancing.";
      } else if (ready && count >= 3) {
        reason = "Real-word sequence complete. Review for advancement.";
      }
    }
    const samePage = page === Number(last.wordlistPage) && type === last.level;
    const half = samePage && last.chartHalf === "bottom" ? "top" : "bottom";
    const entry = bank[type][page];
    const review = [...new Set(rows.slice().reverse().filter(r => r.level !== "N")
      .flatMap(r => r.wrongWords || []).filter(w => typeof w === "string"))].slice(0,6);
    const dict = indexes.teachTodayDictationWordIndex?.substeps || {};
    const prior = rows.slice().reverse().find(r => r.substep !== step)?.substep;
    const check = entry[half === "top" ? "t" : "b"] || [];
    if (check.length !== 15) return null;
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
    const story = lesson.section9Story;
    const fields = [
      ["Sound review", sounds.join(" · ")],
      ["Word building", [review.length && "Review: "+review.join(", "),build.length && "Build: "+build.join(", ")].filter(Boolean).join("\n")],
      ["Word cards", practice.slice(5,12).join(", ")],
      ["Decoding check", step+" "+type+" · p. "+page+" · "+half+" half\n"+check.join(", ")],
      ["Sentence reading", sentence ? "p. "+sentence+"\n"+(sentences[sentence].s || []).slice(0,2).join("\n") : ""],
      ["Sound dictation", sounds.slice(0,5).join(", ")],
      ["Spelling practice", practice.slice(0,5).join(", ")],
      ["Independent dictation", independent.join(", ")],
      ["Connected text", [story?.title,story?.readerPageStart || lesson.passagePageNumber].filter(Boolean).join(" · p. ")]
    ];
    return {fields, reason, page, type, count, average, encoded, step, score:last.correct, date:last.date,
      previous:plan.lessonNumber || lesson.lessonSequence, key:JSON.stringify([group.schoolYearId,group.id,id,last.planId,last.date,last.correct,encoded])};
  }
  if (typeof document === "undefined") { module.exports = recommend; return; }
  const library = document.getElementById("ttHomeLessonLibrary");
  if (!library || !window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal
      || document.getElementById("ttRecommendedNext")) return;
  const template = document.createElement("template");
  template.innerHTML = '<button id="ttRecommendedNext" class="home-data-button" type="button" aria-haspopup="dialog"><img src="assets/home-icons/file-earmark-text.svg" alt="" aria-hidden="true"><span class="home-nav-text">Recommended Next Lesson</span></button>';
  const launch = template.content.firstElementChild;
  const drafts = new WeakMap();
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
        label{display:block;font-weight:650}select,textarea,button{font:inherit;color:inherit;border:1px solid #bdcfd8;background:white;border-radius:10px;padding:10px;box-sizing:border-box}
        select,textarea{width:100%;margin-top:5px;font-weight:400;font-size:16px}
        button{cursor:pointer;font-weight:650}footer button{background:#126663;color:white;border:none;padding-inline:22px}
        #note{background:#e1f3ef;color:#12514d;border-radius:12px;padding:14px;white-space:pre-line}
        #fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        #fields label:last-child{grid-column:1/-1}textarea{resize:vertical;display:block}
        @media(max-width:560px){#fields{grid-template-columns:1fr}header,footer,main{padding:12px}footer small{max-width:65%}}
      </style>
      <dialog aria-labelledby="title"><header><div><small>Individual pilot</small><h2 id="title">Recommended Next Lesson</h2></div><button id="close">Close</button></header>
      <main><div class="row"><label>Group<select id="group"></select></label><label>Student<select id="student"></select></label></div>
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
      const show = () => {
        fail();
        try {
          const group = selected();
          const name = group?.students[$("student").selectedIndex - 1];
          if (!name || state !== appState) return;
          const result = recommend(state,group,name,window);
          if (!result) return;
          const avg = result.average == null ? "" : " · Average "+result.average.toFixed(1)+"/15";
          $("note").textContent = result.step+" · "+result.count+" charted lessons"+(result.previous ? " · Last lesson "+result.previous : "")
            +"\nSection 4 "+result.score+"/15"+avg+" · Section 8 "+(result.encoded?"recorded":"pending")
            +" · "+new Date(result.date).toLocaleDateString()+"\n"+result.reason;
          const values = cache.get(result.key) || result.fields.map(([,value]) => value);
          result.fields.forEach(([title],i) => {
            const label = document.createElement("label");
            label.textContent = (i+1)+" · "+title;
            const box = document.createElement("textarea");
            box.rows = i === 3 || i === 4 ? 4 : 2;
            box.placeholder = "Add a selection";
            box.value = values[i];
            box.oninput = () => { values[i] = box.value; cache.set(result.key,values); };
            label.append(box);
            $("fields").append(label);
          });
        } catch { fail(); }
      };
      function pick() {
        $("student").replaceChildren(new Option("Choose student",""));
        selected()?.students.forEach((name,i) => {
          const [first,last] = name.trim().split(/\s+/);
          $("student").add(new Option(first+(last?" "+last[0]+".":""),String(i)));
        });
        $("student").onchange = show;
        $("fields").replaceChildren();
        $("note").textContent = "Choose a student to preview an editable lesson from their saved charting.";
      }
      groups.forEach(g => $("group").add(new Option(g.name,g.id)));
      $("group").value = groups.find(g => g.id === state.selectedGroupId)?.id || groups[0]?.id || "";
      $("group").onchange = pick;
      pick();
    } catch { fail(); }
  });
  library.after(launch);
})();
