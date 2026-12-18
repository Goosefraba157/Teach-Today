/* Optional, teacher-only Section 8 word detail. The observation store is supplied by V1. */
(function (root) {
  "use strict";

  const preferenceKey = "teachToday.dictationWordDetails.v1";
  const cardTypes = new Set(["consonant", "vowel", "glued", "syllable", "prefix", "suffix", "latin"]);
  const groupTypes = new Set(["glued", "syllable", "prefix", "latin"]);
  const shortVowels = ["ă", "ĕ", "ĭ", "ŏ", "ŭ"];
  const longVowels = ["ā", "ē", "ī", "ō", "ū", "ü"];
  const vowelNames = {
    "ă": "short a", "ĕ": "short e", "ĭ": "short i", "ŏ": "short o", "ŭ": "short u",
    "ā": "long a", "ē": "long e", "ī": "long i", "ō": "long o",
    "ū": "long u as in mule", "ü": "oo sound as in rule", "ə": "schwa"
  };
  const common = {
    b: ["p", "d", "v", "f", "m", "g"], p: ["b", "t", "f", "k", "pp"], d: ["t", "b", "g", "n"],
    t: ["d", "p", "k", "s", "n"], r: ["l", "w", "y", "rr", "wr"], l: ["r", "w", "y", "n", "ll"],
    s: ["z", "c", "sh", "th", "t", "ss"], c: ["k", "g", "s", "ck", "ch"], ck: ["k", "c", "g", "ch"],
    n: ["m", "ng", "d", "l", "nn", "kn"], z: ["s", "c", "zh", "th", "zz"], g: ["k", "c", "j", "d", "ge"],
    f: ["v", "ph", "th", "p", "s", "ff"], sh: ["ch", "s", "th", "zh", "ti", "ci"], ch: ["sh", "tch", "j", "t", "k"],
    m: ["n", "b", "p", "mm", "mb"], k: ["c", "ck", "g", "t", "p", "ch"], th: ["f", "d", "t", "s", "v", "z"],
    ng: ["n", "nk", "g", "m"], h: ["f"], j: ["ch", "g", "zh", "y", "ge", "dge"], v: ["f", "b", "w"],
    w: ["r", "v", "y"], y: ["j", "w", "l"], qu: ["p", "kw", "k", "c"], wh: ["w", "h"], ph: ["f", "v", "ff"],
    tch: ["ch", "sh", "t"], dge: ["ge", "j", "g"], zh: ["sh", "j", "z"], x: ["s", "k", "ks"],
    ll: ["l"], ff: ["f"], ss: ["s"], zz: ["z"]
  };
  const glued = {
    am: ["an", "all", "ang", "ank"], an: ["am", "ang", "ank", "all"], all: ["am", "an", "old", "olt"],
    ang: ["ank", "ong", "ing", "ung"], ing: ["ink", "ung", "ang", "ong"], ong: ["onk", "ang", "ung", "ing"],
    ung: ["ing", "unk", "ang", "ong"], ank: ["ink", "unk", "ang", "onk"], ink: ["ank", "unk", "ing", "onk"],
    onk: ["ong", "ank", "ink", "unk"], unk: ["ung", "ank", "ink", "onk"], ild: ["ind", "old", "olt", "ost"],
    ind: ["ild", "old", "olt", "ost"], old: ["olt", "ost", "ild", "ind"], olt: ["old", "ost", "ild", "ind"],
    ost: ["olt", "old", "ild", "ind"], tion: ["sion"], sion: ["tion"], tu: ["ture"], ture: ["tu"]
  };
  const endings = {
    s: ["es"], es: ["s"], ed: ["ing", "d", "t"], ing: ["ed", "en"],
    er: ["or", "ar"], ly: ["y"], est: ["st"]
  };
  const bank = [
    ["Vowels", "vowel", "a e i o u y"],
    ["Consonants", "consonant", "b c d f g h j k l m n p q r s t v w x y z"],
    ["Digraphs and other spellings", "consonant", "ch ck sh th wh ph ng nk qu tch dge ff ll ss zz que ti ci rh gh mb mn kn gn wr zh kw ks cc ge ce sc se si bb dd gg mm nn pp rr tt"],
    ["Glued sounds", "glued", "am an all ang ing ong ung ank ink onk unk ild ind old olt ost ive stle tion sion tu ture"],
    ["Vowel teams and r-controlled spellings", "vowel", "ai ay ea ee ey ei ie igh eigh oa oe ow oo ou ue ui ew au aw eu oi oy ar er ir or ur ough ear"],
    ["Word endings", "suffix", "s es ed en est ly ness ful less ment"]
  ];
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const copy = value => JSON.parse(JSON.stringify(value));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const escape = value => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  let preference;

  function enabled() {
    if (preference === undefined) {
      try { preference = root.localStorage.getItem(preferenceKey) === "true"; }
      catch { preference = false; }
    }
    return preference;
  }

  function setEnabled(value) {
    preference = Boolean(value);
    try { root.localStorage.setItem(preferenceKey, String(preference)); } catch {}
  }

  function isWordCategory(category) {
    return /^\s*(?:\d+\s*)?(?:real|nonsense)\s+words\s*$/i.test(String(category || ""));
  }

  function lettersFor(word) {
    const text = String(word || "").trim().toLowerCase();
    return /^[a-z]+(?:-[a-z]+)*$/.test(text) && text.length <= 80 ? text.replace(/-/g, "") : "";
  }

  function partKey(part) {
    return `${part.start}:${part.end}`;
  }

  function letterItems(text) {
    return Array.from(text, letter => ({ text: letter, type: "aeiou".includes(letter) ? "vowel" : "consonant" }));
  }

  // Use the already-corrected Section 2/7 card split. Offsets refer to the target's
  // letters (excluding hyphens), so records survive later card-split corrections.
  function buildCards(word, canonical, splitSounds) {
    const spelling = lettersFor(word);
    if (!spelling) return [];

    function map(items, expected, offset = 0, depth = 0) {
      if (!Array.isArray(items) || !items.length) return null;
      const result = [];
      let position = 0;
      for (const item of items) {
        const raw = String(item?.text || "").toLowerCase();
        const text = /^[a-z-]+$/.test(raw) ? raw.replace(/-/g, "") : "";
        if (!text || !expected.startsWith(text, position) || !cardTypes.has(item.type)) return null;
        const start = offset + position;
        const type = item.type;
        const label = type === "suffix" ? `-${text}` : type === "prefix" ? `${text}-` : type === "latin" ? `-${text}-` : text;
        const part = { start, end: start + text.length, text, label, type, children: [] };
        if (text.length > 1 && groupTypes.has(type) && depth < 2) {
          const children = type === "glued" || depth > 0 ? letterItems(text) : splitSounds?.(text);
          const mapped = map(children, text, start, depth + 1);
          part.children = mapped?.length > 1 ? mapped : map(letterItems(text), text, start, depth + 1) || [];
        }
        result.push(part);
        position += text.length;
      }
      return position === expected.length ? result : null;
    }

    return map(canonical?.items, spelling) || [];
  }

  function intersects(left, right) {
    return left.start < right.end && right.start < left.end;
  }

  function exactPart(left, right) {
    return left.start === right.start && left.end === right.end;
  }

  function emptyDetail(word, baseMiss = false) {
    return { version: 1, targetLetters: lettersFor(word), baseMiss, sequence: false, parts: [] };
  }

  function readDetail(word, record) {
    const letters = lettersFor(word);
    if (!letters) return null;
    if (!record || !own(record, "spellingDetails")) return emptyDetail(word, Boolean(record));
    const data = record.spellingDetails;
    if (data?.version !== 1 || data.targetLetters !== letters || typeof data.baseMiss !== "boolean"
      || typeof data.sequence !== "boolean" || !Array.isArray(data.parts)
      || Object.keys(data).some(key => !["version", "targetLetters", "baseMiss", "sequence", "parts"].includes(key))) return null;
    const parts = [];
    for (const part of data.parts) {
      if (!part || !Number.isInteger(part.start) || !Number.isInteger(part.end) || part.start < 0
        || part.end <= part.start || part.end > letters.length || letters.slice(part.start, part.end) !== part.expected
        || Object.keys(part).some(key => !["start", "end", "expected", "written", "heard", "unspecified"].includes(key))
        || (own(part, "unspecified") && (part.unspecified !== true || own(part, "written") || own(part, "heard")))
        || (!part.unspecified && !own(part, "written") && !own(part, "heard"))
        || (own(part, "written") && (typeof part.written !== "string" || !/^[a-z]{0,10}$/.test(part.written) || part.written === part.expected))
        || (own(part, "heard") && (!own(vowelNames, part.heard) || part.written === ""))
        || parts.some(other => intersects(other, part))) return null;
      parts.push(copy(part));
    }
    return { ...data, parts: parts.sort((a, b) => a.start - b.start) };
  }

  function editDetail(detail, part, operation, value) {
    if (!detail) return null;
    const next = copy(detail);
    if (operation === "sequence") {
      next.sequence = !next.sequence;
      return next;
    }
    if (!part || detail.targetLetters.slice(part.start, part.end) !== part.text || part.start < 0 || part.end <= part.start) return null;
    const previous = detail.parts.find(mark => exactPart(mark, part));
    const mark = previous ? copy(previous) : { start: part.start, end: part.end, expected: part.text };
    next.parts = next.parts.filter(other => !intersects(other, part));
    if (operation === "clear") return next;
    if (operation === "wrong") {
      delete mark.written;
      delete mark.heard;
      mark.unspecified = true;
    } else if (operation === "omit") {
      mark.written = "";
      delete mark.heard;
      delete mark.unspecified;
    } else if (operation === "written" && typeof value === "string" && /^[a-z]{1,10}$/.test(value) && value !== part.text) {
      mark.written = value;
      delete mark.unspecified;
    } else if (operation === "heard" && part.type === "vowel" && own(vowelNames, value)) {
      if (mark.written === "") delete mark.written;
      mark.heard = value;
      delete mark.unspecified;
    } else return null;
    next.parts.push(mark);
    next.parts.sort((a, b) => a.start - b.start);
    return next;
  }

  function savedValue(detail) {
    const hasDetails = Boolean(detail?.sequence || detail?.parts.length);
    return { missed: Boolean(detail?.baseMiss || hasDetails), spellingDetails: hasDetails ? detail : undefined };
  }

  function markText(mark, part) {
    const written = mark.written ? `${part?.type === "suffix" ? "-" : ""}${mark.written}` : "";
    return [written, mark.heard].filter(Boolean).join(" · ");
  }

  function markDescription(mark) {
    if (mark.unspecified) return `${mark.expected} marked wrong`;
    const written = own(mark, "written") ? mark.written ? ` replaced with ${mark.written}` : " skipped" : "";
    const heard = mark.heard ? ` heard as ${mark.heard}` : "";
    return `${mark.expected}${written}${written && heard ? "," : ""}${heard}`;
  }

  function marksForCard(detail, part, parent) {
    return (detail?.parts || []).filter(mark => intersects(mark, part)
      && !(parent && mark.start <= parent.start && mark.end >= parent.end));
  }

  // Place the correction directly below the marked letters, using the saved
  // offsets even if the teacher has corrected the card split since recording it.
  function cardSegments(part, marks) {
    if (!marks.length) return [{ text: part.label }];
    if (marks.length === 1 && exactPart(marks[0], part)) {
      return [{ text: part.label, mark: marks[0], correction: markText(marks[0], part) }];
    }
    const segments = [];
    const labelOffset = part.label.indexOf(part.text);
    const appendText = text => { if (text) segments.push({ text }); };
    const letters = (start, end) => part.text.slice(start - part.start, end - part.start);
    appendText(part.label.slice(0, labelOffset));
    let cursor = part.start;
    for (const mark of marks) {
      const start = Math.max(part.start, mark.start);
      const end = Math.min(part.end, mark.end);
      appendText(letters(cursor, start));
      segments.push({ text: letters(start, end), mark, correction: mark.start >= part.start ? markText(mark) : "" });
      cursor = end;
    }
    appendText(letters(cursor, part.end));
    appendText(part.label.slice(labelOffset + part.text.length));
    return segments;
  }

  function choicesFor(part) {
    if (part.type === "glued") return glued[part.text] || [];
    if (part.type === "suffix") return endings[part.text] || [];
    return common[part.text] || [];
  }

  function findPart(cards, key) {
    for (const part of cards) {
      if (partKey(part) === key) return part;
      const child = findPart(part.children, key);
      if (child) return child;
    }
    return null;
  }

  function parentPart(cards, child) {
    for (const part of cards) {
      if (part.children.includes(child)) return part;
      const parent = parentPart(part.children, child);
      if (parent) return parent;
    }
    return null;
  }

  // The view owns only its selection and undo stack. V1 owns every classroom
  // observation, including the verified persistence and backup lifecycle.
  function mount(container, config) {
    const items = config.items.map(item => ({
      ...item,
      cards: buildCards(item.value, config.cardsFor(item.value), config.splitSounds)
    }));
    let active = -1;
    let group = null;
    let selected = null;
    let bankFor = "";
    let undoStack = [];
    let freshMark = null;
    let status = "";
    let failed = false;
    let saveNumber = 0;
    container.classList.add("tt-dictation-detail-list");

    function snapshot(index) {
      const result = config.read(items[index]);
      const detail = result.ambiguous ? null : readDetail(items[index].value, result.record);
      return { ...result, detail, quickOnly: !result.ambiguous && !detail && !own(result.record || {}, "spellingDetails") };
    }

    function close() {
      active = -1;
      group = selected = null;
      bankFor = "";
      freshMark = null;
    }

    function activate(index) {
      if (active !== index) {
        close();
        active = index;
      }
    }

    function statusText(text) {
      status = text;
      const element = container.querySelector(".tt-detail-status");
      if (element) element.textContent = text;
    }

    function watchSave(persistence, message) {
      const number = ++saveNumber;
      statusText("Saving…");
      Promise.resolve(persistence).then(() => {
        if (number !== saveNumber) return;
        failed = false;
        statusText(message);
        container.querySelector("[data-action='retry']")?.setAttribute("hidden", "");
      }).catch(() => {
        if (number !== saveNumber) return;
        failed = true;
        statusText("Save needs attention");
        container.querySelector("[data-action='retry']")?.removeAttribute("hidden");
      });
    }

    function change(index, previous, next, message, combine = false) {
      if (same({ missed: Boolean(previous.record), spellingDetails: previous.record?.spellingDetails }, next)) return false;
      try {
        const result = config.write(items[index], previous, next);
        if (!result) return false;
        if (combine && undoStack.at(-1)?.index === index && config.combineUndo) {
          undoStack[undoStack.length - 1].receipt = config.combineUndo(undoStack.at(-1).receipt, result.receipt);
        } else {
          undoStack.push({ index, receipt: result.receipt });
          if (undoStack.length > 20) undoStack.shift();
        }
        watchSave(result.persistence, message);
        return true;
      } catch (error) {
        statusText(error?.message || "The mark could not be changed.");
        return false;
      }
    }

    function edit(index, previous, part, operation, value, combine = false) {
      const next = editDetail(previous.detail, part, operation, value);
      if (!next) return false;
      const message = operation === "sequence" ? (next.sequence ? "Out of order" : "Order mark cleared")
        : operation === "clear" ? "Mark cleared" : operation === "wrong" ? `${part.label} marked wrong` : operation === "omit" ? `${part.label} skipped`
        : operation === "heard" ? `${part.label} heard as ${value}` : `${part.label} replaced with ${markText({ written: value }, part)}`;
      return change(index, previous, savedValue(next), message, combine);
    }

    function markOnTap(index, previous, part) {
      const overlapping = previous.detail.parts.filter(mark => intersects(mark, part));
      // Opening an existing marked card preserves its evidence. A tap on a
      // more specific part can refine an unspecified mark on a larger card.
      const enclosing = overlapping.length === 1 && overlapping[0].unspecified
        && overlapping[0].start <= part.start && overlapping[0].end >= part.end
        && !exactPart(overlapping[0], part) ? overlapping[0] : null;
      const combine = Boolean(freshMark && enclosing && exactPart(freshMark, enclosing));
      freshMark = (!overlapping.length || enclosing) && edit(index, previous, part, "wrong", undefined, combine) ? part : null;
    }

    function tileHTML(part, detail, index, parent) {
      const marks = marksForCard(detail, part, parent);
      const current = active === index && (selected === part || group === part);
      const description = [part.label, ...marks.map(markDescription)].join(", ");
      const inner = cardSegments(part, marks).map(({ text, mark, correction }) => {
        const kind = mark ? mark.written === "" ? "omitted" : mark.unspecified ? "unspecified" : "replacement" : "";
        return `<span class="tt-detail-segment"><span class="tt-detail-letter${mark ? " tt-detail-slashed" : ""}"${kind ? ` data-error-kind="${kind}"` : ""}>${escape(text)}</span>${correction ? `<span class="tt-detail-annotation">${escape(correction)}</span>` : ""}</span>`;
      }).join("");
      return `<button type="button" class="tt-detail-tile tt-detail-${part.type}" data-action="tile" data-index="${index}" data-key="${partKey(part)}"
        data-marked="${Boolean(marks.length)}" aria-label="${escape(description)}" ${part.children.length ? "aria-expanded" : "aria-pressed"}="${current}">
        <span class="tt-detail-spelling">${inner}</span>${part.children.length ? '<span class="tt-detail-chevron" aria-hidden="true">⌄</span>' : ""}</button>`;
    }

    function option(value, type, part, action = "written") {
      const label = action === "written" && type === "suffix" ? `-${value}` : value;
      const name = action === "heard" ? `Heard ${vowelNames[value]} (${value})` : `Replace ${part.label} with ${label}`;
      return `<button type="button" class="tt-detail-tile tt-detail-${type}" data-action="${action}" data-value="${escape(value)}" aria-label="${escape(name)}"
        ${action === "written" && value === part.text ? "disabled" : ""}><span class="tt-detail-letter">${escape(label)}</span></button>`;
    }

    function control(action, text, label = text, extra = "") {
      return `<button type="button" class="tt-detail-control" data-action="${action}" aria-label="${escape(label)}" ${extra}>${escape(text)}</button>`;
    }

    function pickerHTML(item, detail, index) {
      const whole = group && !selected;
      const target = selected || (whole ? group : null);
      const expanded = target && bankFor === partKey(target);
      const overlapping = target ? detail.parts.filter(mark => intersects(mark, target)) : [];
      const exact = overlapping.find(mark => exactPart(mark, target));
      const closeButton = control("close", "×", "Close choices");
      const actions = target ? `<span class="tt-detail-picker-actions">`
        + (!target.children.length && exact?.written !== "" ? control("omit", "Skip", "Mark this part skipped") : "")
        + control("bank", "All sounds", "All sounds", `aria-expanded="${Boolean(expanded)}"`)
        + (overlapping.length && !exact?.unspecified ? control("wrong", "Wrong", "Mark wrong without details") : "")
        + (overlapping.length ? control("clear", "Clear", "Clear selected mark") : "")
        + "</span>" : "";
      const groupControls = group ? `<div class="tt-detail-choice-row">
        ${parentPart(item.cards, group) ? control("back", "‹", "Back to larger part") : ""}
        ${control("whole", "Whole", `Select whole ${group.label}`, `aria-pressed="${Boolean(whole)}"`)}
        <span class="tt-detail-row-label">Parts</span>
        ${group.children.map(child => tileHTML(child, detail, index, group)).join("")}
        ${control("skip-group", detail.parts.some(mark => exactPart(mark, group) && mark.written === "") ? "Clear skip" : "Skip whole")}
        ${closeButton}</div>` : "";
      const vowelControls = target?.type === "vowel" ? `<div class="tt-detail-choice-row"><span class="tt-detail-row-label">Short</span>
        ${shortVowels.map(value => option(value, "vowel", target, "heard")).join("")}${group ? "" : closeButton}</div>
        <div class="tt-detail-choice-row"><span class="tt-detail-row-label">Long / ü</span>
        ${longVowels.map(value => option(value, "vowel", target, "heard")).join("")}</div>
        <div class="tt-detail-choice-row"><span class="tt-detail-row-label">Written</span>
        ${expanded ? "" : ["a", "e", "i", "o", "u", "y"].map(value => option(value, "vowel", target)).join("")}${actions}</div>` : "";
      const otherControls = target && target.type !== "vowel" ? `<div class="tt-detail-choice-row">
        <span class="tt-detail-row-label">${escape(target.label)} →</span>
        ${expanded ? "" : choicesFor(target).map(value => option(value, target.type, target)).join("")}${actions}${group ? "" : closeButton}</div>` : "";
      const bankHTML = expanded ? `<div class="tt-detail-bank" role="group" aria-label="All sounds">
        ${target.type === "vowel" ? `<div><span class="tt-detail-row-label">Other vowel sound</span><div class="tt-detail-choice-row">${option("ə", "vowel", target, "heard")}</div></div>` : ""}
        ${bank.map(([label, type, values]) => `<div><span class="tt-detail-row-label">${escape(label)}</span><div class="tt-detail-choice-row">${values.split(" ").map(value => option(value, type, target)).join("")}</div></div>`).join("")}</div>` : "";
      const remove = !group && !selected ? `<div class="tt-detail-choice-row">${control("remove", "Remove miss")}${closeButton}</div>` : "";
      return `<div class="tt-detail-picker" role="group" aria-label="Error choices for ${escape(item.value)}">${groupControls}${vowelControls}${otherControls}${bankHTML}${remove}</div>`;
    }

    function render(focus) {
      const snapshots = items.map((_, index) => snapshot(index));
      container.innerHTML = `<div class="tt-detail-toolbar"><span class="tt-detail-status" aria-live="polite">${escape(status)}</span>
        ${control("retry", "Retry save", "Retry save", failed ? "" : "hidden")}
        ${control("undo", "↶ Undo", "Undo last spelling mark", undoStack.length ? "" : "disabled")}</div>
        ${items.map((item, index) => {
          const previous = snapshots[index];
          const usable = Boolean(previous.detail && !previous.ambiguous);
          const heading = !index || item.group !== items[index - 1].group ? `<h4>${escape(item.group || item.category)}</h4>` : "";
          const fallback = previous.ambiguous || !usable ? "Quick marks available" : "Word mark available";
          return `${heading}<div class="tt-detail-word" data-index="${index}" data-active="${active === index}">
            <div class="tt-detail-word-row"><div class="tt-detail-cards">
              ${usable && item.cards.length ? item.cards.map(part => tileHTML(part, previous.detail, index)).join("")
                : `<strong>${escape(item.value)}</strong><small>${escape(fallback)}</small>`}
            </div><div class="tt-detail-row-actions">
              <button type="button" class="tt-detail-control" data-action="sequence" data-index="${index}" aria-label="Out of order: ${escape(item.value)}"
                aria-pressed="${Boolean(previous.detail?.sequence)}" ${usable ? "" : "disabled"}><span aria-hidden="true">⇄</span><span>Order</span></button>
              <button type="button" class="tt-detail-control" data-action="miss" data-index="${index}" aria-label="${previous.record ? "Missed" : "Mark missed"}: ${escape(item.value)}"
                data-marked="${Boolean(previous.record || previous.ambiguous)}" ${usable || previous.quickOnly ? "" : "disabled"}>${previous.record || previous.ambiguous ? "Missed" : "Miss"}</button>
            </div></div>${active === index && usable ? pickerHTML(item, previous.detail, index) : ""}</div>`;
        }).join("")}`;
      if (focus) container.querySelector(focus)?.focus({ preventScroll: true });
    }

    container.addEventListener("click", event => {
      const button = event.target.closest("button[data-action]");
      if (!button || !container.contains(button) || button.disabled) return;
      const action = button.dataset.action;
      if (action === "retry") {
        try { watchSave(config.retry(), "Changes saved"); } catch { statusText("Save needs attention"); }
        return;
      }
      if (failed) { statusText("Retry the save before editing."); return; }
      if (action === "undo") {
        const last = undoStack.at(-1);
        if (!last) return;
        try {
          const persistence = config.undo(items[last.index], last.receipt);
          undoStack.pop();
          close();
          watchSave(persistence, "Change undone");
          render();
        } catch (error) { statusText(error?.message || "Undo unavailable"); }
        return;
      }
      const index = button.dataset.index === undefined ? active : Number(button.dataset.index);
      if (index < 0 || !items[index]) return;
      const previous = snapshot(index);
      if (previous.quickOnly && action === "miss") {
        change(index, previous, { missed: !previous.record, spellingDetails: undefined }, previous.record ? "Miss removed" : "Miss marked");
        close(); render(); return;
      }
      if (!previous.detail || previous.ambiguous) { statusText("Use quick marks for this word."); return; }
      let focus = "";
      if (action === "tile") {
        const part = findPart(items[index].cards, button.dataset.key);
        if (!part) return;
        activate(index);
        if (part.children.length) {
          if (group === part) close();
          else {
            group = part; selected = null; bankFor = "";
            markOnTap(index, previous, part);
          }
        } else if (selected === part) {
          selected = null; bankFor = ""; freshMark = null;
          if (!group) close();
        } else {
          group = parentPart(items[index].cards, part);
          selected = part; bankFor = "";
          markOnTap(index, previous, part);
        }
        focus = `[data-action="tile"][data-index="${index}"][data-key="${partKey(part)}"]`;
      } else if (["written", "heard", "clear", "omit", "wrong"].includes(action)) {
        const target = selected || group;
        if (!target) return;
        const combine = Boolean(freshMark && exactPart(freshMark, target) && ["written", "heard", "omit"].includes(action));
        edit(index, previous, target, action, button.dataset.value, combine);
        focus = `[data-action="tile"][data-index="${index}"][data-key="${partKey(target)}"]`;
        const whole = target === group;
        selected = null; bankFor = ""; freshMark = null;
        if (!group || whole) close();
      } else if (action === "whole") {
        selected = null; bankFor = ""; freshMark = null;
      } else if (action === "back") {
        group = parentPart(items[index].cards, group);
        selected = null; bankFor = ""; freshMark = null;
        if (!group) close();
      } else if (action === "skip-group") {
        const skipped = previous.detail.parts.some(mark => exactPart(mark, group) && mark.written === "");
        edit(index, previous, group, skipped ? "clear" : "omit", undefined,
          Boolean(!skipped && freshMark && exactPart(freshMark, group)));
        close();
      } else if (action === "sequence") {
        edit(index, previous, null, "sequence");
        close();
      } else if (action === "miss") {
        if (!previous.record) {
          change(index, previous, { missed: true, spellingDetails: undefined }, "Miss marked");
          close();
        } else if (active === index && !group && !selected) close();
        else { close(); active = index; }
      } else if (action === "remove") {
        change(index, previous, { missed: false, spellingDetails: undefined }, "Miss removed");
        close();
      } else if (action === "bank") {
        const key = partKey(selected || group);
        bankFor = bankFor === key ? "" : key;
        focus = "[data-action='bank']";
      } else if (action === "close") close();
      render(focus);
    });
    container.addEventListener("keydown", event => {
      if (event.key === "Escape" && active >= 0) { event.preventDefault(); close(); render(); }
    });
    render();
    return { refresh() { close(); render(); } };
  }

  const api = { enabled, setEnabled, isWordCategory, lettersFor, buildCards, readDetail, editDetail, savedValue, markText, cardSegments, marksForCard, mount };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TeachTodayDictationWordErrors = api;
})(typeof window !== "undefined" ? window : globalThis);
