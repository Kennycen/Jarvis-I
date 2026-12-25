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

private let FINDER_LISTS: Set<String> = ["AXOutline", "AXList", "AXTable", "AXBrowser", "AXScrollArea", "AXSplitGroup", "AXWindow"]
/// The file an item in the Finder stands for: its own, or that of the row it is in. Never that of a whole list or window,
/// which is the folder being looked at.
private func fileOf(_ e: AXUIElement) -> URL? {
    let file = { (c: AXUIElement) in addressOf(c).flatMap { URL(string: $0) }.flatMap { $0.isFileURL ? $0 : nil } }
    var cur: AXUIElement? = e
    for _ in 0..<5 {
        guard let c = cur, !FINDER_LISTS.contains(axRole(c)) else { break }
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

/// What opening a file does. An alias opens what it points at; one that leads nowhere can't be told.
func opensAt(_ shown: URL?) -> Opens {
    guard var real = shown else { return .unknown }
    if (try? real.resourceValues(forKeys: [.isAliasFileKey]))?.isAliasFile == true {
        guard let to = try? URL(resolvingAliasFileAt: real, options: [.withoutUI, .withoutMounting]) else { return .unknown }
        real = to
    }
    real = real.resolvingSymlinksInPath()
    var folder: ObjCBool = false
    guard FileManager.default.fileExists(atPath: real.path, isDirectory: &folder) else { return .unknown }
    return opensWhat(path: real.path, isFolder: folder.boolValue, isProgram: FileManager.default.isExecutableFile(atPath: real.path))
}
/// The same for an item that is part of a selection: a double click or its menu opens all of that.
func opensTogether(_ file: URL?, selected: [URL]) -> Opens {
    guard let file, selected.contains(file) else { return opensAt(file) }
    let all = selected.map(opensAt)
    return all.contains(.runs) ? .runs : all.contains(.unknown) ? .unknown : .fine
}
/// The files selected in the list that has the keyboard.
private func selectedFiles(_ pid: pid_t) -> [URL] {
    guard let list = focusedEl(AXUIElementCreateApplication(pid)) else { return [] }
    return ((attr(list, kAXSelectedRowsAttribute) ?? attr(list, kAXSelectedChildrenAttribute)) as? [AXUIElement] ?? []).prefix(200).compactMap(fileOf)
}
private func inFinder(_ pid: pid_t) -> Bool { NSRunningApplication(processIdentifier: pid)?.bundleIdentifier == "com.apple.finder" }
private func wontOpen(_ name: String) -> Never {
    out(["ok": false, "error": "Blocked for safety: \"\(qt(name))\" is a script, installer or app that would run, so I won't open it. The user can open it if they trust it.", "done": stepDone])
}
/// Before dropping a file on something in the Finder: dropped on a downloaded app, it starts that app.
func checkDropRuns(_ e: AXUIElement?, _ pid: pid_t) {
    guard inFinder(pid), let file = e.flatMap(fileOf) else { return }
    if opensAt(file) == .runs { wontOpen(file.lastPathComponent) }
}

/// Before a double or right click in the Finder: refuses what would run, and asks when it can't be told. The menu of a right
/// click has "Open" in it, in any language, so a script's menu isn't opened either. Other apps open their own things.
func checkOpens(_ e: AXUIElement?, _ label: String, _ how: ClickHow, _ s: [String: Any], _ pid: pid_t) {
    guard how != .single, inFinder(pid) else { return }
    // The empty space of a folder has a menu of its own, with nothing to open.
    if how == .right, let e, FINDER_LISTS.contains(axRole(e)) { return }
    let file = e.flatMap(fileOf), name = label.isEmpty ? file?.lastPathComponent ?? "this" : label
    switch opensTogether(file, selected: selectedFiles(pid)) {
    case .fine: return
    case .runs:
        if how == .double { wontOpen(name) }
        out(["ok": false, "error": "Blocked for safety: \"\(qt(name))\" is a script, installer or app that would run, and its menu can start it, so I didn't open the menu. To rename it or put it in the Trash, select it with a click and use the keys. Only the user may start it.", "done": stepDone])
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
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("jarvis-opens-\(UUID().uuidString)")
    defer { try? FileManager.default.removeItem(at: dir) }
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let script = dir.appendingPathComponent("Report.command"), paper = dir.appendingPathComponent("Paper.txt"), gone = dir.appendingPathComponent("Gone.command")
    for f in [script, paper, gone] { try? Data("x".utf8).write(to: f) }
    let alias = { (name: String, to: URL) -> URL in
        let at = dir.appendingPathComponent(name)
        if let d = try? to.bookmarkData(options: .suitableForBookmarkFile, includingResourceValuesForKeys: nil, relativeTo: nil) { try? URL.writeBookmarkData(d, to: at) }
        return at
    }
    let toScript = alias("To script", script), toPaper = alias("To paper", paper), toGone = alias("To gone", gone)
    try? FileManager.default.removeItem(at: gone)
    check("a real file is judged by itself, an alias by what it points at", opensAt(script) == .runs && opensAt(paper) == .fine && opensAt(toScript) == .runs && opensAt(toPaper) == .fine)
    check("an alias that leads nowhere can't be told", opensAt(toGone) == .unknown && opensAt(dir.appendingPathComponent("nothing")) == .unknown && opensAt(nil) == .unknown)
    check("a menu or double click opens everything selected with it", opensTogether(paper, selected: [paper, script]) == .runs && opensTogether(paper, selected: [paper]) == .fine)
    check("what is selected elsewhere isn't", opensTogether(paper, selected: [script]) == .fine)
    check("no file to be seen: not sure", opensWhat(path: nil, isFolder: false, isProgram: false) == .unknown)
}
