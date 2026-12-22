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
  let preferMiniKeyboard = false;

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

  // Match the native text-entry field used in Section 4. Keep the teacher's
  // actual spelling (including accents) and allow short syllable responses.
  function validWritten(value, allowEmpty = false) {
    return typeof value === "string" && (allowEmpty && value === ""
      || value.length <= 24 && /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(value));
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
      || Object.keys(data).some(key => !["version", "targetLetters", "baseMiss", "sequence", "parts", "insertions"].includes(key))) return null;
    const parts = [];
    for (const part of data.parts) {
      if (!part || !Number.isInteger(part.start) || !Number.isInteger(part.end) || part.start < 0
        || part.end <= part.start || part.end > letters.length || letters.slice(part.start, part.end) !== part.expected
        || Object.keys(part).some(key => !["start", "end", "expected", "written", "heard", "unspecified"].includes(key))
        || (own(part, "unspecified") && (part.unspecified !== true || own(part, "written") || own(part, "heard")))
        || (!part.unspecified && !own(part, "written") && !own(part, "heard"))
        || (own(part, "written") && (!validWritten(part.written, true) || part.written === part.expected))
        || (own(part, "heard") && (!own(vowelNames, part.heard) || part.written === ""))
        || parts.some(other => intersects(other, part))) return null;
      parts.push(copy(part));
    }
    const result = { ...data, parts: parts.sort((a, b) => a.start - b.start) };
    if (own(data, "insertions")) {
      if (!Array.isArray(data.insertions)) return null;
      const insertions = [];
      for (const insertion of data.insertions) {
        if (!insertion || !Number.isInteger(insertion.offset) || insertion.offset < 0 || insertion.offset > letters.length
          || Object.keys(insertion).some(key => !["offset", "written"].includes(key))
          || (own(insertion, "written") && !validWritten(insertion.written))
          || insertions.some(mark => mark.offset === insertion.offset)) return null;
        insertions.push(copy(insertion));
      }
      result.insertions = insertions.sort((a, b) => a.offset - b.offset);
    }
    return result;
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
    } else if (operation === "written" && validWritten(value) && value !== part.text) {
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
    const hasDetails = Boolean(detail?.sequence || detail?.parts.length || detail?.insertions?.length);
    return { missed: Boolean(detail?.baseMiss || hasDetails), spellingDetails: hasDetails ? detail : undefined };
  }

  function editInsertion(detail, offset, operation, value, refinePart) {
    if (!detail || !Number.isInteger(offset) || offset < 0 || offset > detail.targetLetters.length) return null;
    const next = copy(detail);
    const insertions = (next.insertions || []).filter(mark => mark.offset !== offset);
    if (operation === "mark") insertions.push({ offset });
    else if (operation === "written" && validWritten(value)) insertions.push({ offset, written: value });
    else if (operation !== "clear") return null;
    if (refinePart && operation === "mark") {
      next.parts = next.parts.filter(mark => !(mark.unspecified && exactPart(mark, refinePart)));
    }
    if (insertions.length) next.insertions = insertions.sort((a, b) => a.offset - b.offset);
    else delete next.insertions;
    return next;
  }

  function insertionChoices(letters, offset) {
    return [...new Set([letters[offset - 1], letters[offset], "e", "a", "i", "o", "u", "s"].filter(Boolean))];
  }

  function insertionLocation(letters, offset) {
    if (!offset) return `before ${letters[0]}`;
    if (offset === letters.length) return `after ${letters[offset - 1]}`;
    return `between ${letters[offset - 1]} and ${letters[offset]}`;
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
  function cardSegments(part, marks, insertions = []) {
    const interior = insertions.filter(mark => mark.offset > part.start && mark.offset < part.end);
    if (!marks.length && !interior.length) return [{ text: part.label }];
    if (!interior.length && marks.length === 1 && exactPart(marks[0], part)) {
      return [{ text: part.label, mark: marks[0], correction: markText(marks[0], part) }];
    }
    const segments = [];
    const labelOffset = part.label.indexOf(part.text);
    const appendText = text => { if (text) segments.push({ text }); };
    const letters = (start, end) => part.text.slice(start - part.start, end - part.start);
    appendText(part.label.slice(0, labelOffset));
    const boundaries = [...new Set([part.start, part.end,
      ...marks.flatMap(mark => [Math.max(part.start, mark.start), Math.min(part.end, mark.end)]),
      ...interior.map(mark => mark.offset)])].sort((a,b) => a-b);
    for (let index = 0; index < boundaries.length - 1; index++) {
      const start = boundaries[index];
      const end = boundaries[index + 1];
      const insertion = interior.find(mark => mark.offset === start);
      if (insertion) segments.push({ insertion });
      const mark = marks.find(item => item.start <= start && item.end >= end);
      if (mark) segments.push({ text: letters(start, end), mark, correction: mark.start === start ? markText(mark, exactPart(mark, part) ? part : undefined) : "" });
      else appendText(letters(start, end));
    }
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

  function control(action, text, label = text, extra = "") {
    const stacked = /^[a-z]+(?: [a-z]+)+$/i.test(text);
    const content = stacked ? escape(text).replace(/ /g, "<br>") : escape(text);
    return `<button type="button" class="tt-detail-control${stacked ? " tt-detail-control-stacked" : ""}" data-action="${action}" aria-label="${escape(label)}" ${extra}>${content}</button>`;
  }

  function customResponse(value, label) {
    const key = (text, name = `Type ${text}`) => `<button type="button" class="tt-detail-key" data-action="custom-key" data-value="${escape(text)}" aria-label="${escape(name)}">${escape(text === " " ? "Space" : text)}</button>`;
    const vowelKeys = [...shortVowels, ...longVowels].map(value => key(value, `Type ${vowelNames[value]} (${value})`)).join("");
    return `<div class="tt-detail-custom" data-keyboard="false">
      <div class="tt-detail-entry">
        <input class="said-input tt-detail-custom-input" type="text" placeholder="Write…" value="${escape(value || "")}" aria-label="${escape(label)}" maxlength="24" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done">
        <span class="tt-detail-key-preview" role="group" aria-label="Typed response and cursor" hidden></span>
        ${control("custom-keyboard", "⌨ Keys", "Show mini keyboard", 'aria-expanded="false"')}
        ${control("custom-delete", "⌫", "Backspace")}
        ${control("custom-response", "✓", "Save written response")}
      </div>
      <div class="tt-detail-keyboard" role="group" aria-label="Mini keyboard" hidden>
        <div class="tt-detail-key-row tt-detail-vowel-keys">${vowelKeys}</div>
        ${["qwertyuiop", "asdfghjkl", "zxcvbnm"].map(row => `<div class="tt-detail-key-row">${Array.from(row, letter => key(letter)).join("")}</div>`).join("")}
        <div class="tt-detail-key-row tt-detail-edit-keys">
          ${control("custom-left", "‹", "Move cursor left")}${control("custom-right", "›", "Move cursor right")}
          ${key("-", "Type hyphen")}${key("'", "Type apostrophe")}${key(" ", "Type space")}${control("custom-delete", "⌫", "Backspace")}
        </div>
      </div>
    </div>`;
  }

  // A letter plus its combining marks is one editable unit, including when
  // native handwriting produces decomposed accented text.
  function draftLetters(input) {
    return Array.from(input.value.matchAll(/\P{M}\p{M}*|\p{M}+/gu));
  }

  function updateKeyboardPreview(input) {
    const preview = input.closest(".tt-detail-custom").querySelector(".tt-detail-key-preview");
    const start = input.selectionStart, end = input.selectionEnd;
    preview.innerHTML = `${start === 0 ? '<span class="tt-detail-key-caret" aria-hidden="true"></span>' : ""}`
      + draftLetters(input).map(letter => {
        const after = letter.index + letter[0].length;
        return `<button type="button" class="tt-detail-key-char" data-action="custom-caret" data-value="${after}" aria-label="Move cursor after ${escape(letter[0])}" data-selected="${letter.index >= start && after <= end && start !== end}" data-caret="${after === end && start === end}">${escape(letter[0] === " " ? "␣" : letter[0])}</button>`;
      }).join("") + (!input.value ? '<span class="tt-detail-key-placeholder">Type…</span>' : "");
  }

  function editDraft(input, action, value) {
    const start = input.selectionStart, end = input.selectionEnd;
    const positions = [0, ...draftLetters(input).map(letter => letter.index + letter[0].length)];
    if (action === "custom-key") {
      if (input.maxLength < 0 || input.value.length - (end - start) + value.length <= input.maxLength) input.setRangeText(value, start, end, "end");
    } else if (action === "custom-delete") {
      const from = positions.findLast(position => position < start || (start !== end && position === start)) ?? 0;
      const to = positions.find(position => position >= end) ?? input.value.length;
      input.setRangeText("", from, to, "end");
    } else {
      const position = action === "custom-caret" ? Number(value)
        : action === "custom-left" ? (start !== end ? start : positions.findLast(position => position < start) ?? 0)
        : (start !== end ? end : positions.find(position => position > end) ?? input.value.length);
      input.setSelectionRange(position, position);
    }
    if (input.hidden) updateKeyboardPreview(input);
  }

  // Suppress the compatibility click from a completed pointer gesture, even
  // when clearing the mark replaces the button beneath the pointer.
  function consumePointerClick(event) {
    const { clientX, clientY } = event;
    const cleanup = () => {
      document.removeEventListener("click", suppress, true);
      document.removeEventListener("pointerdown", cleanup, true);
      clearTimeout(timeout);
    };
    const suppress = click => {
      if (!click.isTrusted || Math.hypot(click.clientX - clientX, click.clientY - clientY) > 12) return;
      click.preventDefault();
      click.stopImmediatePropagation();
      cleanup();
    };
    const timeout = setTimeout(cleanup, 700);
    document.addEventListener("click", suppress, true);
    document.addEventListener("pointerdown", cleanup, { capture: true, once: true });
  }

  function bindHold(container, selector, onHold) {
    let press = null;
    function cancel() {
      if (!press) return;
      clearTimeout(press.timer);
      press.button.removeAttribute("data-hold-ready");
      press = null;
    }
    container.addEventListener("contextmenu", event => {
      if (event.target.closest(selector)) event.preventDefault();
    });
    container.addEventListener("pointerdown", event => {
      cancel();
      const button = event.target.closest(selector);
      if (!button || button.disabled || !event.isPrimary || event.button !== 0) return;
      press = { button, hit: event.target, id: event.pointerId, x: event.clientX, y: event.clientY, start: performance.now() };
      press.timer = setTimeout(() => press?.button.setAttribute("data-hold-ready", "true"), 450);
    });
    container.addEventListener("pointermove", event => {
      if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) {
        press.moved = true;
        clearTimeout(press.timer);
        press.button.removeAttribute("data-hold-ready");
      }
    });
    container.addEventListener("pointercancel", cancel);
    container.addEventListener("pointerleave", cancel);
    container.addEventListener("pointerup", event => {
      if (press?.id !== event.pointerId) return;
      const held = press;
      cancel();
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const moved = held.moved || Math.hypot(event.clientX - held.x, event.clientY - held.y) > 8;
      if (!moved && performance.now() - held.start < 450) return;
      event.preventDefault();
      consumePointerClick(event);
      if (!moved && held.button.isConnected && hit?.closest(selector) === held.button) onHold(held.button, held.hit);
    });
  }

  // A glide records the letters deliberately visited by the Pencil or finger.
  // Keep the literal path so nonsense words and student errors stay editable.
  function bindMiniKeyboard(container, onChange) {
    let gesture = null;
    const letterKey = 'button[data-action="custom-key"]';
    const isLetter = key => key && /^\p{L}$/u.test(key.dataset.value || "");
    function visit(point) {
      const key = document.elementFromPoint(point.clientX, point.clientY)?.closest(letterKey);
      if (!isLetter(key) || !gesture.keyboard.contains(key) || gesture.last === key) return;
      const rect = key.getBoundingClientRect();
      if (Math.abs(point.clientX - (rect.left + rect.width / 2)) > rect.width * .38
        || Math.abs(point.clientY - (rect.top + rect.height / 2)) > rect.height * .38) return;
      gesture.last = key;
      gesture.keys.push(key);
      gesture.path += key.dataset.value;
      key.setAttribute("data-glide-hit", "true");
      gesture.preview.dataset.glide = gesture.path;
    }
    function reset() {
      if (!gesture) return;
      for (const key of gesture.keys) key.removeAttribute("data-glide-hit");
      delete gesture.preview.dataset.glide;
      gesture = null;
    }
    container.addEventListener("contextmenu", event => {
      if (event.target.closest(".tt-detail-keyboard")) event.preventDefault();
    });
    container.addEventListener("pointerdown", event => {
      const key = event.target.closest(letterKey);
      const keyboard = key?.closest(".tt-detail-keyboard");
      if (!keyboard || !isLetter(key) || !event.isPrimary || event.button !== 0) return;
      reset();
      event.preventDefault();
      const editor = keyboard.closest(".tt-detail-custom");
      gesture = { keyboard, input: editor.querySelector(".tt-detail-custom-input"), preview: editor.querySelector(".tt-detail-key-preview"),
        id: event.pointerId, path: key.dataset.value, keys: [key], last: key };
      key.setAttribute("data-glide-hit", "true");
      gesture.preview.dataset.glide = gesture.path;
      keyboard.setPointerCapture?.(event.pointerId);
    });
    container.addEventListener("pointermove", event => {
      if (gesture?.id !== event.pointerId) return;
      for (const point of event.getCoalescedEvents?.() || []) visit(point);
      visit(event);
    });
    for (const type of ["pointercancel", "lostpointercapture"]) container.addEventListener(type, event => {
      if (gesture?.id === event.pointerId) reset();
    });
    container.addEventListener("pointerup", event => {
      if (gesture?.id !== event.pointerId) return;
      visit(event);
      const { keyboard, input, path } = gesture;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      reset();
      consumePointerClick(event);
      if (!keyboard.contains(hit) || !input.isConnected || !input.hidden) return;
      editDraft(input, "custom-key", path);
      onChange(input);
    });
  }

  function setKeyboardView(input, open) {
    const editor = input.closest(".tt-detail-custom");
    const toggle = editor.querySelector('[data-action="custom-keyboard"]');
    const preview = editor.querySelector(".tt-detail-key-preview");
    if (open) input.blur();
    editor.dataset.keyboard = String(open);
    input.hidden = open;
    preview.hidden = !open;
    editor.querySelector(".tt-detail-keyboard").hidden = !open;
    toggle.textContent = open ? "✎ Pen" : "⌨ Keys";
    toggle.setAttribute("aria-label", open ? "Return to handwriting" : "Show mini keyboard");
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) return;
    updateKeyboardPreview(input);
  }

  // A standalone response editor uses the same keys and cursor behavior as
  // the detailed spelling picker. The caller owns its response and saving.
  function mountTextResponse(container, config) {
    container.classList.add("tt-dictation-detail-list");
    container.innerHTML = customResponse(config.value || "", config.label || "What the student said");
    const input = container.querySelector(".tt-detail-custom-input");
    input.placeholder = "Said…";
    input.removeAttribute("maxlength");
    const saveButton = container.querySelector('[data-action="custom-response"]');
    saveButton.setAttribute("aria-label", "Save spoken response");
    function selectEnd() {
      input.setSelectionRange(input.value.length, input.value.length);
      if (input.hidden) updateKeyboardPreview(input);
    }
    function notify() { config.onChange(input.value); }
    selectEnd();
    setKeyboardView(input, Boolean(config.keyboard));
    input.addEventListener("input", notify);
    bindMiniKeyboard(container, notify);
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); saveButton.click(); }
    });
    container.addEventListener("pointerdown", event => {
      if (event.target.closest('.tt-detail-entry [data-action="custom-delete"]')) event.preventDefault();
    });
    container.addEventListener("click", event => {
      const button = event.target.closest("button[data-action]");
      if (!button || !container.contains(button)) return;
      const { action, value } = button.dataset;
      if (action === "custom-keyboard") {
        setKeyboardView(input, !input.hidden);
      } else if (action === "custom-response") {
        notify();
        config.onCommit?.(input.value);
      } else if (["custom-key", "custom-delete", "custom-left", "custom-right", "custom-caret"].includes(action)) {
        editDraft(input, action, value);
        notify();
      }
    });
    return { setValue(value) { input.value = value || ""; selectEnd(); } };
  }

  function renderCardTile(part, detail, index, parent, selection) {
    const marks = marksForCard(detail, part, parent);
    const insertions = (detail.insertions || []).filter(mark => mark.offset > part.start && mark.offset < part.end);
    const current = selection.active === index && (selection.selected === part || selection.group === part);
    const description = [part.label, ...marks.map(markDescription), ...insertions.map(mark => `Insertion ${insertionLocation(detail.targetLetters, mark.offset)}${mark.written ? `: ${mark.written}` : ""}`)].join(", ");
    const inner = cardSegments(part, marks, insertions).map(({ text, mark, correction, insertion }) => {
      if (insertion) return `<span class="tt-detail-inline-insertion" data-insertion-offset="${insertion.offset}" aria-hidden="true"><span>⌃</span>${insertion.written ? `<span>${escape(insertion.written)}</span>` : ""}</span>`;
      const kind = mark ? mark.written === "" ? "omitted" : mark.unspecified ? "unspecified" : "replacement" : "";
      return `<span class="tt-detail-segment"${mark ? ` data-mark-key="${partKey(mark)}"` : ""}><span class="tt-detail-letter${mark ? " tt-detail-slashed" : ""}"${kind ? ` data-error-kind="${kind}"` : ""}>${escape(text)}</span>${correction ? `<span class="tt-detail-annotation">${escape(correction)}</span>` : ""}</span>`;
    }).join("");
    return `<button type="button" class="tt-detail-tile tt-detail-${part.type}" data-action="tile" data-index="${index}" data-key="${partKey(part)}"
      data-marked="${Boolean(marks.length || insertions.length)}" aria-label="${escape(description)}" ${part.children.length ? "aria-expanded" : "aria-pressed"}="${current}">
      <span class="tt-detail-spelling">${inner}</span>${part.children.length ? '<span class="tt-detail-chevron" aria-hidden="true">⌄</span>' : ""}</button>`;
  }

  function insertionLines(written) {
    const letters = (written || "").match(/\P{M}\p{M}*|\p{M}+/gu) || [];
    const lines = [];
    for (let index = 0; index < letters.length; index += 2) lines.push(letters.slice(index, index + 2).join(""));
    return lines;
  }

  function renderInsertionButton(detail, index, offset, side, parent, selection) {
    const mark = detail.insertions?.find(item => item.offset === offset);
    const label = `Insertion ${insertionLocation(detail.targetLetters, offset)}${mark?.written ? `: ${mark.written}` : mark ? ": unspecified" : ""}`;
    const current = selection.active === index && selection.insertionOffset === offset;
    const lines = insertionLines(mark?.written);
    return `<button type="button" class="tt-detail-insert" data-action="insertion" data-index="${index}" data-offset="${offset}" data-side="${side}"${parent ? ` data-parent="${partKey(parent)}"` : ""} data-marked="${Boolean(mark)}" aria-pressed="${current}" aria-label="${escape(label)}" style="--tt-insertion-rows:${lines.length}"><span class="tt-detail-insert-caret" aria-hidden="true">⌃</span>${lines.length ? `<span class="tt-detail-insert-written">${lines.map(line => `<span>${escape(line)}</span>`).join("")}</span>` : ""}</button>`;
  }

  function renderCardRun(cards, detail, index = 0, parent = null, selection = {}) {
    const offsets = cards.slice(0, parent ? -1 : cards.length).map(part => part.end);
    if (!parent && cards.length) offsets.push(cards[0].start);
    const rows = Math.max(0, ...(detail.insertions || []).filter(mark => offsets.includes(mark.offset)).map(mark => insertionLines(mark.written).length));
    return cards.map((part, cardIndex) => {
      const before = !parent && cardIndex === 0;
      const after = !parent || cardIndex < cards.length - 1;
      return `<span class="tt-detail-card-slot" style="--tt-card-run-insertion-rows:${rows}">${renderCardTile(part, detail, index, parent, selection)}${before ? renderInsertionButton(detail, index, part.start, "before", null, selection) : ""}${after ? renderInsertionButton(detail, index, part.end, cardIndex === cards.length - 1 ? "end" : "between", parent, selection) : ""}</span>`;
    }).join("");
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
    let insertionOffset = null;
    let insertionScope = null;
    let freshInsertion = false;
    let status = "";
    let failed = false;
    let saveNumber = 0;
    let keyboardOutsideClick = null;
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
      insertionOffset = insertionScope = null;
      freshInsertion = false;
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
      const hasInsertion = previous.detail.insertions?.some(mark => mark.offset > part.start && mark.offset < part.end);
      freshMark = ((!overlapping.length && !hasInsertion) || enclosing) && edit(index, previous, part, "wrong", undefined, combine) ? part : null;
    }

    function cardRun(cards, detail, index, parent) {
      return renderCardRun(cards, detail, index, parent, { active, selected, group, insertionOffset });
    }

    function insertionButton(detail, index, offset, side, parent) {
      return renderInsertionButton(detail, index, offset, side, parent, { active, insertionOffset });
    }

    function insertionOption(value, type = "consonant") {
      return `<button type="button" class="tt-detail-tile tt-detail-${type}" data-action="insert-written" data-value="${escape(value)}" aria-label="Insert ${escape(value)}"><span class="tt-detail-letter">${escape(value)}</span></button>`;
    }

    function insideInsertionHTML(part, detail, index) {
      const text = part.text;
      return `<div class="tt-detail-choice-row"><span class="tt-detail-row-label">Insert inside ${escape(part.label)}</span><span class="tt-detail-inside-insert">${Array.from(text, (letter, pos) => `<span class="tt-detail-inside-letter">${escape(letter)}</span>${pos < text.length - 1 ? insertionButton(detail, index, part.start + pos + 1, "inside", part) : ""}`).join("")}</span></div>`;
    }

    function option(value, type, part, action = "written") {
      const label = action === "written" && type === "suffix" ? `-${value}` : value;
      const name = action === "heard" ? `Heard ${vowelNames[value]} (${value})` : `Replace ${part.label} with ${label}`;
      return `<button type="button" class="tt-detail-tile tt-detail-${type}" data-action="${action}" data-value="${escape(value)}" aria-label="${escape(name)}"
        ${action === "written" && value === part.text ? "disabled" : ""}><span class="tt-detail-letter">${escape(label)}</span></button>`;
    }

    function stopKeyboardOutsideClick() {
      if (keyboardOutsideClick) document.removeEventListener("click", keyboardOutsideClick, true);
      keyboardOutsideClick = null;
    }

    function setKeyboard(input, open) {
      stopKeyboardOutsideClick();
      setKeyboardView(input, open);
      if (!open) return;
      // Commit a keyboard draft before the next student's tap. Collapse only
      // after that tap has been delivered to its original target.
      keyboardOutsideClick = event => {
        if (!input.isConnected) { stopKeyboardOutsideClick(); return; }
        if (container.contains(event.target) || !commitCustom(input)) return;
        stopKeyboardOutsideClick();
        setTimeout(() => { if (input.isConnected) { close(); render(); } }, 0);
      };
      document.addEventListener("click", keyboardOutsideClick, true);
    }

    function commitCustom(input, required = false) {
      if (!input || active < 0) return !required;
      if (input.value === input.defaultValue && !required) return true;
      let value = input.value.trim().normalize("NFC");
      const target = insertionOffset === null ? selected || group : null;
      if (target?.type === "suffix") value = value.replace(/^-/, "");
      if (target?.type === "prefix") value = value.replace(/-$/, "");
      if (!value && !required) return true;
      if (!validWritten(value)) {
        statusText("Write a letter, sound, or syllable first.");
        return false;
      }
      const previous = snapshot(active);
      if (!previous.detail || previous.ambiguous || failed) return false;
      let next, message, combine;
      if (insertionOffset !== null) {
        next = editInsertion(previous.detail, insertionOffset, "written", value);
        message = `${value} inserted ${insertionLocation(previous.detail.targetLetters, insertionOffset)}`;
        combine = freshInsertion;
      } else if (target) {
        const heard = target.type === "vowel" && own(vowelNames, value.toLowerCase());
        if (!heard && value === target.text) {
          statusText("Enter the student's different response, or use Wrong.");
          return false;
        }
        if (heard) value = value.toLowerCase();
        next = editDetail(previous.detail, target, heard ? "heard" : "written", value);
        message = heard ? `${target.label} heard as ${value}` : `${target.label} replaced with ${markText({ written: value }, target)}`;
        combine = Boolean(freshMark && exactPart(freshMark, target));
      }
      if (!next) return false;
      const saved = savedValue(next);
      const unchanged = same({ missed: Boolean(previous.record), spellingDetails: previous.record?.spellingDetails }, saved);
      if (!unchanged && !change(active, previous, saved, message, combine)) return false;
      input.defaultValue = input.value = value;
      freshMark = null;
      freshInsertion = false;
      return true;
    }

    function pickerHTML(item, detail, index) {
      const inserting = insertionOffset !== null;
      const whole = group && !selected && !inserting;
      const target = inserting ? null : selected || (whole ? group : null);
      const expanded = target && bankFor === partKey(target);
      const overlapping = target ? detail.parts.filter(mark => intersects(mark, target)) : [];
      const exact = overlapping.find(mark => exactPart(mark, target));
      const targetHasInsertion = target && detail.insertions?.some(mark => mark.offset > target.start && mark.offset < target.end);
      const closeButton = control("close", "×", "Close choices");
      const actions = target ? `<span class="tt-detail-picker-actions">`
        + (!target.children.length && exact?.written !== "" ? control("omit", "Skip", "Mark this part skipped") : "")
        + control("bank", "All sounds", "All sounds", `aria-expanded="${Boolean(expanded)}"`)
        + ((overlapping.length || targetHasInsertion) && !exact?.unspecified ? control("wrong", "Wrong", "Mark wrong without details") : "")
        + (overlapping.length ? control("clear", "Clear", "Clear selected mark") : "")
        + closeButton + "</span>" + customResponse(exact?.written || exact?.heard, `Write what the student wrote or said instead of ${target.label}`) : "";
      const groupControls = group ? `<div class="tt-detail-choice-row">
        ${parentPart(item.cards, group) ? control("back", "‹", "Back to larger part") : ""}
        ${control("whole", "Whole", `Select whole ${group.label}`, `aria-pressed="${Boolean(whole)}"`)}
        <span class="tt-detail-row-label">Parts</span>
        <span class="tt-detail-part-run">${cardRun(group.children, detail, index, group)}</span>
        ${control("skip-group", detail.parts.some(mark => exactPart(mark, group) && mark.written === "") ? "Clear skip" : "Skip whole")}</div>` : "";
      const vowelControls = target?.type === "vowel" ? `<div class="tt-detail-choice-row"><span class="tt-detail-row-label">Short</span>
        ${shortVowels.map(value => option(value, "vowel", target, "heard")).join("")}</div>
        <div class="tt-detail-choice-row"><span class="tt-detail-row-label">Long / ü</span>
        ${longVowels.map(value => option(value, "vowel", target, "heard")).join("")}</div>
        <div class="tt-detail-choice-row"><span class="tt-detail-row-label">Written</span>
        ${expanded ? "" : ["a", "e", "i", "o", "u", "y"].map(value => option(value, "vowel", target)).join("")}${actions}</div>` : "";
      const otherControls = target && target.type !== "vowel" ? `<div class="tt-detail-choice-row">
        <span class="tt-detail-row-label">${escape(target.label)} →</span>
        ${expanded ? "" : choicesFor(target).map(value => option(value, target.type, target)).join("")}${actions}</div>` : "";
      const bankHTML = expanded ? `<div class="tt-detail-bank" role="group" aria-label="All sounds">
        ${target.type === "vowel" ? `<div><span class="tt-detail-row-label">Other vowel sound</span><div class="tt-detail-choice-row">${option("ə", "vowel", target, "heard")}</div></div>` : ""}
        ${bank.map(([label, type, values]) => `<div><span class="tt-detail-row-label">${escape(label)}</span><div class="tt-detail-choice-row">${values.split(" ").map(value => option(value, type, target)).join("")}</div></div>`).join("")}</div>` : "";
      const insidePart = inserting ? insertionScope : target;
      const inside = insidePart && !insidePart.children.length && insidePart.text.length > 1 ? insideInsertionHTML(insidePart, detail, index) : "";
      const insertionMark = inserting ? detail.insertions?.find(mark => mark.offset === insertionOffset) : null;
      const insertionBank = inserting && bankFor === `insert:${insertionOffset}`;
      const insertionControls = inserting ? `<div class="tt-detail-choice-row"><span class="tt-detail-row-label">Added ${escape(insertionLocation(detail.targetLetters, insertionOffset))}</span>
        ${insertionBank ? "" : insertionChoices(detail.targetLetters, insertionOffset).map(value => insertionOption(value, "aeiouy".includes(value) ? "vowel" : "consonant")).join("")}
        <span class="tt-detail-picker-actions">${control("insert-bank", "All sounds", "All insertion choices", `aria-expanded="${insertionBank}"`)}${insertionMark?.written ? control("insert-unspecified", "Unknown", "Insertion without known letters") : ""}${control("insert-clear", "Clear", "Clear insertion")}${closeButton}</span>${customResponse(insertionMark?.written, "Write the extra letters")}</div>` : "";
      const insertionBankHTML = insertionBank ? `<div class="tt-detail-bank" role="group" aria-label="All insertion choices">
        ${bank.map(([label,type,values]) => `<div><span class="tt-detail-row-label">${escape(label)}</span><div class="tt-detail-choice-row">${values.split(" ").map(value => insertionOption(value,type)).join("")}</div></div>`).join("")}</div>` : "";
      const remove = !group && !selected && !inserting ? `<div class="tt-detail-choice-row">${control("remove", "Remove miss")}${closeButton}</div>` : "";
      return `<div class="tt-detail-picker" role="group" aria-label="Error choices for ${escape(item.value)}">${groupControls}${vowelControls}${otherControls}${inside}${insertionControls}${bankHTML}${insertionBankHTML}${remove}</div>`;
    }

    function render(focus) {
      stopKeyboardOutsideClick();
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
              ${usable && item.cards.length ? cardRun(item.cards, previous.detail, index)
                : `<strong>${escape(item.value)}</strong><small>${escape(fallback)}</small>`}
            </div><div class="tt-detail-row-actions">
              <button type="button" class="tt-detail-control" data-action="sequence" data-index="${index}" aria-label="Out of order: ${escape(item.value)}"
                aria-pressed="${Boolean(previous.detail?.sequence)}" ${usable ? "" : "disabled"}><span aria-hidden="true">⇄</span><span>Order</span></button>
              <button type="button" class="tt-detail-control" data-action="miss" data-index="${index}" aria-label="${previous.record ? "Missed" : "Mark missed"}: ${escape(item.value)}"
                data-marked="${Boolean(previous.record || previous.ambiguous)}" ${usable || previous.quickOnly ? "" : "disabled"}>${previous.record || previous.ambiguous ? "Missed" : "Miss"}</button>
            </div></div>${active === index && usable ? pickerHTML(item, previous.detail, index) : ""}</div>`;
        }).join("")}`;
      const draft = container.querySelector(".tt-detail-custom-input");
      if (draft) {
        draft.setSelectionRange(draft.value.length, draft.value.length);
        if (preferMiniKeyboard) setKeyboard(draft, true);
      }
      if (focus) container.querySelector(focus)?.focus({ preventScroll: true });
    }

    function clearHeld(button, hit) {
      if (failed || button.disabled) return;
      const action = button.dataset.action;
      const index = button.dataset.index === undefined ? active : Number(button.dataset.index);
      if (!items[index]) return;
      const internalInsertion = hit.closest?.("[data-insertion-offset]");
      const segment = hit.closest?.("[data-mark-key]");
      const target = action === "tile" ? findPart(items[index].cards, button.dataset.key)
        : action === "skip-group" ? group : selected || group;
      const offset = internalInsertion ? Number(internalInsertion.dataset.insertionOffset)
        : action === "insertion" ? Number(button.dataset.offset)
        : ["insert-written", "insert-unspecified"].includes(action) ? insertionOffset : null;
      const sameTarget = index === active && !["miss", "sequence"].includes(action)
        && (offset !== null ? offset === insertionOffset : target && target === (selected || group));
      if (!sameTarget && !commitCustom(container.querySelector(".tt-detail-custom-input"))) return;
      const previous = snapshot(index);
      if (previous.ambiguous) return;
      if (action === "miss" && previous.quickOnly && previous.record) {
        if (change(index, previous, { missed: false, spellingDetails: undefined }, "Miss removed")) { close(); render(); }
        return;
      }
      if (!previous.detail) return;
      const next = copy(previous.detail);
      let message = "Mark cleared";
      if (action === "sequence") {
        if (!next.sequence) return;
        next.sequence = false;
        message = "Order mark cleared";
      } else if (action === "miss") {
        if (!next.baseMiss) return;
        next.baseMiss = false;
        message = "Miss mark cleared";
      } else if (offset !== null) {
        if (!next.insertions?.some(mark => mark.offset === offset)) return;
        next.insertions = next.insertions.filter(mark => mark.offset !== offset);
        if (!next.insertions.length) delete next.insertions;
        message = "Insertion cleared";
      } else if (target) {
        const matches = next.parts.filter(mark => intersects(mark, target));
        const mark = segment ? matches.find(mark => partKey(mark) === segment.dataset.markKey)
          : matches.find(mark => exactPart(mark, target)) || (matches.length === 1 ? matches[0] : null);
        if (!mark) return;
        next.parts = next.parts.filter(other => other !== mark);
      } else return;
      if (change(index, previous, savedValue(next), message)) { close(); render(); }
    }

    bindHold(container, 'button[data-action="tile"], button[data-action="insertion"], button[data-action="sequence"], button[data-action="miss"], button[data-action="written"], button[data-action="heard"], button[data-action="wrong"], button[data-action="omit"], button[data-action="skip-group"], button[data-action="insert-written"], button[data-action="insert-unspecified"]', clearHeld);
    bindMiniKeyboard(container, () => {});

    container.addEventListener("pointerdown", event => {
      if (event.target.closest('.tt-detail-entry [data-action="custom-delete"]')) event.preventDefault();
    });

    container.addEventListener("click", event => {
      const button = event.target.closest("button[data-action]");
      if (!button || !container.contains(button) || button.disabled) return;
      const action = button.dataset.action;
      const value = button.dataset.value;
      if (action === "retry") {
        try { watchSave(config.retry(), "Changes saved"); } catch { statusText("Save needs attention"); }
        return;
      }
      if (failed) { statusText("Retry the save before editing."); return; }
      const draft = container.querySelector(".tt-detail-custom-input");
      if (action === "custom-keyboard" && draft) {
        preferMiniKeyboard = !draft.hidden;
        setKeyboard(draft, preferMiniKeyboard);
        return;
      }
      if (draft && ["custom-key", "custom-delete", "custom-left", "custom-right", "custom-caret"].includes(action)) {
        editDraft(draft, action, value);
        return;
      }
      if (action === "custom-response") {
        if (!commitCustom(draft, true)) { draft?.focus(); return; }
        const whole = !selected;
        const wasInsertion = insertionOffset !== null;
        selected = null;
        insertionOffset = insertionScope = null;
        bankFor = "";
        if (!group || (!wasInsertion && whole)) close();
        render();
        return;
      }
      // A teacher can write and immediately tap another part or close the
      // picker. Finish that response before changing the selected target.
      if (["tile", "insertion", "close", "whole", "back", "bank", "insert-bank", "sequence", "miss"].includes(action)
        && !commitCustom(draft)) { draft?.focus(); return; }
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
      if (action === "insertion") {
        const offset = Number(button.dataset.offset);
        if (!Number.isInteger(offset) || offset < 0 || offset > previous.detail.targetLetters.length) return;
        if (active === index && insertionOffset === offset) {
          close(); render(); return;
        }
        activate(index);
        const origin = button.dataset.parent ? findPart(items[index].cards, button.dataset.parent) : null;
        const refine = freshMark && offset > freshMark.start && offset < freshMark.end ? freshMark : null;
        group = origin?.children.length ? origin : origin ? parentPart(items[index].cards, origin) : null;
        selected = null;
        insertionScope = origin && !origin.children.length ? origin : null;
        insertionOffset = offset;
        bankFor = "";
        freshInsertion = false;
        if (!previous.detail.insertions?.some(mark => mark.offset === offset)) {
          const next = editInsertion(previous.detail, offset, "mark", undefined, refine);
          freshInsertion = change(index, previous, savedValue(next), `Insertion ${insertionLocation(previous.detail.targetLetters, offset)}`, Boolean(refine));
        }
        freshMark = null;
        focus = `[data-action="insertion"][data-index="${index}"][data-offset="${offset}"]`;
      } else if (["insert-written", "insert-unspecified", "insert-clear"].includes(action)) {
        if (insertionOffset === null) return;
        const operation = action === "insert-written" ? "written" : action === "insert-clear" ? "clear" : "mark";
        const next = editInsertion(previous.detail, insertionOffset, operation, value);
        if (!next) return;
        const message = operation === "clear" ? "Insertion cleared" : operation === "written" ? `${value} inserted ${insertionLocation(previous.detail.targetLetters, insertionOffset)}` : "Insertion marked";
        change(index, previous, savedValue(next), message, freshInsertion && operation === "written");
        insertionOffset = insertionScope = null;
        freshInsertion = false;
        bankFor = "";
        if (!group) close();
      } else if (action === "insert-bank") {
        if (insertionOffset === null) return;
        const key = `insert:${insertionOffset}`;
        bankFor = bankFor === key ? "" : key;
        focus = "[data-action='insert-bank']";
      } else if (action === "tile") {
        const part = findPart(items[index].cards, button.dataset.key);
        if (!part) return;
        activate(index);
        insertionOffset = insertionScope = null;
        freshInsertion = false;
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
        edit(index, previous, target, action, value, combine);
        focus = `[data-action="tile"][data-index="${index}"][data-key="${partKey(target)}"]`;
        const whole = target === group;
        selected = null; bankFor = ""; freshMark = null;
        if (!group || whole) close();
      } else if (action === "whole") {
        selected = null; bankFor = ""; freshMark = null;
        insertionOffset = insertionScope = null; freshInsertion = false;
      } else if (action === "back") {
        group = parentPart(items[index].cards, group);
        selected = null; bankFor = ""; freshMark = null;
        insertionOffset = insertionScope = null; freshInsertion = false;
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
      if (event.key === "Enter" && !event.isComposing && event.target.matches?.(".tt-detail-custom-input")) {
        event.preventDefault();
        event.target.closest(".tt-detail-custom")?.querySelector('[data-action="custom-response"]')?.click();
        return;
      }
      if (event.key === "Escape" && active >= 0) { event.preventDefault(); close(); render(); }
    });
    container.addEventListener("focusout", event => {
      const input = event.target;
      if (input.matches?.(".tt-detail-custom-input") && event.relatedTarget && !container.contains(event.relatedTarget)
        && input.value !== input.defaultValue && commitCustom(input)) {
        // Let the next student's tap finish before collapsing this picker;
        // otherwise the layout can shift under a finger during that tap.
        document.addEventListener("click", click => {
          if (input.isConnected && !container.contains(click.target)) { close(); render(); }
        }, { once: true });
      }
    });
    render();
    return {
      clearHeld,
      refresh() { close(); render(); },
      finish() {
        if (!commitCustom(container.querySelector(".tt-detail-custom-input"))) return false;
        close(); render(); return true;
      }
    };
  }

  const api = { enabled, setEnabled, isWordCategory, lettersFor, buildCards, readDetail, editDetail, editInsertion, insertionChoices, savedValue, markText, cardSegments, marksForCard, mount, mountTextResponse, renderCardRun, bindHold };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TeachTodayDictationWordErrors = api;
})(typeof window !== "undefined" ? window : globalThis);
