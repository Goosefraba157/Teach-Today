"""Generate a simulator-only, offline Stage lab. Never edit or sign the real target."""
from pathlib import Path
import plistlib
import re
import shutil
import tempfile

root = Path(__file__).resolve().parents[1]
src = root / 'ios/TeachTodayStageProof'
out = Path(tempfile.mkdtemp(prefix='Lab-', dir=root.parent))
app, web = out/'App', out/'Offline'
app.mkdir()
web.mkdir()
project = out/'TeachTodayLab.xcodeproj'
project.mkdir()


def patch(text, before, after):
    if before not in text:
        raise RuntimeError("Stage project changed. Check Lab isolation before rebuilding.")
    return text.replace(before, after)


pbx = (src/'TeachTodayStageProof.xcodeproj/project.pbxproj').read_text()
pbx = re.sub(r'DEVELOPMENT_TEAM = [^;]+;', 'DEVELOPMENT_TEAM = "";', pbx)
pbx = patch(pbx, 'SDKROOT = iphoneos;', 'SDKROOT = iphonesimulator; SUPPORTED_PLATFORMS = iphonesimulator;')
pbx = patch(pbx, 'io.goosefraba.TeachTodayStageProof;', 'org.teachtoday.offline.lab;')
pbx = patch(pbx, '/* Begin PBXBuildFile section */', '''/* Begin PBXBuildFile section */
        BB0000010000000000000001 = {isa = PBXBuildFile; fileRef = BB0000020000000000000001; };''')
pbx = patch(pbx, '/* Begin PBXFileReference section */', '''/* Begin PBXFileReference section */
        BB0000020000000000000001 = {isa = PBXFileReference; lastKnownFileType = folder; path = Offline; sourceTree = "<group>"; };''')
pbx = patch(pbx, 'AA0000040000000000000002 /* App */,', 'BB0000020000000000000001, AA0000040000000000000002 /* App */,')
i = pbx.index('files = (', pbx.index('isa = PBXResourcesBuildPhase;')) + len('files = (')
(project/'project.pbxproj').write_text(pbx[:i]+'BB0000010000000000000001,'+pbx[i:])
info = plistlib.loads((src/'App/Info.plist').read_bytes())
info.pop('CFBundleURLTypes', None)
info.update(CFBundleDisplayName='Teach Today Lab', UIFileSharingEnabled=False)
(app/'Info.plist').write_bytes(plistlib.dumps(info))

for file in (src/'App').glob('*.swift'):
    if file.name == 'StageDriveAuthorization.swift':
        (app/file.name).write_text('// No Drive authorization in Lab.\n')
        continue
    if file.name == 'TeachTodayWeb.swift':
        (app/file.name).write_text('''import Foundation
#if !targetEnvironment(simulator)
#error("Teach Today Lab must only run in Simulator")
#endif
enum TeachTodayWeb {
    static let folder = Bundle.main.resourceURL!.appendingPathComponent("Offline")
    static let teacherURL = folder.appendingPathComponent("TeachToday.html")
    static let studentURL = folder.appendingPathComponent("StudentDisplay.html")
    static func isTrustedAppURL(_ url: URL?) -> Bool {
        guard let url, url.isFileURL else { return false }
        return url.standardizedFileURL.path == teacherURL.standardizedFileURL.path
    }
}
''')
        continue
    text = file.read_text()
    if file.name == 'TeacherWebViewController.swift':
        text = patch(text, "document.documentElement.dataset.teachTodayNativeDrive = '1';", "")
        text = patch(text, "configuration.userContentController.add(WeakScriptMessageHandler(delegate: self), name: driveMessageName)", "")
        i = text.index('    private func authorizeDrive(')
        text = text[:i]+'    private func authorizeDrive(_ command: [String: Any]) {}\n'+text[text.index('    private func performDocumentSave(', i):]
        text = patch(text, 'guard navigationAction.targetFrame == nil,', 'guard TeachTodayWeb.isTrustedAppURL(navigationAction.request.url), navigationAction.targetFrame == nil,')
        text = patch(text, 'extension TeacherWebViewController: WKNavigationDelegate {', '''extension TeacherWebViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(TeachTodayWeb.isTrustedAppURL(action.request.url) ? .allow : .cancel)
    }''')
        text = patch(text, 'webView = WKWebView(frame:', '''if ProcessInfo.processInfo.arguments.contains("-LabDrill") {
            configuration.userContentController.addUserScript(WKUserScript(source: "window.labDrill=true", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        webView = WKWebView(frame:''')
    for page in ['teacherURL','studentURL']:
        text = text.replace('webView.load(URLRequest(url: TeachTodayWeb.'+page+', cachePolicy: .reloadRevalidatingCacheData))',
                            'webView.loadFileURL(TeachTodayWeb.'+page+', allowingReadAccessTo: TeachTodayWeb.folder)')
    (app/file.name).write_text(text)

html = (root/'TeachToday.html').read_text()
html = patch(html, '<head>', '''<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'none'; form-action 'none'; frame-src 'none'; base-uri 'none'">
<script src="lab.js"></script>''')
html = patch(html, '<script src="sample-blue-group-data.js"></script>', '')
html = patch(html, '|pwa-register.js|', '|')
files = set(re.findall(r'(?:src|href)="([\w./-]+\.(?:js|css|png|svg))',html))
files.update(x.split('?')[0] for x in re.search('data-scripts="([^"]+)',html)[1].split('|'))
preview = Path('Reader Pages for Charting Section 4/rendered-pages')
for image in (root/preview).glob('reader2-page-00?.webp'):
    (web/preview).mkdir(exist_ok=True, parents=True)
    shutil.copyfile(image, web/preview/image.name)
for name in files - {'lab.js'}:
    if not re.fullmatch(r'(?:assets/(?:home-icons/)?|vendor/)?[\w.-]+\.(?:js|css|png|svg)',name):
        raise RuntimeError(name)
    if (root/name).is_symlink(): raise RuntimeError(name)
    dest = web/name
    dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(root/name,dest)
(web/'TeachToday.html').write_text(html)
(web/'StudentDisplay.html').write_text('<p>External display disabled in offline Lab.</p>')
shutil.copyfile(root/'scripts/simulator-lab.js', web/'lab.js')
print(out)
