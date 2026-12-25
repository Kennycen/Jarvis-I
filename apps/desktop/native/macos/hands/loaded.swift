// Whether the page that was just opened is there (`page-ready`), so the first click has something to land on. It only looks:
// nothing comes to the front, and no words or titles go back.
import Cocoa

/// One look at a page: its address, whether it says it has loaded, and what is on it (roles and labels).
struct PageLook: Equatable { let url: String; let loaded: Bool; let sig: String }

/// The same page, however its address is written: "http://www.A.com/#top" is "https://a.com".
private func plainAddress(_ s: String) -> String {
    var t = s.split(separator: "#", maxSplits: 1).first.map(String.init) ?? ""
    t = t.replacingOccurrences(of: "^https?://(www\\.)?", with: "", options: [.regularExpression, .caseInsensitive])
    while t.hasSuffix("/") { t.removeLast() }
    let host = t.prefix { $0 != "/" && $0 != "?" }
    return host.lowercased() + t.dropFirst(host.count)
}
/// Loaded, the same in two looks, and not a page that was open already, unless that is the one asked for, or it stays
/// (still: for how many seconds it has): "gmail.com" can lead to the inbox that was in front.
func pageIsReady(_ last: PageLook?, _ now: PageLook, asked: String, before: [String], still: Double = 0) -> Bool {
    guard now.loaded, now == last, now.url.lowercased().hasPrefix("http") else { return false }
    return plainAddress(now.url) == plainAddress(asked) || !before.contains(now.url) || still >= 2
}
/// Whether a plan gets the window's contents back: something was clicked, filled in or scrolled, or it waited to see.
func showsAfter(_ dos: [String]) -> Bool {
    dos.contains { ["drag", "click", "click_text", "press_button", "key", "click_at", "fill", "choose", "scroll", "set", "wait", "wait_for"].contains($0) }
}

/// The web page in a window, if there is one near its top.
func webArea(_ win: AXUIElement) -> AXUIElement? {
    var queue: [AXUIElement] = [win], seen = 0
    while !queue.isEmpty, seen < 400 {
        let el = queue.removeFirst(); seen += 1
        if axRole(el) == "AXWebArea", addressOf(el) != nil { return el }
        if let kids = attr(el, kAXChildrenAttribute) as? [AXUIElement] { queue.append(contentsOf: kids.prefix(40)) }
    }
    return nil
}
func addressOf(_ el: AXUIElement) -> String? { (attr(el, "AXURL") as? URL)?.absoluteString ?? str(el, "AXURL") }

/// page-ready {}: the addresses of the pages in front in each browser window, so a new one can be told from them.
/// page-ready { url, app?, before, seconds }: waits until the page is there. unknown: this can't be told here.
func pageReady(_ q: [String: Any]) -> [String: Any] {
    // Without permission, or for an app they hid, it isn't worth an error: the link did open.
    guard AXIsProcessTrusted() else { return ["ok": true, "state": "unknown", "pages": [String]()] }
    let mayLook = { (pid: pid_t) in !Vaults.isHidden(NSRunningApplication(processIdentifier: pid)?.bundleIdentifier) && !Shot.isOff(pid) }
    guard let url = q["url"] as? String, let link = URL(string: url) else {
        let wins = windows().filter { BROWSERS.contains($0.app) && mayLook($0.pid) }.prefix(6)
        return ["ok": true, "pages": wins.compactMap { w in axWindow(axApp(w), w).flatMap(webArea).flatMap(addressOf) }]
    }
    let before = q["before"] as? [String] ?? [], end = Date().addingTimeInterval(min(10, q["seconds"] as? Double ?? 8))
    // No app named: the one macOS opens this link in.
    let bundle = NSWorkspace.shared.urlForApplication(toOpen: link).flatMap { Bundle(url: $0)?.bundleIdentifier }
    let isIt = { (w: Win) in (q["app"] as? String).map { appMatches(w.app, $0) } ?? (NSRunningApplication(processIdentifier: w.pid)?.bundleIdentifier == bundle) }
    var state = "none", last: PageLook?, since = Date()
    while Date() < end {
        if let w = mainWindow(windows().filter(isIt)) {
            guard mayLook(w.pid) else { return ["ok": true, "state": "unknown"] }
            let app = axApp(w)
            if let area = axWindow(app, w).flatMap(webArea) {
                state = "loading"
                let sig = walk(app, w).map { "\($0.1["role"] ?? "")|\($0.1["label"] ?? "")" }.joined(separator: ";")
                let now = PageLook(url: addressOf(area) ?? "", loaded: (attr(area, "AXLoaded") as? Bool) ?? true, sig: sig)
                if now != last { since = Date() }
                if pageIsReady(last, now, asked: url, before: before, still: Date().timeIntervalSince(since)) { return ["ok": true, "state": "loaded"] }
                last = now
            } else if state == "none" { state = BROWSERS.contains(w.app) ? "loading" : "unknown" }
        }
        Thread.sleep(forTimeInterval: 0.3)
    }
    return ["ok": true, "state": state]
}

func loadedChecks(_ check: (String, Bool) -> Void) {
    let a = PageLook(url: "https://a.com/", loaded: true, sig: "1"), b = PageLook(url: "https://b.com/", loaded: true, sig: "2"), old = ["https://a.com/"]
    check("the page from before isn't the new one", !pageIsReady(a, a, asked: "https://b.com", before: old))
    check("unless it stays: a link can lead back to a page that was open", pageIsReady(a, a, asked: "https://b.com", before: old, still: 2) && !pageIsReady(a, a, asked: "https://b.com", before: old, still: 1))
    check("a page that holds still is ready", pageIsReady(b, b, asked: "https://b.com", before: old))
    check("so is one it sent us on to", pageIsReady(b, b, asked: "https://short.link/x", before: old))
    check("the same address opened again doesn't wait for a new one", pageIsReady(a, a, asked: "https://a.com", before: old))
    check("however it is written", pageIsReady(a, a, asked: "http://www.A.com/#top", before: old))
    check("one look isn't enough", !pageIsReady(nil, b, asked: b.url, before: []))
    check("a page still changing isn't", !pageIsReady(PageLook(url: b.url, loaded: true, sig: "1"), b, asked: b.url, before: []))
    check("nor one still loading", !pageIsReady(PageLook(url: b.url, loaded: false, sig: "2"), PageLook(url: b.url, loaded: false, sig: "2"), asked: b.url, before: []))
    let blank = PageLook(url: "about:blank", loaded: true, sig: "")
    check("nor the empty tab it opens in", !pageIsReady(blank, blank, asked: b.url, before: old))
    check("a plan that only waits shows the window", showsAfter(["wait"]) && showsAfter(["wait_for"]) && showsAfter(["click"]) && !showsAfter(["type"]))
    check("a drag shows the window afterwards", showsAfter(["drag"]) && reactWaits(["drag", "wait"]) == [1])
}
