// Only demo records and intercepted Drive requests, never a signed-in profile.
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {chromium} = require(process.env.TT_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.TT_TEST_BASE_URL || "http://127.0.0.1:18879/");
const sample = () => ({id:randomUUID(),createdAt:new Date().toISOString(),schoolYearId:"demo-year",groupId:"demo-group",
  studentId:"demo-id",label:"Ada E.",title:"Practice plan",body:"Review the sample.\n<b>Literal text</b>"});
const pack = source => ({format:"tt-extra-drafts-1",source,drafts:[sample()]});

(async () => {
  const browser = await chromium.launch({channel:"chrome",headless:true});
  const p = await browser.newPage({viewport:{width:390,height:780},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  const errors = [], files = new Map(), writes = [];
  let requests = 0, fail = false;
  p.setDefaultTimeout(6000);
  p.on("pageerror", e => errors.push(e.message));
  await p.route("**/*", route => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin === base.origin) return route.continue();
    if (u.origin !== "https://www.googleapis.com") return route.abort();
    const reply = json => route.fulfill({json});
    const meta = {shared:false,ownedByMe:true,id:"folder",version:"1"};
    if (++requests === 1) return route.fulfill({status:401,body:"{}"});
    if (fail) return route.abort();
    if (req.method() !== "GET") {
      writes.push([req.method(),u.pathname]);
      const parts = req.postData().split("\r\n").filter(line => line.startsWith("{")).map(line => JSON.parse(line));
      const [info, data] = parts;
      assert.deepEqual(info,{name:"Extra drafts - " + data.source + ".json",parents:["folder"],mimeType:"application/json"});
      assert.deepEqual(data.drafts,[]);
      files.set(data.source,{data,meta:{...meta,id:data.source,size:"256",mimeType:"application/json"}});
      return reply({id:data.source});
    }
    if (u.searchParams.get("alt")) return reply(files.get(u.pathname.split("/").pop()).data);
    const q = u.searchParams.get("q");
    if (!q.includes("in parents")) return reply({files:[meta]});
    const found = files.get(q.match(/Extra drafts - (\w+)\.json/)?.[1]);
    return reply({files:found?[found.meta]:[]});
  });
  const tap = id => p.locator("#extra-" + id).tap();
  const status = text => p.locator("#extra-status").filter({hasText:text}).waitFor();
  const open = () => p.locator("#extra-open").waitFor();
  const snapshot = () => p.evaluate(() => JSON.stringify([appState,ttPlannerDraft,ttPickerSelections,
    document.querySelector("#ttSources").textContent, document.querySelector("#ttPlannerPreview").textContent,
    [...document.querySelectorAll("#ttSources [aria-pressed=true]")].map(b=>b.textContent)]));
  const layout = async (width,height) => {
    await p.setViewportSize({width,height});
    assert.ok(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll("#extra-panel,#extra-items")].
      every(el=>el.scrollWidth<=el.clientWidth+1)));
  };
  const pick = data => p.locator("#extra-import input").setInputFiles({
    name:"example.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))
  });
  try {
    await p.addInitScript(() => {
      localStorage.setItem("teachToday.tourDone","1");
      localStorage.setItem("teachToday.loginDone","1");
    });
    await p.goto(new URL("TeachToday.html",base).href);
    await open();
    const before = await snapshot();
    await tap("open");
    await pick(pack("Logos"));
    await p.locator("#extra-items summary").tap();
    await p.getByText("<b>Literal text</b>",{exact:false}).waitFor();
    assert.equal(await p.locator("#extra-items b").count(),0);
    for (const size of [[320,560],[844,390],[390,780]]) await layout(...size);
    await pick({format:"tt-fig-inbox-1",lessons:[]});
    await status("Existing drafts are unchanged");
    assert.ok(await p.locator("#extra-items article").isVisible());
    await tap("close");
    await tap("open");
    assert.equal(await p.locator("#extra-items summary").count(),0);
    await tap("close");
    assert.equal(requests,0);
    assert.equal(await snapshot(),before);

    // Simulate native capabilities only after the ordinary demo app has booted.
    await p.evaluate(() => {
      document.documentElement.dataset.teachTodayNative = "ipad";
      document.documentElement.dataset.teachTodayNativeDrive = "1";
      window.webkit = {messageHandlers:{teachTodayProjectionMode:{postMessage(){}},
        teachTodayDriveAuth:{postMessage({requestId,interactive}){
          if(interactive) throw Error("Interactive authorization not expected");
          queueMicrotask(()=>window.dispatchEvent(new CustomEvent("teachTodayNativeDriveAuthResult",
            {detail:{requestId,ok:true,accessToken:"fictional"}})));
        }}}};
    });
    await tap("open");
    assert.equal(requests,0);
    await tap("check");
    await status("Drive checked");
    assert.deepEqual(writes,Array(2).fill(["POST","/upload/drive/v3/files"]));
    await tap("close");
    for (const file of files.values()) {
      file.meta.version = "2";
      file.data.drafts.push(sample());
    }
    const reconnect = () => p.evaluate(()=>window.dispatchEvent(new Event("online")));
    await reconnect();
    await p.locator("#extra-alert").filter({hasText:"2 new"}).waitFor();
    assert.doesNotMatch(await p.locator("#extra-alert").innerText(),/Ada|demo-id|Practice/);
    await tap("later");
    assert.ok(await p.locator("#extra-alert").isHidden());
    await tap("open");
    await p.locator("#extra-items summary").tap();
    await p.locator("#extra-items article").waitFor();
    await tap("Logos");
    await p.locator("#extra-items summary").tap();
    await p.locator("#extra-items article").waitFor();
    await layout(820,1080);
    assert.equal(await snapshot(),before);
    assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/Ada E\.|Literal text|demo-id/);
    await tap("close");
    assert.ok(await p.locator("#extra-alert").isHidden());
    await p.evaluate(()=>document.body.classList.add("presentation-mode"));
    await p.locator("#extra-open").waitFor({state:"hidden"});
    const logos = files.get("Logos");
    logos.data.drafts.push(sample());
    logos.meta.version = "3";
    await reconnect();
    assert.ok(await p.locator("#extra-alert").isHidden());
    await p.evaluate(()=>document.body.classList.remove("presentation-mode"));
    await p.locator("#extra-alert").waitFor();
    await tap("view");
    assert.equal(await p.locator("#extra-Logos").getAttribute("aria-selected"),"true");
    assert.equal(await p.locator("#extra-items summary").count(),2);
    await p.evaluate(()=>window.dispatchEvent(new CustomEvent("teachTodayNativeProjectionMode",{detail:{mode:"mirror"}})));
    await p.locator("#extra-panel").waitFor({state:"hidden"});
    await p.evaluate(()=>window.dispatchEvent(new CustomEvent("teachTodayNativeProjectionMode",{detail:{mode:"stage"}})));
    await open();
    await tap("open");
    fail = true;
    await tap("check");
    await status("Couldn’t verify");
    assert.equal(await p.locator("#extra-items summary").count(),0);
    fail = false;
    await tap("check");
    await status("Drive checked");
    await tap("Logos");
    await p.locator("#extra-items summary").first().tap();
    await p.locator("#extra-items article").waitFor();
    await tap("check");
    await status("Drive checked");
    assert.ok(await p.locator("#extra-items article").isVisible());
    const old = logos.data.drafts.shift();
    logos.meta.version = "4";
    for (let i=0;i<2;i++) {
      await tap("check");
      await status("Logos file needs review");
      assert.equal(await p.locator("#extra-items summary").count(),0);
    }
    logos.data.drafts.unshift(old);
    logos.meta.version = "5";
    await tap("check");
    await status("Drive checked");
    assert.equal(await p.locator("#extra-items summary").count(),2);
    assert.equal(writes.length,2);
    assert.equal(await snapshot(),before);
    await tap("close");
    await p.context().setOffline(true);
    await tap("open");
    await tap("check");
    await status("Offline");
    await tap("Logos");
    assert.equal(await p.locator("#extra-items summary").count(),2);
    await p.context().setOffline(false);
    assert.deepEqual(errors,[]);
    console.log("Browser file, private setup, read-only notices, tabs, projection, failure and reconnect passed.");
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e.stack.slice(0,520)); process.exitCode=1; });
