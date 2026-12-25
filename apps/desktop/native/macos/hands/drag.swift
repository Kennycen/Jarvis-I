// Dragging one thing onto another in the same window with the real pointer: its path, its events, and taking it back.
// Nothing is ever dropped halfway: when the user takes the mouse or presses Stop, the thing goes back to where it was.
import Cocoa

/// The way of a drag: straight, slow at both ends, with enough moves that an app sees a drag and not a click.
func dragPath(from a: CGPoint, to b: CGPoint) -> [CGPoint] {
    let far = Double(hypot(b.x - a.x, b.y - a.y))
    let n = max(12, Int(min(0.8, 0.25 + far / 2000) / GLIDE_STEP))
    return (1...n).map { i -> CGPoint in
        if i == n { return b }
        let t = Double(i) / Double(n), k = t * t * (3 - 2 * t)
        return CGPoint(x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k)
    }
}

/// What dropping something here would do that needs a yes: "delete" for a Trash, else as pressing it.
func dropRisk(_ label: String) -> String? { isBin(label) ? "delete" : riskyWord(label) }

/// The names of what is at a spot, inside out, for a drop given as a place on the screen.
func namesAt(_ pid: pid_t, _ p: CGPoint) -> [String] {
    chainAt(pid, p).flatMap { e -> [String] in
        let inside = ["AXRow", "AXCell"].contains(axRole(e)) ? ((attr(e, kAXChildrenAttribute) as? [AXUIElement]) ?? []).prefix(8).compactMap { str($0, kAXValueAttribute) ?? str($0, kAXTitleAttribute) } : []
        return [str(e, kAXTitleAttribute), str(e, kAXDescriptionAttribute), str(e, kAXValueAttribute)].compactMap { $0 } + inside
    }.filter { !$0.isEmpty }
}

enum DragEnd { case dropped, putBack, notStarted }
/// Drags with the real pointer; call it inside withRealCursor. putBack: the user took the mouse on the way, so the thing is
/// where it was. notStarted: nothing was pressed (wrongFront or userBusy says why).
func drag(from a: CGPoint, to b: CGPoint) -> DragEnd {
    let post = { (t: CGEventType, p: CGPoint) in
        let e = CGEvent(mouseEventSource: src, mouseType: t, mouseCursorPosition: p, mouseButton: .left)
        e?.flags = []
        if t == .leftMouseDown || t == .leftMouseUp { e?.setIntegerValueField(.mouseEventClickState, value: 1) }
        e?.post(tap: .cghidEventTap)
    }
    glide(to: a)
    guard mayPost() else { return .notStarted }
    if offLimits(a) || offLimits(b) { wrongFront = OFF_LIMITS; return .notStarted }
    // Never to the Dock, the desktop or another app, and not onto something that lies over the window.
    if let w = bgWin, topWindow(at: a)?.pid != w.pid || topWindow(at: b)?.pid != w.pid { wrongFront = ONE_WINDOW; return .notStarted }
    post(.mouseMoved, a)
    Thread.sleep(forTimeInterval: 0.04)
    heldButton = .left; heldDrag = true; heldMouse = a
    post(.leftMouseDown, a)
    Thread.sleep(forTimeInterval: 0.15)
    var at = a
    let back = {
        for q in dragPath(from: at, to: a) { post(.leftMouseDragged, q); Thread.sleep(forTimeInterval: GLIDE_STEP) }
        Thread.sleep(forTimeInterval: 0.1)
        post(.leftMouseUp, a)
        heldMouse = nil; heldDrag = false
    }
    // Stop let go of it already (letGo, on another thread) and is ending the helper: no move or drop after that.
    let stopped = { () -> DragEnd in Thread.sleep(forTimeInterval: 1); return .notStarted }
    for q in dragPath(from: a, to: b) {
        if UserWatch.idle() < 1 { back(); return .putBack }
        guard heldDrag else { return stopped() }
        post(.leftMouseDragged, q); at = q
        Thread.sleep(forTimeInterval: GLIDE_STEP)
    }
    Thread.sleep(forTimeInterval: 0.2) // the app shows where it would land
    if UserWatch.idle() < 1 { back(); return .putBack }
    if let w = bgWin, topWindow(at: b)?.pid != w.pid { back(); wrongFront = "something came over that spot during the drag, so it was put back."; return .notStarted }
    guard heldDrag else { return stopped() }
    post(.leftMouseUp, b)
    heldMouse = nil; heldDrag = false
    return .dropped
}
let ONE_WINDOW = "I only drag inside one window, so nothing was dragged."

func dragChecks(_ check: (String, Bool) -> Void) {
    let way = dragPath(from: .zero, to: CGPoint(x: 300, y: 0))
    check("a drag ends exactly on the spot", way.last == CGPoint(x: 300, y: 0))
    check("even a short one has enough moves for the app to notice", dragPath(from: .zero, to: CGPoint(x: 12, y: 0)).count >= 10)
    check("it never goes past the spot", way.allSatisfy { $0.x >= 0 && $0.x <= 300 && $0.y == 0 })
    check("dropping on the Trash is deleting", dropRisk("Trash") == "delete" && dropRisk("Papierkorb") == "delete" && dropRisk("Done") == nil)
    check("dropping on a risky button is pressing it", dropRisk("Send to all") == "send")
}
