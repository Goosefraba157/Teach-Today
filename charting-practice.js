/* Sample Section 4 UI. Neither the teacher application nor its storage is loaded. */
(() => {
  "use strict";
  const api = window.TeachTodayDictationWordErrors;
  const fixtures = {
    top: {
      struck: "s t r u ck", wishes: "w i sh es:suffix", scolds: "s c old:glued s:suffix",
      phobic: "pho:syllable bic:syllable", "pocket-size": "pock:syllable et:syllable size:syllable",
      grant: "g r an:glued t", twist: "t w i s t", splash: "s p l a sh", sprint: "s p r i n t",
      trunk: "t r unk:glued", switch: "s w i tch", impacts: "im:prefix pact:latin s:suffix",
      slept: "s l e p t", brand: "b r an:glued d", spoke: "s p o k e"
    },
    bottom: {
      plimpt: "p l i m p t", scret: "s c r e t", clusp: "c l u s p", bleple: "b l e p l e",
      closhed: "c l o sh ed:suffix", gly: "g l y:vowel", crent: "c r e n t", pront: "p r o n t",
      splig: "s p l i g", chust: "ch u s t", frand: "f r an:glued d", skemp: "s k e m p",
      drish: "d r i sh", glonk: "g l onk:glued", vish: "v i sh"
    }
  };
  const innerCards = { pho: "ph o", bic: "b i c", pock: "p o ck", et: "e t", size: "s i z e", im: "i m", pact: "p a c t" };
  const byId = id => document.getElementById(id);
  const halfName = half => half === "top" ? "Top · real words" : "Bottom · nonsense words";
  function splitCards(split) {
    return split.split(" ").map(token => {
      const [text, type] = token.split(":");
      return { text, type: type || (/^[aeiou]$/.test(text) ? "vowel" : "consonant") };
    });
  }
  const records = Object.entries(fixtures).flatMap(([half, words]) => Object.entries(words).map(([word, split]) => ({ half, word, split, correct: true, said: "", detail: undefined })));
  const views = new Map();
  let activeHalf = "top";
  let selected = records[0];
  let mode = "said";
  let startedAt = null;
  let elapsed = 0;
  const status = message => { byId("dockStatus").textContent = message; };

  const editor = api.mountTextResponse(byId("saidEditor"), {
    keyboard: true,
    label: "What the student said for the selected word",
    onChange(value) { selected.said = value; updateCell(selected); },
    onCommit() { status(selected.said.trim() ? "Response recorded" : "Response cleared"); }
  });

  function updateCell(record) {
    record.cell.dataset.selected = String(record === selected);
    record.scoreButton.dataset.correct = String(record.correct);
    record.scoreButton.textContent = record.correct ? "OK" : "Missed";
    record.scoreButton.setAttribute("aria-label", `${record.correct ? "Mark missed" : "Mark correct"}: ${record.word}`);
    record.saidButton.textContent = record.said || (record.detail ? "Sound details" : "Said…");
    record.saidButton.dataset.detail = String(Boolean(record.detail));
    record.saidButton.setAttribute("aria-label", `Enter response for ${record.word}`);
    const active = records.filter(item => item.half === activeHalf);
    byId("score").textContent = `${active.filter(item => item.correct).length}/15 correct`;
  }

  function finishDetails() {
    const view = views.get(selected);
    return !view || view.controller.finish();
  }

  function viewFor(record) {
    if (views.has(record)) return views.get(record);
    const container = document.createElement("div");
    byId("soundsPanel").append(container);
    const item = { value: record.word, category: record.half === "top" ? "Real words" : "Nonsense words" };
    const controller = api.mount(container, {
      items: [item],
      cardsFor: () => ({ items: splitCards(record.split) }),
      splitSounds: word => splitCards(innerCards[word] || [...word].join(" ")),
      read: () => ({ record: record.correct ? null : { ...(record.detail ? { spellingDetails: record.detail } : {}) }, ambiguous: false }),
      write(_, previous, next) {
        const receipt = { correct: record.correct, detail: record.detail };
        record.correct = !next.missed;
        record.detail = next.spellingDetails;
        updateCell(record);
        return { receipt, persistence: Promise.resolve() };
      },
      combineUndo: first => first,
      undo(_, receipt) { Object.assign(record, receipt); updateCell(record); },
      retry: () => Promise.resolve()
    });
    const view = { container, controller };
    views.set(record, view);
    return view;
  }

  function refreshDock() {
    byId("target").textContent = selected.word;
    byId("targetHalf").textContent = halfName(selected.half);
    byId("saidTab").setAttribute("aria-pressed", String(mode === "said"));
    byId("soundsTab").setAttribute("aria-pressed", String(mode === "sounds"));
    byId("saidPanel").hidden = mode !== "said";
    byId("soundsPanel").hidden = mode !== "sounds";
    editor.setValue(selected.said);
    if (mode === "sounds") viewFor(selected).controller.refresh();
    for (const [record, view] of views) view.container.hidden = record !== selected || mode !== "sounds";
    updateCell(selected);
  }

  function selectRecord(record) {
    if (!finishDetails()) { status("Finish the selected sound response first."); return false; }
    const previous = selected;
    selected = record;
    activeHalf = record.half;
    for (const section of document.querySelectorAll("[data-half-section]")) section.classList.toggle("active-chart-section", section.dataset.halfSection === activeHalf);
    byId("timerTitle").textContent = `${activeHalf === "top" ? "Top" : "Bottom"} half timer`;
    updateCell(previous);
    refreshDock();
    status("");
    return true;
  }

  for (const half of ["top", "bottom"]) {
    const section = document.createElement("section");
    section.className = "chart-section" + (half === activeHalf ? " active-chart-section" : "");
    section.dataset.halfSection = half;
    section.innerHTML = `<div class="practice-half-heading"><strong>${halfName(half)}</strong></div><div class="chart-board"></div>`;
    byId("boards").append(section);
    for (const record of records.filter(item => item.half === half)) {
      const cell = document.createElement("div"); cell.className = "chart-cell";
      const word = document.createElement("button"); word.className = "chart-word"; word.type = "button"; word.textContent = record.word;
      const score = document.createElement("button"); score.className = "word-score"; score.type = "button";
      const said = document.createElement("button"); said.className = "said-summary"; said.type = "button";
      cell.append(word, score, said); section.querySelector(".chart-board").append(cell);
      Object.assign(record, { cell, scoreButton: score, saidButton: said });
      word.addEventListener("click", () => selectRecord(record));
      said.addEventListener("click", () => { if (finishDetails()) { mode = "said"; selectRecord(record); } });
      score.addEventListener("click", () => {
        if (!selectRecord(record)) return;
        record.correct = !record.correct;
        if (record.correct) record.detail = undefined;
        updateCell(record);
        if (mode === "sounds") viewFor(record).controller.refresh();
        status(record.correct ? "Marked correct" : "Miss recorded");
      });
      updateCell(record);
    }
  }
  byId("saidTab").addEventListener("click", () => { if (finishDetails()) { mode = "said"; refreshDock(); } });
  byId("soundsTab").addEventListener("click", () => { if (finishDetails()) { mode = "sounds"; refreshDock(); } });
  byId("clearSaid").addEventListener("click", () => { selected.said = ""; editor.setValue(""); updateCell(selected); status("Response cleared"); });
  function updateTimer() { byId("time").textContent = `${Math.floor((elapsed + (startedAt === null ? 0 : performance.now() - startedAt)) / 1000)} sec`; }
  byId("start").addEventListener("click", () => { if (startedAt === null) { startedAt = performance.now(); byId("timerStatus").textContent = "Timing"; } });
  function pauseTimer() { if (startedAt !== null) { elapsed += performance.now() - startedAt; startedAt = null; } updateTimer(); }
  byId("pause").addEventListener("click", () => { pauseTimer(); byId("timerStatus").textContent = "Paused"; });
  byId("stop").addEventListener("click", () => { if (finishDetails()) { pauseTimer(); byId("timerStatus").textContent = "Stopped"; status("Sample chart completed"); } });
  setInterval(updateTimer, 200);
  byId("reset").addEventListener("click", () => location.reload());
  refreshDock();
})();
