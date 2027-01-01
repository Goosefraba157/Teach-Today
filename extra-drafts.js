// A separate teacher reader. Never hand incoming content to the lesson engine.
(() => {
  "use strict";
  const api = window.TTExtraDraftInbox;
  const el = name => document.getElementById("extra-" + name);
  const panel = el("panel"), open = el("open"), check = el("check"), alert = el("alert");
  if (!api || !panel?.showModal || !open) return;
  const input = el("import").querySelector("input");
  const home = document.getElementById("ttHomeScreen");
  const login = document.getElementById("ttLoginScreen");
  const native = () => typeof ttStageLocalOnlyMode === "function" && ttStageLocalOnlyMode() &&
    typeof ttNativeDriveAvailable === "function" && ttNativeDriveAvailable();
  const visible = () => !document.hidden && !home.hidden && login.classList.contains("tt-hidden") &&
    document.body.classList.contains("home-mode") && !document.body.classList.contains("presentation-mode") &&
    !(typeof ttNativeProjectionMode !== "undefined" && ttNativeProjectionMode === "mirror");
  const packs = new Map();
  // Quarantine a failed read without forgetting the last verified history.
  const blocked = new Set();
  const enabledKey = "tt.extra.enabled.1";
  const readKey = "tt.extra.read.1";
  const seen = new Set();
  let enabled = false, busy = false, lastCheck = 0, ticket = 0, later = "", tab = api.sources[0];
  try {
    enabled = localStorage.getItem(enabledKey) === "yes";
    const saved = JSON.parse(localStorage.getItem(readKey) || "[]");
    if (Array.isArray(saved)) for (const key of saved) seen.add(key);
  } catch { /* Read receipts are optional. */ }

  const key = (source,d) => source + "/" + d.id;
  const rows = source => blocked.has(source) ? [] : packs.get(source)?.pack.drafts || [];
  const fresh = source => rows(source).filter(d => !seen.has(key(source,d)));
  function badge() {
    const unread = api.sources.flatMap(source => fresh(source).map(d => key(source,d)));
    open.textContent = "Extra drafts" + (unread.length ? " · " + unread.length + " new" : "");
    alert.hidden = !native() || !visible() || panel.open || !unread.length || later === unread.join(",");
    if (!alert.hidden) {
      const message = unread.length === 1 ? "New lesson suggestion" : unread.length + " new lesson suggestions";
      const label = alert.querySelector("strong");
      if (label.textContent !== message) label.textContent = message;
    }
    return unread.join(",");
  }
  function tabs() {
    for (const source of api.sources) {
      const button = el(source);
      const n = fresh(source).length;
      button.textContent = source + (n ? " · " + n + " new" : "");
      button.setAttribute("aria-selected", String(source === tab));
      button.tabIndex = source === tab ? 0 : -1;
    }
    el("items").setAttribute("aria-labelledby", "extra-" + tab);
  }
  function draw(source) {
    if (!panel.open || !visible()) return;
    tab = source;
    tabs();
    const host = el("items");
    host.replaceChildren();
    host.scrollTop = 0;
    const sorted = [...rows(source)].sort((a,b) => b.createdAt.localeCompare(a.createdAt));
    if (!sorted.length) {
      host.textContent = "No " + source + " drafts loaded.";
      return;
    }
    for (const draft of sorted) {
      const item = document.createElement("details"), title = document.createElement("summary");
      const date = document.createElement("small");
      const id = key(source,draft);
      title.append(draft.label + " · " + draft.title);
      function stamp() {
        date.textContent = (seen.has(id) ? "" : "New · ") + new Date(draft.createdAt).toLocaleString() +
          " · " + draft.schoolYearId;
      }
      stamp();
      title.append(date);
      item.append(title);
      item.ontoggle = () => {
        if (!item.open || !item.isConnected || !panel.open || !visible() || item.children.length > 1) return;
        const article = document.createElement("article");
        article.textContent = draft.body;
        item.append(article);
        seen.add(id);
        if (native()) {
          try { localStorage.setItem(readKey, JSON.stringify([...seen].slice(-1000))); } catch { /* session only */ }
        }
        stamp();
        tabs();
        badge();
      };
      host.append(item);
    }
  }
  for (const source of api.sources) {
    el(source).onclick = () => draw(source);
    el(source).onkeydown = event => {
      if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "Original" : event.key === "End" ? "Logos" :
        api.sources.find(label => label !== source);
      draw(next);
      el(next).focus();
    };
  }

  // Keep tokens local to a single refresh. Never invoke the backup uploader.
  async function drive() {
    let token = await ttNativeDriveAccessToken({interactive:false});
    async function send(url, options = {}) {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!token || !native()) throw Error("auth");
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
          const response = await fetch(url, {...options, cache:"no-store", redirect:"error",
            signal:controller.signal, headers:{...options.headers, Authorization:"Bearer " + token}});
          if (response.status === 401 && !attempt) {
            token = await ttNativeDriveAccessToken({interactive:false});
            continue;
          }
          if (!response.ok) throw Error("access");
          if (Number(response.headers.get("content-length")) > api.limit) throw Error("format");
          return await response.json();
        } finally { clearTimeout(timer); }
      }
    }
    const get = path => send("https://www.googleapis.com/drive/v3/" + path);
    const create = async (meta, pack) => {
      if (!panel.open || !visible()) throw Error("cancel");
      const boundary = "draft-" + crypto.randomUUID();
      const body = [meta,pack].map(value => "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
        JSON.stringify(value) + "\r\n").join("") + "--" + boundary + "--\r\n";
      return send("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
        {method:"POST", headers:{"Content-Type":"multipart/related; boundary=" + boundary}, body});
    };
    return {get,create};
  }

  const say = text => { el("status").textContent = text; };
  function updateCheck() {
    check.hidden = !native();
    check.disabled = busy;
    check.textContent = enabled ? "Check Drive" : "Set up Drive";
    el("import").hidden = native();
  }
  async function refresh(setup = false, manual = false) {
    if (!native() || !visible() || busy || (!enabled && !setup) ||
        (!manual && (panel.open || Date.now() - lastCheck < 30000))) return;
    if (!navigator.onLine) { say("Offline. Showing only drafts already loaded."); return; }
    busy = true;
    lastCheck = Date.now();
    updateCheck();
    say("Checking Drive…");
    const errors = [];
    const previousRows = rows(tab);
    try {
      const {get,create} = await drive();
      const dir = await api.folder(get);
      for (const source of api.sources) {
        try {
          const record = await api.read(get, dir, source, setup ? create : null, packs.get(source));
          packs.set(source, record);
          blocked.delete(source);
        } catch (e) {
          blocked.add(source);
          errors.push(source + (e.message === "missing" ? " inbox missing." :
            ["private","conflict","changed","format"].includes(e.message) ?
            " file needs review." : " unavailable."));
        }
      }
      if (setup && !errors.length) {
        enabled = true;
        try { localStorage.setItem(enabledKey,"yes"); } catch { errors.push("Setup lasts for this session."); }
      }
      say(errors.length ? errors.join(" ") : "Drive checked at " +
        new Date().toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}) + ".");
    } catch {
      for (const source of api.sources) blocked.add(source);
      say("Couldn’t verify private access. Check the Drive connection in Records.");
    } finally {
      busy = false;
      updateCheck();
      badge();
      if (panel.open) {
        if (previousRows !== rows(tab)) draw(tab);
        else tabs();
      }
    }
  }
  check.onclick = () => refresh(!enabled, true);
  input.onchange = async () => {
    const file = input.files?.[0], request = ++ticket;
    input.value = "";
    if (!file || native()) return;
    try {
      if (file.size > api.limit) throw Error("size");
      const pack = api.validate(JSON.parse(await file.text()));
      if (document.hidden) await new Promise(resolve => document.addEventListener("visibilitychange",resolve,{once:true}));
      if (request !== ticket || !panel.open || !visible()) return;
      const prior = packs.get(pack.source);
      if (prior) api.checkHistory(prior.pack, pack);
      packs.set(pack.source, {pack});
      say("Saved file · Read only until you close this window.");
      draw(pack.source);
    } catch {
      if (request === ticket) say("Choose a valid Extra drafts file. Existing drafts are unchanged.");
    }
  };

  function show() {
    if (!visible() || panel.open) return;
    updateCheck();
    if (!native()) say("Choose a saved Extra drafts file. Nothing is imported into your lessons.");
    else if (!enabled && !busy) say("Set up Drive to create missing private inboxes for Original and Logos.");
    panel.showModal();
    draw(api.sources.find(s => fresh(s).length) || api.sources.find(s => rows(s).length) || "Original");
    badge();
    if (enabled && !busy && Date.now()-lastCheck > 30000) refresh(false,true);
  }
  open.onclick = el("view").onclick = show;
  el("later").onclick = () => { later = badge(); alert.hidden = true; };
  el("close").onclick = () => panel.close();
  panel.onclose = () => {
    ticket++;
    el("items").replaceChildren();
    input.value = "";
    if (!native()) { packs.clear(); blocked.clear(); seen.clear(); }
    badge();
  };
  function lifecycle() {
    open.hidden = !visible();
    // iOS may background the browser while its Files picker is open.
    if (open.hidden && panel.open && (!document.hidden || native())) panel.close();
    badge();
    if (!open.hidden) refresh();
  }
  const changes = new MutationObserver(lifecycle);
  for (const node of [home,login,document.body]) changes.observe(node,{attributes:true,attributeFilter:["hidden","class"]});
  document.addEventListener("visibilitychange", lifecycle);
  window.addEventListener("teachTodayNativeProjectionMode", () => queueMicrotask(lifecycle));
  window.addEventListener("pageshow", lifecycle);
  window.addEventListener("online", () => { lastCheck = 0; refresh(); });
  window.addEventListener("offline", () => say("Offline. Showing only drafts already loaded."));
  setInterval(() => refresh(), 60000);
  lifecycle();
})();
