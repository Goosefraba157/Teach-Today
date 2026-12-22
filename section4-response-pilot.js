/* Optional teacher-only Section 4 response controls. The chart's own cells,
   score, attempt identity and save lifecycle remain the record authority. */
(function (root) {
  "use strict";
  const controllers = new WeakMap();
  const editorApi = () => root.TeachTodayDictationWordErrors;

  function mapResponse(part, from, to) {
    if (!part || typeof part !== "object") return part;
    if (!Object.prototype.hasOwnProperty.call(part, from)) return { ...part };
    const { [from]: value, ...rest } = part;
    return { ...rest, [to]: value };
  }

  // Spelling and decoding use the same visual offsets, but an observed spoken
  // substitution is stored as `said` in the separate decoding evidence field.
  function toEditorRecord(cell) {
    const detail = cell._ttDecodingDetails;
    const missed = cell.dataset.correct === "false";
    if (!detail) return missed ? {} : null;
    return {
      spellingDetails: {
        ...detail,
        baseMiss: missed,
        parts: Array.isArray(detail.parts) ? detail.parts.map(part => mapResponse(part, "said", "written")) : detail.parts,
        ...(Array.isArray(detail.insertions) ? { insertions: detail.insertions.map(part => mapResponse(part, "said", "written")) } : {})
      }
    };
  }

  function toDecodingDetail(detail) {
    if (!detail || (!detail.sequence && !detail.parts.length && !detail.insertions?.length)) return undefined;
    const { baseMiss, parts, insertions, ...rest } = detail;
    return {
      ...rest,
      parts: parts.map(part => mapResponse(part, "written", "said")),
      ...(insertions?.length ? { insertions: insertions.map(part => mapResponse(part, "written", "said")) } : {})
    };
  }

  function addsEvidence(previous, next) {
    if (!next) return false;
    const changed = (prior = [], current = []) => current.some(part => !prior.some(old => JSON.stringify(old) === JSON.stringify(part)));
    return (next.sequence && !previous?.sequence)
      || changed(previous?.parts, next.parts)
      || changed(previous?.insertions, next.insertions);
  }

  // Scribble delivers ordinary Unicode text. Accept the program's explicit
  // vowel notation and preserve all other recognized characters as entered.
  function normalizeSpokenResponse(value) {
    const accents = { "˘": "\u0306", "¯": "\u0304", "ˉ": "\u0304", "\u0305": "\u0304", "¨": "\u0308" };
    return value.toLowerCase().replace(/([aeiou])([˘¯ˉ\u0305¨])/gu, (_, vowel, accent) => vowel + accents[accent]).normalize("NFC");
  }

  function normalizeResponseInput(input) {
    const value = normalizeSpokenResponse(input.value);
    if (value === input.value) return false;
    const start = normalizeSpokenResponse(input.value.slice(0, input.selectionStart)).length;
    const end = normalizeSpokenResponse(input.value.slice(0, input.selectionEnd)).length;
    input.value = value;
    input.setSelectionRange(start, end);
    return true;
  }

  function markVowel(input, accent) {
    const vowels = Array.from(input.value.matchAll(/\P{M}\p{M}*/gu))
      .filter(letter => /^[aeiou]/i.test(letter[0].normalize("NFD")));
    const start = input.selectionStart, end = input.selectionEnd;
    const vowel = vowels.find(letter => letter.index < end && letter.index + letter[0].length > start)
      || vowels.findLast(letter => letter.index < start) || vowels[0];
    if (!vowel) return;
    const base = vowel[0].normalize("NFD")[0].toLowerCase();
    if (accent === "\u0308" && base !== "u") return;
    input.setRangeText((base + accent).normalize("NFC"), vowel.index, vowel.index + vowel[0].length, "end");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function attach(card, config) {
    if (!card?.querySelector(".chart-halves") || !card.querySelector(".section-action-row") || !editorApi()) return;
    const existing = controllers.get(card);
    if (existing) { existing.rebuild(config); return; }

    const api = editorApi();
    const controls = document.createElement("div");
    controls.className = "tt-chart-pilot-controls";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Charting view");
    controls.innerHTML = `<button type="button" data-chart-mode="original" aria-pressed="true">Original</button><button type="button" data-chart-mode="keyboard" aria-pressed="false">Keyboard <small>pilot</small></button><button type="button" data-chart-mode="cards" aria-pressed="false">Cards <small>pilot</small></button>`;
    card.querySelector(".section-action-row")?.append(controls);

    const halves = card.querySelector(".chart-halves");
    const notesLabel = card.querySelector(".live-notes")?.closest(".notes-label");
    const notesAnchor = document.createComment("Original charting notes position");
    const saveRow = card.querySelector(".save-live-record")?.closest(".save-row");
    const saveAnchor = document.createComment("Original charting save position");
    const workspace = document.createElement("div");
    workspace.className = "tt-chart-pilot-workspace";
    const dock = document.createElement("aside");
    dock.className = "tt-chart-pilot-dock";
    dock.setAttribute("aria-label", "Charting response panel");
    dock.innerHTML = `<div class="tt-chart-response-box"><div class="tt-chart-dock-head"><strong>Reading response</strong><button type="button" data-chart-close aria-label="Close response panel">×</button></div><p class="tt-chart-dock-prompt">Tap a word, its score, or its said field.</p><div class="tt-chart-dock-content" hidden><div class="tt-chart-dock-tabs" role="group" aria-label="Reading response type"><button type="button" data-chart-tab="said" aria-pressed="true">Said</button><button type="button" data-chart-tab="sounds" aria-pressed="false">Sounds</button></div><div class="tt-chart-said-panel"><div class="tt-chart-said-tools"><span>What the student said</span><button type="button" data-chart-clear-said>Clear</button></div><div class="tt-chart-said-editor"></div></div><div class="tt-chart-sounds-panel" hidden></div><p class="tt-chart-dock-status" aria-live="polite"></p></div></div><div class="tt-chart-note-box"${notesLabel ? "" : " hidden"}></div>`;
    const notesBox = dock.querySelector(".tt-chart-note-box");
    const responseBox = dock.querySelector(".tt-chart-response-box");
    const head = dock.querySelector(".tt-chart-dock-head strong");
    const content = dock.querySelector(".tt-chart-dock-content");
    const prompt = dock.querySelector(".tt-chart-dock-prompt");
    const tabs = dock.querySelector(".tt-chart-dock-tabs");
    const saidPanel = dock.querySelector(".tt-chart-said-panel");
    const soundsPanel = dock.querySelector(".tt-chart-sounds-panel");
    const status = dock.querySelector(".tt-chart-dock-status");
    let mode = "original";
    let tab = "said";
    let selected = null;
    let updatingInput = false;
    const detailViews = new Map();
    const cardSplits = new Map();
    const cells = () => [...card.querySelectorAll(".chart-cell[data-word][data-section]")];
    const inputFor = cell => cell.querySelector(".said-input");

    const editor = api.mountTextResponse(dock.querySelector(".tt-chart-said-editor"), {
      keyboard: true,
      label: "What the student said for this word",
      onChange(value) {
        if (!selected?.isConnected) return;
        const input = inputFor(selected);
        if (input.value === value) return;
        updatingInput = true;
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        updatingInput = false;
      },
      onCommit() { status.textContent = "Response recorded for this chart"; }
    });

    // Keep the original Pencil input and its native caret. These three
    // shortcuts correct an accent explicitly without another Scribble attempt.
    const accentBar = document.createElement("div");
    accentBar.className = "tt-chart-accent-bar";
    accentBar.setAttribute("role", "group");
    accentBar.setAttribute("aria-label", "Vowel marks");
    accentBar.innerHTML = `<button type="button" data-accent="\u0306" aria-label="Mark vowel short">ă ˘</button><button type="button" data-accent="\u0304" aria-label="Mark vowel long">ā ¯</button><button type="button" data-accent="\u0308" aria-label="Mark Spanish u">ü</button><button type="button" data-accent="" aria-label="Remove vowel mark">a</button>`;
    let accentInput = null;
    const isResponse = input => input.matches?.(".chart-cell .said-input, .tt-chart-said-editor .tt-detail-custom-input");
    function hideAccents() { accentBar.remove(); accentInput = null; }
    card.addEventListener("focusin", event => {
      const input = event.target;
      if (isResponse(input) && !input.readOnly && !input.hidden) {
        accentInput = input;
        (input.closest(".chart-cell") || input.closest(".tt-detail-custom")).append(accentBar);
      } else if (!accentBar.contains(input)) hideAccents();
    });
    card.addEventListener("focusout", event => {
      if ((event.target === accentInput || accentBar.contains(event.target)) && !accentBar.contains(event.relatedTarget) && event.relatedTarget !== accentInput) hideAccents();
    });
    accentBar.addEventListener("pointerdown", event => event.preventDefault());
    accentBar.addEventListener("click", event => {
      const button = event.target.closest("button[data-accent]");
      if (button && accentInput) markVowel(accentInput, button.dataset.accent);
    });
    card.addEventListener("input", event => {
      if (isResponse(event.target) && !event.isComposing) normalizeResponseInput(event.target);
    }, true);
    card.addEventListener("compositionend", event => {
      if (isResponse(event.target) && normalizeResponseInput(event.target)) event.target.dispatchEvent(new Event("input", { bubbles: true }));
    });

    function splitFor(cell) {
      if (!cardSplits.has(cell)) {
        try {
          const canonical = config.cardsFor(cell.dataset.word);
          const cards = api.buildCards(cell.dataset.word, canonical, config.splitSounds);
          cardSplits.set(cell, { canonical, cards });
        } catch {
          cardSplits.set(cell, { canonical: null, cards: [] });
        }
      }
      return cardSplits.get(cell);
    }

    function renderWord(cell) {
      const label = cell.querySelector(".chart-word");
      const hadCards = label.classList.contains("tt-chart-inline-cards");
      if (mode !== "cards") {
        if (hadCards) {
          label.classList.remove("tt-chart-inline-cards", "tt-dictation-detail-list");
          label.textContent = cell.dataset.word;
        }
        return;
      }
      const { cards } = splitFor(cell);
      const detail = api.readDetail(cell.dataset.word, toEditorRecord(cell));
      if (!cards.length || !detail) {
        if (hadCards) label.classList.remove("tt-chart-inline-cards", "tt-dictation-detail-list");
        label.textContent = cell.dataset.word;
        return;
      }
      label.classList.add("tt-chart-inline-cards", "tt-dictation-detail-list");
      label.innerHTML = `<div class="tt-detail-cards">${api.renderCardRun(cards, detail)}</div>`;
    }

    function viewFor(cell) {
      if (detailViews.has(cell)) return detailViews.get(cell);
      const container = document.createElement("div");
      soundsPanel.append(container);
      const { canonical } = splitFor(cell);
      const controller = api.mount(container, {
        items: [{ value: cell.dataset.word, category: cell.dataset.section === "top" ? "Real words" : "Nonsense words" }],
        cardsFor: () => canonical,
        splitSounds: config.splitSounds,
        read: () => ({ record: toEditorRecord(cell), ambiguous: false }),
        write(_, previous, next) {
          if (!cell.isConnected || !card.contains(cell)) return null;
          const receipt = { detail: cell._ttDecodingDetails, correct: cell.dataset.correct === "true", scoreRevision: cell._ttChartScoreRevision || 0 };
          cell._ttDecodingDetails = toDecodingDetail(next.spellingDetails);
          cell._ttDecodingDetailTouched = true;
          // A confirmed new sound error marks the word missed. Removing a
          // detail alone never silently changes the explicit chart score.
          if (addsEvidence(receipt.detail, cell._ttDecodingDetails)) config.setScore(cell, false);
          renderWord(cell);
          return { receipt, persistence: Promise.resolve() };
        },
        combineUndo: first => first,
        undo(_, receipt) {
          if (!cell.isConnected || !card.contains(cell)) throw new Error("That chart is no longer active.");
          cell._ttDecodingDetails = receipt.detail;
          cell._ttDecodingDetailTouched = true;
          if ((cell._ttChartScoreRevision || 0) === receipt.scoreRevision) config.setScore(cell, receipt.correct);
          renderWord(cell);
        },
        retry: () => Promise.resolve()
      });
      const view = { container, controller };
      detailViews.set(cell, view);
      return view;
    }

    function finish() {
      const view = detailViews.get(selected);
      if (!view) return true;
      return view.controller.finish();
    }

    function refreshDock() {
      prompt.hidden = Boolean(selected);
      content.hidden = !selected;
      dock.querySelector("[data-chart-close]").hidden = !selected;
      head.textContent = selected ? `${selected.dataset.word} · ${selected.dataset.section === "top" ? "Top" : "Bottom"}` : "Reading response";
      if (!selected) return;
      saidPanel.hidden = tab !== "said";
      soundsPanel.hidden = tab !== "sounds";
      tabs.querySelectorAll("[data-chart-tab]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.chartTab === tab)));
      editor.setValue(inputFor(selected).value);
      if (tab === "sounds") viewFor(selected).controller.refresh();
      for (const [cell, view] of detailViews) view.container.hidden = cell !== selected || tab !== "sounds";
      status.textContent = "";
      responseBox.scrollTop = 0;
      requestAnimationFrame(fitResponseKeyboard);
    }

    function selectCell(cell, nextTab = tab) {
      if (!cell?.isConnected || !card.contains(cell)) return false;
      if (selected !== cell || tab !== nextTab) {
        if (!finish()) return false;
        selected?.classList.remove("tt-chart-pilot-selected");
        selected = cell;
        tab = nextTab;
        selected.classList.add("tt-chart-pilot-selected");
        refreshDock();
      } else if (content.hidden) refreshDock();
      return true;
    }

    function clearSelection() {
      if (!finish()) return false;
      selected?.classList.remove("tt-chart-pilot-selected");
      selected = null;
      refreshDock();
      return true;
    }

    function applyMode() {
      card.dataset.chartPilot = mode;
      if (mode !== "original") card.dataset.chartPilotUsed = "true";
      controls.querySelectorAll("[data-chart-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.chartMode === mode)));
      if (mode === "original") {
        if (workspace.isConnected) {
          if (notesAnchor.isConnected) { notesAnchor.after(notesLabel); notesAnchor.remove(); }
          if (saveAnchor.isConnected) { saveAnchor.after(saveRow); saveAnchor.remove(); }
          workspace.before(halves);
          workspace.remove();
        }
      } else if (!workspace.isConnected) {
        halves.before(workspace);
        workspace.append(halves, dock);
        // Move the actual notes control. Its value, event handlers, and existing
        // chart record/save lifecycle are shared with Original mode.
        if (notesLabel) { notesLabel.before(notesAnchor); notesBox.append(notesLabel); }
        if (saveRow) { saveRow.before(saveAnchor); dock.append(saveRow); }
      }
      for (const cell of cells()) {
        inputFor(cell).readOnly = mode !== "original";
        renderWord(cell);
      }
      if (mode !== "original") { updateDockHeight(); refreshDock(); }
    }

    function updateDockHeight() {
      if (!dock.isConnected) return;
      const viewport = root.visualViewport;
      const height = viewport?.height || root.innerHeight;
      const strip = card.querySelector(".live-strip");
      const stickyTop = strip && getComputedStyle(strip).position === "sticky" ? Math.max(8, strip.getBoundingClientRect().bottom + 4) : 8;
      dock.style.setProperty("--tt-chart-dock-sticky-top", `${Math.round(stickyTop)}px`);
      const top = dock.getBoundingClientRect().top - (viewport?.offsetTop || 0);
      dock.style.setProperty("--tt-chart-viewport-height", `${Math.round(height)}px`);
      dock.style.setProperty("--tt-chart-dock-top", `${Math.max(0, Math.round(top))}px`);
    }
    function fitResponseKeyboard() {
      const keyboard = [...responseBox.querySelectorAll(".tt-detail-custom[data-keyboard='true']")].find(editor => editor.getClientRects().length);
      if (!keyboard) return;
      // Bring the chart a little higher when the editor would otherwise be
      // clipped below the visible viewport. Preserve the chart's document grid.
      const overflow = responseBox.scrollHeight - responseBox.clientHeight;
      const stickyTop = parseFloat(dock.style.getPropertyValue("--tt-chart-dock-sticky-top")) || 8;
      const roomAbove = Math.max(0, dock.getBoundingClientRect().top - stickyTop);
      if (overflow > 1 && roomAbove > 1 && root.innerWidth >= 680) {
        root.scrollBy({ top: Math.ceil(Math.min(overflow, roomAbove)), behavior: "instant" });
        updateDockHeight();
      }
      const box = responseBox.getBoundingClientRect();
      const editor = keyboard.getBoundingClientRect();
      if (editor.bottom > box.bottom && editor.height <= box.height) responseBox.scrollTop += editor.bottom - box.bottom;
      else if (responseBox.scrollHeight <= responseBox.clientHeight + 1) responseBox.scrollTop = 0;
    }
    dock.addEventListener("click", () => requestAnimationFrame(fitResponseKeyboard));
    root.visualViewport?.addEventListener("resize", updateDockHeight, { passive: true });
    root.visualViewport?.addEventListener("scroll", updateDockHeight, { passive: true });
    root.addEventListener("scroll", updateDockHeight, { passive: true });
    root.addEventListener("resize", updateDockHeight, { passive: true });

    function setMode(nextMode) {
      if (nextMode === mode || !finish()) return;
      hideAccents();
      mode = nextMode;
      tab = mode === "cards" ? "sounds" : "said";
      if (mode === "original") clearSelection();
      applyMode();
    }

    controls.addEventListener("click", event => {
      const button = event.target.closest("[data-chart-mode]");
      if (button) setMode(button.dataset.chartMode);
    });
    dock.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button || !selected) return;
      if (button.hasAttribute("data-chart-close")) clearSelection();
      else if (button.dataset.chartTab && finish()) { tab = button.dataset.chartTab; refreshDock(); }
      else if (button.hasAttribute("data-chart-clear-said")) {
        inputFor(selected).value = "";
        inputFor(selected).dispatchEvent(new Event("input", { bubbles: true }));
        editor.setValue("");
        status.textContent = "Response cleared";
      }
    });
    card.addEventListener("input", event => {
      if (!updatingInput && selected && event.target === inputFor(selected)) editor.setValue(event.target.value);
    });
    api.bindHold(card, '.tt-chart-inline-cards button[data-action], [data-chart-pilot="keyboard"] .chart-cell .score-one, [data-chart-pilot="cards"] .chart-cell .score-one', (button, hit) => {
      if (mode === "original") return;
      const cell = button.closest(".chart-cell[data-word][data-section]");
      if (!cell) return;
      if (button.matches(".score-one")) {
        if (cell.dataset.correct === "false") button.click();
        return;
      }
      if (button.dataset.marked !== "true" || !selectCell(cell, "sounds")) return;
      viewFor(cell).controller.clearHeld(button, hit);
    });
    card.addEventListener("click", event => {
      const cell = event.target.closest(".chart-cell[data-word][data-section]");
      if (!cell || !card.contains(cell)) return;
      if (event.target.closest(".score-one")) cell._ttChartScoreRevision = (cell._ttChartScoreRevision || 0) + 1;
      if (mode === "original") return;
      const inline = event.target.closest(".tt-chart-inline-cards button[data-action]");
      if (inline && mode === "cards") {
        const action = inline.dataset.action;
        const key = inline.dataset.key;
        const offset = inline.dataset.offset;
        if (!selectCell(cell, "sounds")) return;
        const view = viewFor(cell);
        const buttons = [...view.container.querySelectorAll(`.tt-detail-word-row [data-action="${action}"]`)];
        buttons.find(button => action === "tile" ? button.dataset.key === key : button.dataset.offset === offset)?.click();
      } else if (event.target.closest(".said-input")) selectCell(cell, "said");
      else if (event.target.closest(".score-one")) {
        if (cell.dataset.correct === "false") selectCell(cell, tab);
        if (selected === cell && tab === "sounds" && finish()) viewFor(cell).controller.refresh();
      } else if (event.target.closest(".chart-word")) selectCell(cell, tab);
    });

    function resetViews() {
      hideAccents();
      selected?.classList.remove("tt-chart-pilot-selected");
      selected = null;
      for (const view of detailViews.values()) view.controller.refresh();
      detailViews.clear();
      cardSplits.clear();
      soundsPanel.replaceChildren();
      delete card.dataset.chartPilotUsed;
      applyMode();
    }
    controllers.set(card, {
      flush: finish,
      reset: resetViews,
      rebuild(nextConfig) { config = nextConfig; resetViews(); }
    });
    applyMode();
  }

  root.TeachTodayChartingPilot = {
    attach,
    flush: card => controllers.get(card)?.flush() ?? true,
    reset: card => controllers.get(card)?.reset()
  };
})(window);
