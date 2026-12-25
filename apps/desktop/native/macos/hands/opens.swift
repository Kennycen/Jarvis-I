// Whether a double click in the Finder would start a program. The open tool refuses scripts, installers and apps from
// outside Applications (checkOpen in agent/src/safety/safety.mjs); a double click must not be the way round that.
import Cocoa

enum Opens { case fine, runs, unknown }
/// Where installed apps live: opening one there just starts it. The last is where macOS keeps Safari.
private let APP_FOLDERS = ["/Applications/", "/System/Applications/", "/System/Library/CoreServices/", "/System/Cryptexes/App/System/Applications/"]
/// What opening this does. path: nil when no file could be told. isProgram: the file is marked as one that can run.
func opensWhat(path: String?, isFolder: Bool, isProgram: Bool) -> Opens {
    guard let path else { return .unknown }
    let file = URL(fileURLWithPath: path).standardizedFileURL, ending = file.pathExtension.lowercased()
    if ending == "app", APP_FOLDERS.contains(where: { file.path.hasPrefix($0) }) { return .fine }
    if RUNS_WHEN_OPENED.contains(ending) { return .runs }
    return isProgram && !isFolder ? .runs : .fine
}

/// The file an item in the Finder stands for: its own, or that of the row it is in. Never that of a whole list or window,
/// which is the folder being looked at.
private func fileOf(_ e: AXUIElement) -> URL? {
    let file = { (c: AXUIElement) in addressOf(c).flatMap { URL(string: $0) }.flatMap { $0.isFileURL ? $0 : nil } }
    var cur: AXUIElement? = e
    for _ in 0..<5 {
        guard let c = cur, !["AXOutline", "AXList", "AXTable", "AXBrowser", "AXScrollArea", "AXSplitGroup", "AXWindow"].contains(axRole(c)) else { break }
        if let f = file(c) { return f }
        cur = attr(c, kAXParentAttribute).map { $0 as! AXUIElement }
    }
    guard ["AXRow", "AXCell"].contains(axRole(e)) else { return nil }
    var queue = [e], at = 0
    while at < queue.count, at < 30 {
        if let f = file(queue[at]) { return f }
        queue.append(contentsOf: (attr(queue[at], kAXChildrenAttribute) as? [AXUIElement]) ?? []); at += 1
    }
    return nil
}

/// What opening the item at an element does, and its file's name. An alias opens what it points at.
private func opening(_ e: AXUIElement?) -> (what: Opens, name: String?) {
    let shown = e.flatMap(fileOf), real = shown.map { ((try? URL(resolvingAliasFileAt: $0, options: [.withoutUI, .withoutMounting])) ?? $0).resolvingSymlinksInPath() }
    var folder: ObjCBool = false
    guard let real, FileManager.default.fileExists(atPath: real.path, isDirectory: &folder) else { return (.unknown, shown?.lastPathComponent) }
    return (opensWhat(path: real.path, isFolder: folder.boolValue, isProgram: FileManager.default.isExecutableFile(atPath: real.path)), shown?.lastPathComponent)
}
private func inFinder(_ pid: pid_t) -> Bool { NSRunningApplication(processIdentifier: pid)?.bundleIdentifier == "com.apple.finder" }
private func wontOpen(_ name: String) -> Never {
    out(["ok": false, "error": "Blocked for safety: \"\(qt(name))\" is a script, installer or app that would run, so I won't open it. The user can open it if they trust it.", "done": stepDone])
}
/// Before dropping a file on something in the Finder: dropped on a downloaded app, it starts that app.
func checkDropRuns(_ e: AXUIElement?, _ pid: pid_t) {
    guard inFinder(pid) else { return }
    let it = opening(e)
    if it.what == .runs { wontOpen(it.name ?? "this") }
}

/// Before a double click in the Finder: refuses what would run, and asks when it can't be told. Other apps open their own things.
func checkOpens(_ e: AXUIElement?, _ label: String, _ s: [String: Any], _ pid: pid_t) {
    guard inFinder(pid) else { return }
    let it = opening(e), name = label.isEmpty ? it.name ?? "this" : label
    switch it.what {
    case .fine: return
    case .runs: wontOpen(name)
    case .unknown:
        guard !saidYes(s, kind: "run", label: name) else { return }
        askFirst(kind: "run", label: name, at: e, "Stopped before opening \"\(qt(name))\": it may be a program, and the user hasn't said yes to that. Tell them, and let them open it themselves.")
    }
}

func opensChecks(_ check: (String, Bool) -> Void) {
    check("a document or folder opens", opensWhat(path: "/Users/a/notes.pdf", isFolder: false, isProgram: false) == .fine && opensWhat(path: "/Users/a/Taxes", isFolder: true, isProgram: true) == .fine)
    check("a script, an installer and a downloaded app would run", ["/Users/a/x.command", "/Users/a/x.PKG", "/Users/a/Downloads/x.app"].allSatisfy { opensWhat(path: $0, isFolder: $0.hasSuffix("app"), isProgram: false) == .runs })
    check("so would a program without an ending", opensWhat(path: "/Users/a/tool", isFolder: false, isProgram: true) == .runs)
    check("an installed app just starts", opensWhat(path: "/Applications/Notes.app", isFolder: true, isProgram: false) == .fine && opensWhat(path: "/System/Applications/Mail.app", isFolder: true, isProgram: false) == .fine)
    check("a script put among the apps still runs", opensWhat(path: "/Applications/x.command", isFolder: false, isProgram: true) == .runs && opensWhat(path: "/Applications/../Users/a/x.app", isFolder: true, isProgram: false) == .runs)
    check("no file to be seen: not sure", opensWhat(path: nil, isFolder: false, isProgram: false) == .unknown)
}
