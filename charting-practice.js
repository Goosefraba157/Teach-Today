/* Sample Section 4 UI. Neither the teacher application nor its storage is loaded. */
(() => {
  "use strict";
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
  function splitCards(split) {
    return split.split(" ").map(token => {
      const [text, type] = token.split(":");
      return { text, type: type || (/^[aeiou]$/.test(text) ? "vowel" : "consonant") };
    });
  }
  const card = byId("section4");
  let startedAt = null;
  let elapsed = 0;
  let activeHalf = "bottom";

  function updateScore() {
    const cells = [...card.querySelectorAll(`.chart-cell[data-section="${activeHalf}"]`)];
    byId("score").textContent = `${activeHalf === "top" ? "Top" : "Bottom"} half: ${cells.filter(cell => cell.dataset.correct === "true").length}/15 correct`;
  }

  function setScore(cell, correct) {
    cell.dataset.correct = String(correct);
    const button = cell.querySelector(".score-one");
    button.classList.toggle("ok", correct);
    button.classList.toggle("miss", !correct);
    button.textContent = correct ? "OK" : "X";
    button.setAttribute("aria-label", `${correct ? "Mark missed" : "Mark correct"}: ${cell.dataset.word}`);
    updateScore();
  }

  for (const half of ["top", "bottom"]) {
    const board = card.querySelector(`.chart-${half}`);
    for (const word of Object.keys(fixtures[half])) {
      const cell = document.createElement("div");
      cell.className = "chart-cell";
      cell.dataset.word = word;
      cell.dataset.section = half;
      cell.dataset.correct = "true";
      cell.innerHTML = `<div class="chart-word"></div><div class="score-toggle"><button type="button" class="score-one active ok">OK</button></div><input class="said-input" type="text" placeholder="said..." autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false">`;
      cell.querySelector(".chart-word").textContent = word;
      const button = cell.querySelector(".score-one");
      button.setAttribute("aria-label", `Mark missed: ${word}`);
      button.addEventListener("click", () => setScore(cell, cell.dataset.correct !== "true"));
      cell.querySelector(".said-input").setAttribute("aria-label", `Response for ${word}`);
      board.append(cell);
    }
  }

  window.TeachTodayChartingPilot.attach(card, {
    cardsFor: word => ({ items: splitCards(fixtures.top[word] || fixtures.bottom[word]) }),
    splitSounds: word => splitCards(innerCards[word] || [...word].join(" ")),
    setScore
  });
  card.querySelectorAll(".half-toggle").forEach(button => button.addEventListener("click", () => {
    activeHalf = button.dataset.half;
    card.querySelectorAll(".half-toggle").forEach(item => item.classList.toggle("active", item === button));
    card.querySelectorAll(".chart-section").forEach(section => section.classList.toggle("active-chart-section", section.dataset.halfSection === activeHalf));
    card.querySelector(`[data-timer-slot="${activeHalf}"]`).append(byId("ttChartTimerDock"));
    card.querySelector(".chart-timer-title").textContent = `${activeHalf === "top" ? "Top" : "Bottom"} half timer`;
    updateScore();
  }));
  function updateTimer() { byId("time").textContent = `${Math.floor((elapsed + (startedAt === null ? 0 : performance.now() - startedAt)) / 1000)} sec`; }
  byId("start").addEventListener("click", () => { if (startedAt === null) { startedAt = performance.now(); byId("timerStatus").textContent = "Timing"; } });
  function pauseTimer() {
    if (startedAt !== null) { elapsed += performance.now() - startedAt; startedAt = null; }
    updateTimer();
  }
  function saveSample() {
    if (!window.TeachTodayChartingPilot.flush(card)) return;
    pauseTimer();
    byId("timerStatus").textContent = "Stopped";
    byId("sampleStatus").textContent = "Sample chart completed for this practice session.";
  }
  byId("pause").addEventListener("click", () => { pauseTimer(); byId("timerStatus").textContent = "Paused"; });
  byId("stop").addEventListener("click", saveSample);
  byId("save").addEventListener("click", saveSample);
  setInterval(updateTimer, 200);
  byId("reset").addEventListener("click", () => location.reload());
  updateScore();
})();
