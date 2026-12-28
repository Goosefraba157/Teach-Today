const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "..", "teach-today.js"), "utf8");

function functionBody(name, nextName) {
  const start = source.indexOf(`function ${name}`);
  const end = source.indexOf(`function ${nextName}`, start + 1);
  assert.ok(start >= 0 && end > start, `could not isolate ${name}`);
  return source.slice(start, end);
}

test("the native Stage shell is local-only while browsers retain protected automatic sync", () => {
  assert.match(source, /function ttStageLocalOnlyMode\(\)/);
  assert.match(source, /Stage local mode: saved on this iPad\. Automatic Firebase sync is paused\./);

  const queue = functionBody("ttQueueFirebaseSync", "ttSyncFirebaseAndLocalNow");
  assert.match(queue, /if \(ttStageLocalOnlyMode\(\)\)/);
  assert.match(queue, /ttQueueStageNativeBackup\(\)/);
  assert.match(queue, /ttFirebaseTimer = setTimeout\(\(\) => ttFirebaseSyncWrite\(\), 1200\)/);

  const listener = functionBody("ttStartFirebaseRevisionListener", "ttFirebaseSignIn");
  assert.match(listener, /!ttFirebaseUser \|\| ttStageLocalOnlyMode\(\)/);
  assert.match(listener, /Another device changed Firebase\. Reconciling both copies safely/);
  assert.match(listener, /ttQueueFirebaseSync\(\)/);
  assert.match(listener, /archiveLocal: true/);

  const init = functionBody("ttInitFirebaseSync", "ttBackupData");
  assert.match(init, /if \(ttStageLocalOnlyMode\(\)\)/);
  assert.match(init, /ttBackupCurrentStageState\(\)/);
  assert.match(init, /ttFirebaseRestoreIfNewer\(\{ archiveLocal: true \}\)/);
  assert.match(init, /if \(ttHasUnsyncedFirebaseChanges\(\)\) \{\s*ttQueueFirebaseSync\(\)/);

  const write = functionBody("ttFirebaseSyncWrite", "ttSecureLegacyStudentData");
  assert.match(write, /if \(ttStageLocalOnlyMode\(\)\)/);
  assert.match(write, /ttBackupCurrentStageState\(\)/);
  const preserveLocal = write.indexOf("ttPreserveLocalRecovery");
  const archiveCloud = write.indexOf("ttArchiveFirebaseBranch");
  const reconcile = write.indexOf("mergePayloads");
  assert.ok(preserveLocal >= 0, "sync must preserve a local Recovery snapshot first");
  assert.ok(archiveCloud > preserveLocal, "sync must archive the Firebase branch after local recovery");
  assert.ok(reconcile > archiveCloud, "sync must reconcile only after preserving both copies");
});

test("ordinary Stage saves coalesce native Files backups instead of blocking each tap", () => {
  const queue = functionBody("ttQueueStageNativeBackup", "ttFlushStageNativeBackup");
  assert.match(queue, /ttStageBackupPending = true/);
  assert.match(queue, /setTimeout\(\(\) => \{/);
  assert.match(queue, /1200/);

  const flush = functionBody("ttFlushStageNativeBackup", "ttFirebaseDeviceId");
  assert.doesNotMatch(flush, /ttStageBackupInFlight/);
  assert.match(flush, /ttBackupCurrentStageState\(options\)/);
  assert.match(source, /ttNativeBackupTail = Promise.resolve\(ttNativeBackupTail\)/);
});

test("native Stage verifies Files backups away from the WebKit UI thread", () => {
  const swift = fs.readFileSync(
    path.join(__dirname, "..", "ios", "TeachTodayStageProof", "App", "TeacherWebViewController.swift"),
    "utf8"
  );
  assert.match(swift, /private let backupQueue = DispatchQueue/);
  assert.match(swift, /backupQueue\.async \{ \[weak self\] in/);
  assert.match(swift, /private func performBackup/);
  assert.match(swift, /DispatchQueue\.main\.async \{ \[weak self\] in/);
});

test("lesson routes preserve the native iPad marker across Home and Continue", () => {
  const homeUrl = functionBody("ttHomeUrl", "ttPlanUrl");
  const planUrl = functionBody("ttPlanUrl", "ttUpdateSaveStatus");
  const openPlan = functionBody("ttOpenPlanInApp", "section2CardsForWord");

  assert.match(homeUrl, /ttStageLocalOnlyMode\(\)/);
  assert.match(homeUrl, /\?native=ipad/);
  assert.match(planUrl, /params\.set\("native", "ipad"\)/);
  assert.match(openPlan, /history\.replaceState\(null, "", ttPlanUrl\(found\.plan\.id\)\)/);
  assert.doesNotMatch(source, /history\.replaceState\(null, "", location\.pathname\)/);
});

test("Swift writer preserves corrections and measures the storage reserve", { skip: process.platform !== "darwin" }, () => {
  const { execFileSync } = require("node:child_process");
  const swift = fs.readFileSync(path.join(__dirname, "..", "ios", "TeachTodayStageProof", "App", "TeacherWebViewController.swift"), "utf8");
  const helpers = swift.slice(swift.indexOf("    private static func historyUsage"), swift.indexOf("    private static func isAllowedBackupName"));
  const start = swift.indexOf("            let dailyFolder = backupRoot");
  const writer = swift.slice(start, swift.indexOf('            dispatchBackupResult([\n', start));
  const drill = `import Foundation
enum BackupError: Error {case lowSpace, spaceUnknown, verificationFailed}
struct Drill {
let requestId = "test"
func dispatchBackupResult(_ input: [String: Any]) { fatalError("writer failed") }
func write(_ data:Data, _ backupRoot:URL) throws {
let dailyName = "teach-today-daily-2026-12-28.json"
let weeklyName = "teach-today-weekly-2026-12-28.json"
${writer}
}
${helpers}
func run() throws {
let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
defer { try? FileManager.default.removeItem(at:root) }
let first = Data("fictional original".utf8), second = Data("fictional correction".utf8)
try write(first, root)
try write(second, root)
let daily = try FileManager.default.contentsOfDirectory(at:root.appendingPathComponent("Daily"),includingPropertiesForKeys:nil)
let weekly = try FileManager.default.contentsOfDirectory(at:root.appendingPathComponent("Weekly"),includingPropertiesForKeys:nil)
precondition(daily.count == 2 && weekly.count == 1)
let copies = try daily.map {try Data(contentsOf:$0)}
precondition(copies.contains(first) && copies.contains(second))
do { try Self.appendCheckpoint(second, to:weekly[0]); fatalError("collision") } catch {}
let anchor = try Data(contentsOf:weekly[0])
precondition(anchor == first)
let usage = Self.historyUsage([root.appendingPathComponent("Daily"),root.appendingPathComponent("Weekly")], day:"teach-today-daily-2026-12-28")
precondition(usage["total"] == Int64(2 * first.count + second.count))
precondition(usage["count"] == 3 && usage["dailyBytes"] == Int64(first.count + second.count))
let reserve:Int64 = 512 * 1024 * 1024
precondition(!Self.hasBackupSpace(free:nil, bytes:10))
precondition(!Self.hasBackupSpace(free:reserve + 9, bytes:10))
precondition(Self.hasBackupSpace(free:reserve + 10, bytes:10))
print("PASS Swift daily corrections, weekly anchor, collision refusal")
}
}
try Drill().run()
`;
  const folder = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "tt-writer-"));
  try {
    const result = execFileSync("swift", ["-module-cache-path", folder, "-"], { input: drill, encoding: "utf8" });
    assert.match(result, /PASS Swift/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
