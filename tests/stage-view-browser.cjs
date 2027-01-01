// Run from the repository root with Playwright and Chrome. Synthetic data only.
const {chromium}=require("playwright");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--disable-background-networking"]});
 try {
  const p=await browser.newPage({serviceWorkers:"block",viewport:{width:390,height:844}});
  p.setDefaultTimeout(3500);
  const errors=[], requests=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.route("**/*",route=>{
    const u=new URL(route.request().url()),file=path.resolve("."+decodeURIComponent(u.pathname));
    if (u.hostname!=="localhost"||!file.startsWith(process.cwd()+"/")||!fs.existsSync(file)||!fs.statSync(file).isFile()) return route.abort();
    return route.fulfill({path:file});
  });
  const date="2027-01-01", history=[{lessonNumber:17,status:"Complete",lessonStartDate:date,wrapUp:{note:"Example note"},
    lessons:[{individualStudentId:"s",substep:"2.5",scriptText:"Fictional script"}],
    lessonPlanVersions:{planned:{fields:{text:{"2 REVIEW WORDS":"planned words"}}},completed:{fields:{text:{"2 REVIEW WORDS":"taught words","8 WWD SENTENCES":"<img src=/bad>"}}}}}];
  const fixture={kind:"TeachTodayBackup",version:3,source:{type:"local-device-state",mode:"stage-local"},exportedAt:date+"T10:00:00.000Z",
    evidenceSummary:{groups:3,rosterStudents:1,masterRecords:1,lessons:1,attendanceSessions:1,historicalWrsReviewNotes:0},
    appState:{activeSchoolYearId:"2026-2027",groups:[
      {id:"g",time:"8:30 AM",name:"Reading Group 1",schoolYearId:"2026-2027",students:["Example Student"],studentIds:{"Example Student":"s"},history},
      {id:"g2",name:"Reading Group 2",time:"9:15 AM",schoolYearId:"2026-2027",students:["Test"],substep:"3.2"},
      {id:"old",name:"Previous",schoolYearId:"2025-2026"}],rosterStudents:[{studentId:"s",name:"Example Student"}],
      masterRecords:[{groupId:"g",studentId:"s",date,wordlistPage:12,chartHalf:"top",substep:"2.5",correct:14,total:15}],
      attendanceSessions:{g:{[date]:{status:"confirmed",attendance:{"Example Student":true}}}}}};
  await p.goto("http://localhost/StageView.html");
  const artwork=["morrocoy-logo.png","home-navigation/lesson-binder.webp","home-navigation/charting-paper.webp","home-navigation/profile-circles.webp"];
  p.on("request",r=>{
    if (r.method()!=="GET" || !artwork.some(asset=>r.url()==="http://localhost/assets/"+asset)) requests.push(r.url());
  });
  const choose=data=>p.locator("#file").setInputFiles({name:"fictional.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const snap=async label=>{if(process.env.VIEW_SCREEN)await p.screenshot({path:path.join(process.env.VIEW_SCREEN,label+".png")});};
  async function navigate(mode) {
    if(await p.locator("#menu").isVisible())await p.locator("#menu").click();
    await p.locator("[data-page="+mode+"]").click();
  }
  for (const width of [320,390,768,1366]) {
    await p.setViewportSize({width,height:844});
    await fit();
    await choose(fixture);
    await p.locator(".home-group-card").first().waitFor();
    assert.equal(await p.locator(".home-group-card").count(),2);
    await fit();
    await snap("home"+width);
    await p.locator(".home-group-card").first().click();
    const record=p.locator("#content .record").first();
    assert.match(await record.innerText(),/17i/);
    await record.locator("summary").click();
    assert.match(await record.innerText(),/taught words/);
    assert.equal(await record.locator("img").count(),0);
    await fit();await snap("lesson"+width);
    assert.equal(await p.locator("#tools").isVisible(),width>900);
    await record.locator("[data-version=planned]").click();
    assert.match(await record.innerText(),/planned words/);
    assert.doesNotMatch(await record.innerText(),/Example note/);
    await record.locator("[data-version=saved]").click();
    assert.match(await record.innerText(),/Fictional script/);
    for(const [mode,detail] of [["students","14 / 15"],["charts","top"],["attendance","Present"]]){
      await navigate(mode);
      await p.locator("#person").selectOption("1");
      await record.locator("summary").click();
      assert((await p.locator("#content").innerText()).includes(detail),mode);
      await fit();
    }
    await navigate("home");
    await p.locator("#year").selectOption("2025-2026");
    assert.equal(await p.locator(".home-group-card").count(),1);
    await p.locator("#close").click();
    assert.doesNotMatch(await p.locator("body").textContent(),/Example|Previous|Reading Group/);
    assert(await p.evaluate(()=>localStorage.length===0 && sessionStorage.length===0));
    console.log(width,"Stage layout, lessons, records, attendance, close passed");
  }
  await choose({...fixture,evidenceSummary:{}});
  await p.getByText(/Could not open/).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
