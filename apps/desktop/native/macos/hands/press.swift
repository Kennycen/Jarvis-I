// Pressing a thing exactly once. An app that is busy opening a window often answers a press with an error although it
// did it; pressing again, or clicking after it, then opened the window twice.
// In Drive the press is a click of the real pointer, which moves there in view. Whether that click would land on the
// thing itself is found out before, so it is either the click or the accessibility press, never one after the other.
import Cocoa

// ---------- once ----------

/// Whether something that was pressed counts as pressed. changed: whether anything in the app changed since, asked only
/// when the answer doesn't tell.
func pressTook(_ r: AXError, changed: () -> Bool) -> Bool {
    switch r {
    case .success, .cannotComplete: return true // cannotComplete: too busy to answer in time
    case .failure: return changed()
    default: return false // it can't be pressed, or isn't there any more
    }
}

/// How long to wait for the answer. The press is done either way; macOS would wait six seconds.
private let PRESS_ANSWER: Float = 1.5

/// Does an accessibility action, once. True: done, so don't try another way.
func doOnce(_ e: AXUIElement, _ action: String = kAXPressAction as String) -> Bool {
    var pid: pid_t = 0
    AXUIElementGetPid(e, &pid)
    let glance = { () -> String in
        let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
        let ids = list.filter { ($0[kCGWindowOwnerPID as String] as? Int32) == pid }.compactMap { $0[kCGWindowNumber as String] as? Int }.sorted()
        return "\(ids)|\(attr(e, kAXValueAttribute).map { "\($0)" } ?? "")|\(attr(e, kAXEnabledAttribute).map { "\($0)" } ?? "gone")"
    }
    let before = glance()
    AXUIElementSetMessagingTimeout(e, PRESS_ANSWER)
    let r = AXUIElementPerformAction(e, action as CFString)
    AXUIElementSetMessagingTimeout(e, 0) // back to the usual
    return pressTook(r) {
        for _ in 0..<20 { if glance() != before { return true }; Thread.sleep(forTimeInterval: 0.05) }
        return false
    }
}

// ---------- the pointer on its way ----------

let GLIDE_STEP = 0.011 // seconds between two moves
/// The pointer's way to a spot: straight, slow at both ends, under half a second however far. Empty: it is there already.
func glidePath(from a: CGPoint, to b: CGPoint) -> [CGPoint] {
    let far = Double(hypot(b.x - a.x, b.y - a.y))
    guard far >= 1 else { return [] }
    let n = max(2, Int(min(0.45, 0.1 + far / 3500) / GLIDE_STEP))
    return (1...n).map { i in
        if i == n { return b }
        let t = Double(i) / Double(n), k = t * t * (3 - 2 * t)
        return CGPoint(x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k)
    }
}

/// Drive: moves the real pointer to a spot so the user can follow it. Only moves, never presses. Leaves the pointer alone
/// the moment the user takes it, and off spots Private mode keeps out. With Reduce motion on it goes there at once.
func glide(to p: CGPoint) {
    guard !BG, UserWatch.idle() >= 1, let from = CGEvent(source: nil)?.location, !offLimits(p) else { return }
    let way = glidePath(from: from, to: p)
    for q in NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? way.suffix(1) : way[...] {
        if UserWatch.idle() < 1 { return }
        moveTo(q)
        Thread.sleep(forTimeInterval: GLIDE_STEP)
    }
}

// ---------- a real click on the thing itself ----------

private let PRESSABLE: Set<String> = ["AXButton", "AXLink", "AXMenuItem", "AXMenuButton", "AXPopUpButton", "AXTab", "AXCheckBox", "AXRadioButton", "AXTextField", "AXTextArea", "AXSearchField", "AXComboBox", "AXDisclosureTriangle", "AXIncrementor", "AXSlider"]

/// Something at the spot: which thing it is, and whether a click on it does something of its own.
struct SpotEl { let id: Int; let presses: Bool }
/// Whether a click lands on the target. up: what is at the spot, then what is round it, outwards. within: the buttons the
/// target is the words or picture of. Another button in between would take the click.
func landsOn(_ target: Int, up: [SpotEl], within: [Int]) -> Bool {
    for s in up {
        if s.id == target || within.contains(s.id) { return true }
        if s.presses { return false }
    }
    return false
}

/// What a click at this spot would reach in the plan's app, then what is round it. Empty: something else is on top.
private func under(_ p: CGPoint, _ w: Win) -> [AXUIElement] {
    var hit: AXUIElement?, pid: pid_t = 0
    let found = AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(p.x), Float(p.y), &hit) == .success
    if let h = hit, found { AXUIElementGetPid(h, &pid) }
    if pid != w.pid {
        // Jarvis's own overlay lets clicks through: look below it. Anything else is really in the way.
        guard !found || isJarvis(pid), topWindow(at: p)?.pid == w.pid,
              AXUIElementCopyElementAtPosition(AXUIElementCreateApplication(w.pid), Float(p.x), Float(p.y), &hit) == .success else { return [] }
    }
    var out: [AXUIElement] = [], cur = hit
    while let c = cur, out.count < 10 { out.append(c); cur = attr(c, kAXParentAttribute).map { $0 as! AXUIElement } }
    return out
}

/// Drive: goes to the thing and clicks it with the real pointer. False: nothing was pressed, because the click would land on
/// something else (it is covered, or scrolled away), or this isn't Drive.
func realPress(_ e: AXUIElement) -> Bool {
    guard !BG, let w = bgWin, let f = frame(e), f.width > 1, f.height > 1 else { return false }
    let p = CGPoint(x: f.midX, y: f.midY)
    var within: [AXUIElement] = [], up = attr(e, kAXParentAttribute).map { $0 as! AXUIElement }
    for _ in 0..<3 { guard let c = up else { break }; if PRESSABLE.contains(axRole(c)) { within.append(c) }; up = attr(c, kAXParentAttribute).map { $0 as! AXUIElement } }
    glide(to: p)
    for _ in 0..<4 { // Chromium answers late: the first answer can be about the spot before
        let there = under(p, w).enumerated().map { i, c in
            SpotEl(id: CFEqual(c, e) ? -1 : within.firstIndex { CFEqual($0, c) }.map { -2 - $0 } ?? i, presses: PRESSABLE.contains(axRole(c)))
        }
        if landsOn(-1, up: there, within: within.indices.map { -2 - $0 }) { click(p); return true }
        Thread.sleep(forTimeInterval: 0.08)
    }
    return false
}

/// Presses a thing once: with the real pointer in Drive when it can be reached, else through accessibility.
func pressOnce(_ e: AXUIElement) -> Bool { realPress(e) || doOnce(e) }
