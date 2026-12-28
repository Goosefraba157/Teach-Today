import UIKit
import WebKit
import CryptoKit
import QuickLook

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?

    init(delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

final class TeacherWebViewController: UIViewController {
    private let messageName = "teachTodayStage"
    private let projectionMessageName = "teachTodayProjectionMode"
    private let backupMessageName = "teachTodayBackup"
    private let documentMessageName = "teachTodayDocument"
    private let pdfViewerMessageName = "teachTodayPdfViewer"
    private var previewDocumentURLs: [URL] = []
    private let driveMessageName = "teachTodayDriveAuth"
    private let webView: WKWebView
    private let progressView = UIProgressView(progressViewStyle: .bar)
    private let errorView = UIView()
    private let errorLabel = UILabel()
    private var progressObservation: NSKeyValueObservation?
    private weak var popupController: PopupWebViewController?
    private var mirrorTimer: Timer?
    private var snapshotInFlight = false
    private let backupQueue = DispatchQueue(
        label: "io.goosefraba.TeachTodayStageProof.backup",
        qos: .utility
    )

    init() {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.allowsInlineMediaPlayback = true
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = true
        configuration.userContentController.addUserScript(WKUserScript(
            source: "document.documentElement.dataset.teachTodayNative = 'ipad'; document.documentElement.dataset.teachTodayNativeBackup = '1'; document.documentElement.dataset.stageHistory = '1'; document.documentElement.dataset.teachTodayNativeDocuments = '1'; document.documentElement.dataset.teachTodayNativePdfViewer = '1'; document.documentElement.dataset.teachTodayNativeDrive = '1';",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init(nibName: nil, bundle: nil)
        configuration.userContentController.add(WeakScriptMessageHandler(delegate: self), name: messageName)
        configuration.userContentController.add(WeakScriptMessageHandler(delegate: self), name: projectionMessageName)
        configuration.userContentController.add(WeakScriptMessageHandler(delegate: self), name: backupMessageName)
        configuration.userContentController.add(WeakScriptMessageHandler(delegate: self), name: documentMessageName)
        configuration.userContentController.add(WeakScriptMessageHandler(delegate: self), name: pdfViewerMessageName)
        configuration.userContentController.add(WeakScriptMessageHandler(delegate: self), name: driveMessageName)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    deinit {
        mirrorTimer?.invalidate()
        webView.configuration.userContentController.removeScriptMessageHandler(forName: messageName)
        webView.configuration.userContentController.removeScriptMessageHandler(forName: projectionMessageName)
        webView.configuration.userContentController.removeScriptMessageHandler(forName: backupMessageName)
        webView.configuration.userContentController.removeScriptMessageHandler(forName: documentMessageName)
        webView.configuration.userContentController.removeScriptMessageHandler(forName: pdfViewerMessageName)
        webView.configuration.userContentController.removeScriptMessageHandler(forName: driveMessageName)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        configureView()
        loadTeachToday()
    }

    private func configureView() {
        view.backgroundColor = UIColor(red: 0.98, green: 0.97, blue: 0.95, alpha: 1)

        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .never
#if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
#endif
        view.addSubview(webView)

        progressView.translatesAutoresizingMaskIntoConstraints = false
        progressView.progressTintColor = UIColor(red: 0.04, green: 0.49, blue: 0.45, alpha: 1)
        view.addSubview(progressView)

        configureErrorView()

        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            progressView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            progressView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progressView.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])

        progressObservation = webView.observe(\.estimatedProgress, options: [.initial, .new]) { [weak self] webView, _ in
            guard let self else { return }
            progressView.progress = Float(webView.estimatedProgress)
            progressView.isHidden = webView.estimatedProgress >= 1
        }
    }

    private func configureErrorView() {
        errorView.translatesAutoresizingMaskIntoConstraints = false
        errorView.backgroundColor = UIColor(red: 0.90, green: 0.99, blue: 0.97, alpha: 1)
        errorView.isHidden = true

        let title = UILabel()
        title.text = "Teach Today could not load"
        title.font = .systemFont(ofSize: 28, weight: .bold)
        title.textAlignment = .center

        errorLabel.font = .systemFont(ofSize: 17, weight: .medium)
        errorLabel.textColor = .secondaryLabel
        errorLabel.textAlignment = .center
        errorLabel.numberOfLines = 0

        let retry = UIButton(type: .system)
        retry.configuration = .filled()
        retry.configuration?.title = "Try Again"
        retry.addTarget(self, action: #selector(retryLoading), for: .touchUpInside)

        let stack = UIStackView(arrangedSubviews: [title, errorLabel, retry])
        stack.translatesAutoresizingMaskIntoConstraints = false
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 18
        errorView.addSubview(stack)
        view.addSubview(errorView)

        NSLayoutConstraint.activate([
            errorView.topAnchor.constraint(equalTo: view.topAnchor),
            errorView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            errorView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            errorView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            stack.centerXAnchor.constraint(equalTo: errorView.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: errorView.centerYAnchor),
            stack.widthAnchor.constraint(lessThanOrEqualTo: errorView.widthAnchor, multiplier: 0.8)
        ])
    }

    private func loadTeachToday() {
        errorView.isHidden = true
        webView.load(URLRequest(url: TeachTodayWeb.teacherURL, cachePolicy: .reloadRevalidatingCacheData))
    }

    @objc private func retryLoading() {
        loadTeachToday()
    }

    func secureProjectionForBackground() {
        setExternalProjectionMode(.stage, notifyWeb: true)
    }

    private func showLoadError(_ error: Error) {
        errorLabel.text = error.localizedDescription
        errorView.isHidden = false
    }

    private func setExternalProjectionMode(_ mode: ExternalProjectionMode, notifyWeb: Bool = false) {
        mirrorTimer?.invalidate()
        mirrorTimer = nil
        snapshotInFlight = false
        StageCoordinator.shared.setProjectionMode(mode)

        if mode == .mirror {
            captureTeacherSnapshot()
            let timer = Timer(timeInterval: 0.16, repeats: true) { [weak self] _ in
                self?.captureTeacherSnapshot()
            }
            mirrorTimer = timer
            RunLoop.main.add(timer, forMode: .common)
        }

        if notifyWeb {
            let value = mode == .mirror ? "mirror" : "stage"
            webView.evaluateJavaScript(
                "window.dispatchEvent(new CustomEvent('teachTodayNativeProjectionMode', { detail: { mode: '\(value)' } }));"
            )
        }
    }

    private func captureTeacherSnapshot() {
        guard StageCoordinator.shared.projectionMode == .mirror,
              !snapshotInFlight,
              webView.window != nil,
              !webView.bounds.isEmpty
        else { return }

        snapshotInFlight = true
        let configuration = WKSnapshotConfiguration()
        configuration.rect = webView.bounds
        configuration.snapshotWidth = NSNumber(value: min(1_400, max(900, webView.bounds.width)))
        webView.takeSnapshot(with: configuration) { [weak self] image, _ in
            guard let self else { return }
            snapshotInFlight = false
            guard StageCoordinator.shared.projectionMode == .mirror,
                  let image = image?.cgImage
            else { return }
            StageCoordinator.shared.displayTeacherSnapshot(image)
        }
    }

    private func saveBackup(_ command: [String: Any]) {
        let requestId = command["requestId"] as? String ?? ""
        backupQueue.async { [weak self] in
            self?.performBackup(command, requestId: requestId)
        }
    }

    private func performBackup(_ command: [String: Any], requestId: String) {
        do {
            guard !requestId.isEmpty,
                  let content = command["content"] as? String,
                  let expectedHash = command["sha256"] as? String,
                  let dailyName = command["dailyName"] as? String,
                  let weeklyName = command["weeklyName"] as? String,
                  let data = content.data(using: .utf8),
                  !data.isEmpty,
                  data.count <= 30_000_000
            else { throw BackupError.invalidRequest }

            guard Self.isAllowedBackupName(dailyName, prefix: "teach-today-daily-"),
                  Self.isAllowedBackupName(weeklyName, prefix: "teach-today-weekly-")
            else { throw BackupError.invalidFileName }

            let object = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            guard object?["kind"] as? String == "TeachTodayBackup",
                  let appState = object?["appState"] as? [String: Any],
                  appState["groups"] is [Any]
            else { throw BackupError.invalidPayload }

            let digest = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
            guard digest == expectedHash.lowercased() else { throw BackupError.hashMismatch }

            let documents = try FileManager.default.url(
                for: .documentDirectory,
                in: .userDomainMask,
                appropriateFor: nil,
                create: true
            )
            let backupRoot = documents.appendingPathComponent("Backups", isDirectory: true)
            let dailyFolder = backupRoot.appendingPathComponent("Daily", isDirectory: true)
            let weeklyFolder = backupRoot.appendingPathComponent("Weekly", isDirectory: true)
            // Keep the old bridge contract, including validation of both date keys.
            // The native writer owns the suffix. No caller may supply a path.
            let stamp = String(Int64(Date().timeIntervalSince1970 * 1000))
            let historyName = String(dailyName.dropLast(5)) + "-" + stamp + "-" + UUID().uuidString + ".json"
            let anchorName = String(weeklyName.dropLast(5)) + "-anchor.json"
            let weeklyURL = weeklyFolder.appendingPathComponent(anchorName)
            var failures = [String]()
            do {
                try Self.appendCheckpoint(data, to: dailyFolder.appendingPathComponent(historyName))
            } catch { failures.append("Daily: " + error.localizedDescription) }
            do {
                if !FileManager.default.fileExists(atPath: weeklyURL.path) {
                    try Self.appendCheckpoint(data, to: weeklyURL)
                }
            } catch { failures.append("Weekly: " + error.localizedDescription) }
            let usage = Self.historyUsage([dailyFolder, weeklyFolder], day: String(dailyName.dropLast(5)))
            guard failures.isEmpty else {
                dispatchBackupResult(["requestId": requestId, "ok": false, "usage": usage, "error": failures.joined(separator: " ")])
                return
            }

            dispatchBackupResult([
                "requestId": requestId,
                "ok": true,
                "bytes": data.count,
                "usage": usage,
                "dailyPath": "Backups/Daily/\(historyName)",
                "weeklyPath": "Backups/Weekly/\(anchorName)"
            ])
        } catch {
            dispatchBackupResult([
                "requestId": requestId,
                "ok": false,
                "error": error.localizedDescription
            ])
        }
    }

    private func saveDocument(_ command: [String: Any]) {
        let requestId = command["requestId"] as? String ?? ""
        backupQueue.async { [weak self] in
            self?.performDocumentSave(command, requestId: requestId)
        }
    }

    private func authorizeDrive(_ command: [String: Any]) {
        let requestId = command["requestId"] as? String ?? ""
        let interactive = command["interactive"] as? Bool ?? false
        guard !requestId.isEmpty else { return }
        Task { @MainActor [weak self] in
            guard let self else { return }
            do {
                let token = try await StageDriveAuthorization.shared.accessToken(interactive: interactive, from: self)
                self.dispatchEvent("teachTodayNativeDriveAuthResult", detail: [
                    "requestId": requestId,
                    "ok": true,
                    "accessToken": token
                ])
            } catch {
                self.dispatchEvent("teachTodayNativeDriveAuthResult", detail: [
                    "requestId": requestId,
                    "ok": false,
                    "error": error.localizedDescription
                ])
            }
        }
    }

    private func performDocumentSave(_ command: [String: Any], requestId: String) {
        do {
            let groupFolder = command["groupFolder"] as? String ?? "Unsorted"
            guard !requestId.isEmpty,
                  let contentBase64 = command["contentBase64"] as? String,
                  let expectedHash = command["sha256"] as? String,
                  let fileName = command["fileName"] as? String,
                  let stage = command["stage"] as? String,
                  ["Planned", "Completed", "Downloaded"].contains(stage),
                  Self.isAllowedDocumentFolderName(groupFolder),
                  Self.isAllowedDocumentName(fileName),
                  let data = Data(base64Encoded: contentBase64),
                  !data.isEmpty,
                  data.count <= 15_000_000
            else { throw BackupError.invalidRequest }

            let digest = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
            guard digest == expectedHash.lowercased() else { throw BackupError.hashMismatch }

            let documents = try FileManager.default.url(
                for: .documentDirectory,
                in: .userDomainMask,
                appropriateFor: nil,
                create: true
            )
            let folder = documents
                .appendingPathComponent("Lesson Plans", isDirectory: true)
                .appendingPathComponent(groupFolder, isDirectory: true)
                .appendingPathComponent(stage, isDirectory: true)
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let fileURL = folder.appendingPathComponent(fileName)
            try data.write(to: fileURL, options: .atomic)
            guard try Data(contentsOf: fileURL) == data else { throw BackupError.verificationFailed }

            dispatchEvent("teachTodayNativeDocumentResult", detail: [
                "requestId": requestId,
                "ok": true,
                "bytes": data.count,
                "path": "Lesson Plans/\(groupFolder)/\(stage)/\(fileName)"
            ])
        } catch {
            dispatchEvent("teachTodayNativeDocumentResult", detail: [
                "requestId": requestId,
                "ok": false,
                "error": error.localizedDescription
            ])
        }
    }

    // Accept only verified PDF files inside this app's existing lesson archive.
    // Neither remote URLs nor arbitrary paths from JavaScript can reach Quick Look.
    private static func lessonDocumentURL(_ path: String, documents: URL) throws -> URL {
        let parts = path.components(separatedBy: "/")
        guard parts.count == 4, parts[0] == "Lesson Plans",
              isAllowedDocumentFolderName(parts[1]),
              ["Planned", "Completed", "Downloaded"].contains(parts[2]),
              isAllowedDocumentName(parts[3]) else { throw BackupError.invalidRequest }
        let documentRoot = documents.resolvingSymlinksInPath().standardizedFileURL
        let archiveRoot = documents.appendingPathComponent("Lesson Plans", isDirectory: true).resolvingSymlinksInPath().standardizedFileURL
        let fileURL = documents.appendingPathComponent(path).resolvingSymlinksInPath().standardizedFileURL
        guard archiveRoot.path.hasPrefix(documentRoot.path + "/"),
              fileURL.path.hasPrefix(archiveRoot.path + "/") else { throw BackupError.invalidRequest }
        let data = try Data(contentsOf: fileURL)
        guard data.count <= 15_000_000, data.starts(with: Data("%PDF-".utf8)) else { throw BackupError.invalidRequest }
        return fileURL
    }

    private func openLessonDocuments(_ command: [String: Any]) {
        let requestId = command["requestId"] as? String ?? ""
        guard !requestId.isEmpty else { return }
        backupQueue.async { [weak self] in
            guard let self else { return }
            do {
                guard let paths = command["paths"] as? [String], !paths.isEmpty, paths.count <= 200,
                      let action = command["action"] as? String,
                      ["preview", "share", "print"].contains(action) else { throw BackupError.invalidRequest }
                let documents = try FileManager.default.url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: false)
                let urls = try paths.map { try Self.lessonDocumentURL($0, documents: documents) }
                DispatchQueue.main.async { [weak self] in
                    guard let self else { return }
                    guard self.presentedViewController == nil else {
                        self.dispatchEvent("teachTodayNativePdfViewerResult", detail: ["requestId": requestId, "ok": false, "error": "Close the current device panel and try again."])
                        return
                    }
                    self.setExternalProjectionMode(.stage, notifyWeb: true)
                    if action == "preview" {
                        self.previewDocumentURLs = urls
                        let preview = QLPreviewController()
                        preview.dataSource = self
                        preview.delegate = self
                        self.present(preview, animated: true)
                    } else if action == "share" {
                        let chooser = UIActivityViewController(activityItems: urls, applicationActivities: nil)
                        chooser.popoverPresentationController?.sourceView = self.view
                        chooser.popoverPresentationController?.sourceRect = CGRect(x: self.view.bounds.midX, y: self.view.bounds.midY, width: 1, height: 1)
                        self.present(chooser, animated: true)
                    } else {
                        let printer = UIPrintInteractionController.shared
                        let info = UIPrintInfo(dictionary: nil)
                        info.outputType = .general
                        info.jobName = "Teach Today lesson plans"
                        printer.printInfo = info
                        printer.printingItems = urls
                        guard printer.present(from: CGRect(x: self.view.bounds.midX, y: self.view.bounds.midY, width: 1, height: 1), in: self.view, animated: true, completionHandler: nil) else {
                            self.dispatchEvent("teachTodayNativePdfViewerResult", detail: ["requestId": requestId, "ok": false, "error": "Print controls are unavailable. Use Open in… or save to Files."])
                            return
                        }
                    }
                    // This acknowledges the device controls opening, not printing
                    // completion or delivery to any external application.
                    self.dispatchEvent("teachTodayNativePdfViewerResult", detail: ["requestId": requestId, "ok": true])
                }
            } catch {
                self.dispatchEvent("teachTodayNativePdfViewerResult", detail: ["requestId": requestId, "ok": false, "error": "The saved PDF could not be opened. Save it again and retry."])
            }
        }
    }

    // Called off the UI thread. Inspect filesystem metadata only.
    private static func historyUsage(_ folders: [URL], day: String) -> [String: Int64] {
        let manager = FileManager.default
        var result = [String: Int64]()
        if let first = folders.first,
           let attributes = try? manager.attributesOfFileSystem(forPath: first.path),
           let free = attributes[.systemFreeSize] as? NSNumber {
            result["free"] = free.int64Value
        }
        do {
            var total: Int64 = 0, today: Int64 = 0, count: Int64 = 0
            for folder in folders {
                let files = try manager.contentsOfDirectory(at: folder,
                    includingPropertiesForKeys: [.fileSizeKey, .isRegularFileKey], options: [.skipsHiddenFiles])
                for file in files where file.pathExtension == "json" {
                    let info = try file.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
                    guard info.isRegularFile == true, let size = info.fileSize else { continue }
                    total += Int64(size)
                    count += 1
                    if file.lastPathComponent.hasPrefix(day) { today += Int64(size) }
                }
            }
            result["total"] = total
            result["dailyBytes"] = today
            result["count"] = count
        } catch { /* A missing folder must not imply zero usage. */ }
        return result
    }

    private static func hasBackupSpace(free: Int64?, bytes: Int) -> Bool {
        guard let free else { return false }
        return free >= Int64(bytes) + 512 * 1024 * 1024
    }

    private static func appendCheckpoint(_ data: Data, to url: URL) throws {
        let manager = FileManager.default
        let folder = url.deletingLastPathComponent()
        try manager.createDirectory(at: folder, withIntermediateDirectories: true)
        // Reserve space for classroom saves. Never prune history automatically.
        let attributes = try manager.attributesOfFileSystem(forPath: folder.path)
        let free = (attributes[.systemFreeSize] as? NSNumber)?.int64Value
        guard hasBackupSpace(free: free, bytes: data.count) else {
            throw free == nil ? BackupError.spaceUnknown : BackupError.lowSpace
        }
        let pending = folder.appendingPathComponent("." + UUID().uuidString + ".pending")
        defer { try? manager.removeItem(at: pending) }
        try data.write(to: pending, options: .withoutOverwriting)
        guard try Data(contentsOf: pending) == data else { throw BackupError.verificationFailed }
        // Same-directory move refuses an existing target, including a racing writer.
        try manager.moveItem(at: pending, to: url)
        guard try Data(contentsOf: url) == data else { throw BackupError.verificationFailed }
    }

    private static func isAllowedBackupName(_ name: String, prefix: String) -> Bool {
        guard name.hasPrefix(prefix), name.hasSuffix(".json"), name.count == prefix.count + 10 + 5 else { return false }
        let datePart = name.dropFirst(prefix.count).dropLast(5)
        return datePart.enumerated().allSatisfy { index, character in
            (index == 4 || index == 7) ? character == "-" : character.isNumber
        }
    }

    private static func isAllowedDocumentName(_ name: String) -> Bool {
        guard name.hasSuffix(".pdf"), name.count <= 180 else { return false }
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: " ._-()"))
        return name.unicodeScalars.allSatisfy { allowed.contains($0) }
    }

    private static func isAllowedDocumentFolderName(_ name: String) -> Bool {
        guard !name.isEmpty, name.count <= 80, name != ".", name != ".." else { return false }
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: " ._-()"))
        return name.unicodeScalars.allSatisfy { allowed.contains($0) }
    }

    private func dispatchBackupResult(_ detail: [String: Any]) {
        dispatchEvent("teachTodayNativeBackupResult", detail: detail)
    }

    private func dispatchEvent(_ name: String, detail: [String: Any]) {
        guard JSONSerialization.isValidJSONObject(detail),
              let data = try? JSONSerialization.data(withJSONObject: detail),
              let json = String(data: data, encoding: .utf8)
        else { return }
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript(
                "window.dispatchEvent(new CustomEvent('\(name)', {detail: \(json)}));"
            )
        }
    }
}

private enum BackupError: LocalizedError {
    case invalidRequest, invalidFileName, invalidPayload, hashMismatch, verificationFailed, lowSpace, spaceUnknown

    var errorDescription: String? {
        switch self {
        case .spaceUnknown: return "Unable to check available iPad space. File backup paused. Check storage and retry."
        case .lowSpace: return "Low iPad space. Free space outside Teach Today before backing up again."
        case .invalidRequest: return "The backup request was incomplete."
        case .invalidFileName: return "The backup file name was not allowed."
        case .invalidPayload: return "The backup did not contain valid Teach Today data."
        case .hashMismatch: return "The backup changed before it reached Files."
        case .verificationFailed: return "The saved Files backup could not be verified."
        }
    }
}

extension TeacherWebViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        errorView.isHidden = true
        progressView.isHidden = true
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        showLoadError(error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        showLoadError(error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        setExternalProjectionMode(.stage, notifyWeb: true)
        loadTeachToday()
    }
}

extension TeacherWebViewController: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              TeachTodayWeb.isTrustedAppURL(message.frameInfo.request.url)
        else { return }

        if message.name == messageName {
            StageCoordinator.shared.receive(message.body)
            return
        }

        if message.name == projectionMessageName,
           let command = message.body as? [String: Any],
           let mode = command["mode"] as? String {
            setExternalProjectionMode(mode == "mirror" ? .mirror : .stage)
            return
        }

        if message.name == backupMessageName,
           let command = message.body as? [String: Any] {
            saveBackup(command)
            return
        }

        if message.name == documentMessageName,
           let command = message.body as? [String: Any] {
            saveDocument(command)
            return
        }

        if message.name == pdfViewerMessageName,
           let command = message.body as? [String: Any] {
            openLessonDocuments(command)
            return
        }

        if message.name == driveMessageName,
           let command = message.body as? [String: Any] {
            authorizeDrive(command)
        }
    }
}

extension TeacherWebViewController: WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        guard frame.isMainFrame,
              TeachTodayWeb.isTrustedAppURL(frame.request.url),
              viewIfLoaded?.window != nil,
              presentedViewController == nil
        else {
            completionHandler(false)
            return
        }

        let alert = UIAlertController(title: "Confirm", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in
            completionHandler(false)
        })
        alert.addAction(UIAlertAction(title: "Continue", style: .default) { _ in
            completionHandler(true)
        })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        guard navigationAction.targetFrame == nil,
              let url = navigationAction.request.url
        else { return nil }

        if url.lastPathComponent == "StudentDisplay.html" {
            return nil
        }

        let popup = PopupWebViewController(configuration: configuration)
        let navigation = UINavigationController(rootViewController: popup)
        navigation.modalPresentationStyle = .fullScreen
        popup.onClose = { [weak self] in self?.popupController = nil }
        popupController = popup
        present(navigation, animated: true)
        return popup.webView
    }
}

extension TeacherWebViewController: QLPreviewControllerDataSource, QLPreviewControllerDelegate {
    func numberOfPreviewItems(in controller: QLPreviewController) -> Int { previewDocumentURLs.count }
    func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { previewDocumentURLs[index] as NSURL }
    func previewController(_ controller: QLPreviewController, editingModeFor previewItem: QLPreviewItem) -> QLPreviewItemEditingMode { .disabled }
    func previewControllerDidDismiss(_ controller: QLPreviewController) { previewDocumentURLs = [] }
}
