/* Fictional file selection only. The viewer never uses a signed-in profile. */
const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.TT_PLAYWRIGHT_MODULE || "playwright");

const base = new URL(process.env.TT_TEST_BASE_URL || "http://127.0.0.1:18879");
const anchor = "2026-12-23T19:00:00.000Z";
const fixture = {
  kind: "TeachTodayBackup", version: 3, exportedAt: anchor,
  source: { type: "local-device-state", mode: "stage-local", savedAt: anchor },
  evidenceSummary: { groups: 2, rosterStudents: 2, masterRecords: 1, lessons: 22, attendanceSessions: 2, historicalWrsReviewNotes: 0 },
  appState: {
    selectedGroupId: "fictional-a",
    rosterStudents: [{ studentId: "fictional-ada", name: "Ada Example" }, { studentId: "fictional-ben", name: "Ben Example" }],
    masterRecords: [{ id: "fictional-chart", groupIdAtTime: "fictional-a", studentId: "fictional-ada", student: "Ada Example", date: "2026-12-23", correct: 13, total: 15, chartHalf: "top", notes: "A literal <em>teacher note</em>.", wordRecords: [{ word: "strike", section: "top", correct: false, said: "strake" }] }],
    readingFluencyRecords: [{ id: "fictional-fluency", groupId: "fictional-b", studentId: "fictional-ben", sessionDate: "2026-12-22", wcpm: 73, seconds: 60 }],
    groups: [
      { id: "fictional-a", name: "Fictional Group A", schoolYearId: "2026-2027", students: ["Ada Example"], studentIds: { "Ada Example": "fictional-ada" },
        history: Array.from({ length: 22 }, (_, index) => ({ id: `fictional-plan-${index + 1}`, lessonNumber: index + 1, scheduledDate: `2026-12-${String(index + 1).padStart(2, "0")}`, status: "Complete", wrapUp: { note: "A saved lesson note." } })),
        encodingObservations: [{ studentId: "fictional-ada", date: "2026-12-22", item: "flag", category: "Real words", spellingDetails: { parts: [{ expected: "a", written: "e" }] } }]
      },
      { id: "fictional-b", name: "Fictional Group B", schoolYearId: "2026-2027", students: ["Ben Example"], studentIds: { "Ben Example": "fictional-ben" }, history: [] }
    ],
    attendanceSessions: {
      "fictional-a": { "2026-12-23": { status: "confirmed", attendance: { "Ada Example": false }, attendanceByStudentId: { "fictional-ada": true }, lessonNumbers: [22] } },
      "fictional-b": { "2026-12-22": { status: "no-session", note: "Fictional no-session note" } }
    }
  }
};

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    const requests = [];
    await context.route("**/*", route => {
      requests.push(route.request().url());
      if (process.env.TT_VIEWER_OFFLINE) {
        const url = new URL(route.request().url());
        const name = url.pathname.slice(1);
        if (url.origin !== base.origin || !["BackupView.html", "backup-view.js", "backup-view.css"].includes(name)) return route.abort();
        return route.fulfill({ path: name });
      }
      return new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort();
    });
    await context.addInitScript(() => {
      localStorage.setItem("dyslexiaInstructionEngine.v2", "existing fictional browser copy");
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(new URL("BackupView.html", base).href, { waitUntil: "load" });
    const chooser = page.locator("#backup-file");
    const upload = value => chooser.setInputFiles({ name: "teach-today-daily-fictional.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(value)) });
    await upload({ ...fixture, source: { ...fixture.source, mode: "browser-local" } });
    await page.getByRole("status").filter({ hasText: "made by the iPad Stage app" }).waitFor();
    assert.equal(await page.locator("#backup-view").isHidden(), true);

    const legacy = structuredClone(fixture);
    delete legacy.appState.attendanceSessions["fictional-a"]["2026-12-23"].attendanceByStudentId;
    await upload(legacy);
    await page.locator("#compare-panel summary").click();
    const later = structuredClone(legacy);
    later.exportedAt = "2026-12-23T19:05:00.000Z";
    later.appState.attendanceSessions["fictional-a"]["2026-12-23"].attendance["Ada Example"] = true;
    const compare = data => page.locator("#compare-file").setInputFiles({ name: "later.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });
    await compare(later);
    await page.locator("#compare-summary").getByText(/differences/).waitFor({timeout:3000});
    assert.match(await page.locator("#compare-results").textContent(), /present no → yes/);
    delete later.appState.groups[0].studentIds;
    delete later.appState.masterRecords[0].id;
    await compare(later);
    await page.locator("#compare-summary").getByText(/Incomplete/).waitFor({timeout:3000});
    await upload(fixture);
    await page.locator("#compare-panel summary").click();
    const corrected = structuredClone(fixture);
    corrected.exportedAt = "2026-12-23T19:10:00.000Z";
    corrected.appState.masterRecords[0].correct = 15;
    corrected.appState.attendanceSessions["fictional-a"]["2026-12-23"].attendanceByStudentId["fictional-ada"] = false;
    await page.locator("#compare-file").setInputFiles({ name: "new.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(corrected)) });
    await page.locator("#compare-results").getByText(/correct 13 → 15/).waitFor();
    assert.match(await page.locator("#compare-results").textContent(), /present yes → no/);
    assert.doesNotMatch(await page.locator("#compare-results").textContent(), /fictional-ada|Ada Example/);
    await page.locator("#compare-panel summary").click();
    await page.getByText("22 saved lessons", { exact: false }).waitFor();
    assert.equal(await page.locator("#backup-date").getAttribute("datetime"), anchor);
    assert.equal(await page.locator(".record").count(), 20);
    await page.getByRole("button", { name: "Show more" }).tap();
    assert.equal(await page.locator(".record").count(), 22);
    assert.equal(await page.locator(".record summary strong").first().textContent(), "Lesson 22");
    await page.getByRole("button", { name: "Student records" }).tap();
    await page.getByText("Ada E. · Charting", { exact: true }).tap();
    assert.equal(await page.getByText("A literal <em>teacher note</em>.", { exact: false }).isVisible(), true);
    assert.equal(await page.locator("#results em").count(), 0);
    assert.equal(await page.getByText("strike · said strake", { exact: true }).isVisible(), true);
    await page.getByText("Ada E. · Encoding observation", { exact: true }).tap();
    assert.equal(await page.getByText("a → e", { exact: false }).isVisible(), true);
    await page.locator("#student-filter").selectOption({ label: "Ada E." });
    assert.equal(await page.locator(".record").count(), 2);
    assert.equal(await page.getByText(/fictional-ada|Ada Example/).count(), 0);
    await page.getByRole("button", { name: "Attendance" }).tap();
    await page.getByText("Confirmed", { exact: true }).tap();
    assert.equal(await page.getByText("Ada E. · Present", { exact: true }).isVisible(), true);
    assert.equal(await page.getByText("Ada E. · Absent", { exact: true }).count(), 0);

    await page.locator("#group-filter").selectOption({ label: "Fictional Group B · 2026-2027" });
    await page.getByText("No session", { exact: true }).tap();
    assert.equal(await page.getByText("Fictional no-session note", { exact: false }).isVisible(), true);
    await page.getByRole("button", { name: "Student records" }).tap();
    await page.getByText("Ben E. · Reading fluency", { exact: true }).tap();
    assert.equal(await page.getByText("73", { exact: false }).isVisible(), true);

    await upload({ ...fixture, evidenceSummary: { ...fixture.evidenceSummary, masterRecords: 9 } });
    await page.getByRole("status").filter({ hasText: "saved record counts do not match" }).waitFor();
    assert.equal(await page.getByText("Ben E. · Reading fluency", { exact: true }).isVisible(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.TT_BACKUP_VIEW_SCREENSHOT) await page.screenshot({ path: process.env.TT_BACKUP_VIEW_SCREENSHOT, fullPage: true });

    await page.getByRole("button", { name: "Close backup" }).tap();
    assert.equal(await page.locator("#results").textContent(), "");
    assert.equal(await page.locator("#backup-view").isHidden(), true);
    assert.equal(await page.evaluate(() => localStorage.getItem("dyslexiaInstructionEngine.v2")), "existing fictional browser copy");
    assert.equal(await page.evaluate(() => localStorage.length), 1);
    assert.equal(await page.evaluate(() => sessionStorage.length), 0);
    assert.deepEqual(await page.evaluate(() => indexedDB.databases()), []);
    assert.equal(requests.some(url => /firebase|googleapis|accounts\.google/.test(url)), false);
    assert.ok(requests.every(url => ["BackupView.html", "backup-view.js", "backup-view.css", "morrocoy-logo.png"].includes(new URL(url).pathname.split("/").at(-1))));
    assert.deepEqual(errors, []);
    console.log("iPhone-sized read-only backup validation, records, attendance, layout and storage checks passed.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
