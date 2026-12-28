// Only loaded by the offline simulator target.
(() => {
  localStorage.setItem("teachToday.loginDone", "1");
  localStorage.setItem("teachToday.tourDone", "1");
  window.open = () => null;
  const badge = document.createElement("div");
  badge.style.cssText = "position:fixed;bottom:8px;left:8px;z-index:2147483647;background:#542996;color:white;padding:7px 14px;border-radius:12px;font:600 14px system-ui;pointer-events:none";
  const show = message => { badge.textContent = "LAB · Fictional only · " + message; };
  show("Starting");
  document.addEventListener("DOMContentLoaded", () => document.body.append(badge));
  // Some classroom materials are intentionally absent from the local build.
  document.addEventListener("error", event => {
    if (event.target.matches?.("#ttPlannerChartPreview img")) {
      event.target.replaceWith(document.createTextNode("Page not bundled in the offline Lab."));
    }
  }, true);
  let tries = 0;
  const wait = setInterval(async () => {
    if (typeof ttRunNativeBackupNow !== "function") {
      if (++tries > 100) { show("Startup failed"); clearInterval(wait); }
      return;
    }
    clearInterval(wait);
    try {
      if (!ttStageLocalOnlyMode() || window.webkit.messageHandlers.teachTodayDriveAuth) throw Error("Isolation check failed");
      document.querySelectorAll('[id*="Drive"],[id*="Firebase"],input[type=file]').forEach(node => {
        if (node.matches("button,input")) node.disabled = true;
      });
      const id = "lab-fictional-score";
      const previous = appState.masterRecords.find(row => row.id === id);
      if (previous || !window.labDrill) {
        show(previous ? "Saved score " + previous.correct + "/15" : "Offline");
        return;
      }
      if (appState.masterRecords.length || appState.groups.some(group => group.id !== "grp-demo")) throw Error("Drill requires a fresh demo");
      for (const correct of [13, 15]) {
        const row = { id, student: "Student One", groupIdAtTime: "grp-demo", correct, total: 15, date: "2026-12-28" };
        appState.masterRecords = [row];
        await saveState();
        const previousHash = localStorage.getItem("teachToday.lastIndependentNativeSha256");
        await ttRunNativeBackupNow();
        if (!localStorage.getItem("teachToday.lastIndependentNativeSha256") || previousHash === localStorage.getItem("teachToday.lastIndependentNativeSha256")) throw Error("Unverified");
      }
      show("Saved 13 → 15");
    } catch (error) { show(error.message); }
  }, 200);
})();
