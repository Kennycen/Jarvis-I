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

/// putBack: the user took the mouse on the way, so the thing is where it was. covered: put back as well, because something
/// came over the spot. notStarted: nothing was dropped (wrongFront or userBusy says why, or Stop ended it).
enum DragEnd { case dropped, putBack, covered, notStarted }
/// The events of a drag along `way`, with everything it needs from outside handed in, so the self-test can play it.
/// user: they have the mouse. held: false once Stop let go of it (letGo, on another thread): nothing is posted after that.
func runDrag(from a: CGPoint, way: [CGPoint], post: (CGEventType, CGPoint) -> Void, wait: (Double) -> Void, user: () -> Bool, held: () -> Bool, covered: () -> Bool) -> DragEnd {
    guard let b = way.last, held() else { return .notStarted }
    post(.leftMouseDown, a)
    wait(0.15)
    // At once, not slowly: until it is let go at the start, a click of theirs would drop it on the way.
    func back(_ why: DragEnd) -> DragEnd {
        for t in [CGEventType.leftMouseDragged, .leftMouseDragged, .leftMouseUp] {
            guard held() else { return .notStarted }
            post(t, a)
            wait(0.03)
        }
        return why
    }
    for q in way {
        if user() { return back(.putBack) }
        guard held() else { return .notStarted }
        post(.leftMouseDragged, q)
        wait(GLIDE_STEP)
    }
    wait(0.2) // the app shows where it would land
    if user() { return back(.putBack) }
    if covered() { return back(.covered) }
    guard held() else { return .notStarted }
    post(.leftMouseUp, b)
    return .dropped
}

/// Drags with the real pointer; call it inside withRealCursor.
func drag(from a: CGPoint, to b: CGPoint) -> DragEnd {
    if UserWatch.blind { wrongFront = "macOS doesn't let me notice when the user takes the mouse, so nothing was dragged. Switching Jarvis off and on again under System Settings, Privacy & Security, Accessibility helps."; return .notStarted }
    glide(to: a)
    guard mayPost() else { return .notStarted }
    if offLimits(a) || offLimits(b) { wrongFront = OFF_LIMITS; return .notStarted }
    // Never to the Dock, the desktop, another app or another window of this one.
    guard let w = bgWin, let top = topWindow(at: a), top.pid == w.pid, topWindow(at: b)?.id == top.id else { wrongFront = ONE_WINDOW; return .notStarted }
    let post = { (t: CGEventType, p: CGPoint) in
        let e = CGEvent(mouseEventSource: src, mouseType: t, mouseCursorPosition: p, mouseButton: .left)
        e?.flags = []
        if t == .leftMouseDown || t == .leftMouseUp { e?.setIntegerValueField(.mouseEventClickState, value: 1) }
        e?.post(tap: .cghidEventTap)
    }
    post(.mouseMoved, a)
    Thread.sleep(forTimeInterval: 0.04)
    heldButton = .left; heldMouse = a; heldDrag = true
    let end = runDrag(from: a, way: dragPath(from: a, to: b), post: post, wait: { Thread.sleep(forTimeInterval: $0) },
                      user: { UserWatch.idle() < 1 }, held: { heldDrag }, covered: { topWindow(at: b)?.id != top.id })
    if !heldDrag { Thread.sleep(forTimeInterval: 1); return .notStarted } // Stop is putting it back and ends the helper
    heldMouse = nil; heldDrag = false
    if end == .covered { wrongFront = "something came over that spot during the drag, so it was put back." }
    return end
}
let ONE_WINDOW = "I only drag inside one window, so nothing was dragged."

func dragChecks(_ check: (String, Bool) -> Void) {
    let way = dragPath(from: .zero, to: CGPoint(x: 300, y: 0))
    check("a drag ends exactly on the spot", way.last == CGPoint(x: 300, y: 0))
    check("even a short one has enough moves for the app to notice", dragPath(from: .zero, to: CGPoint(x: 12, y: 0)).count >= 10)
    check("it never goes past the spot", way.allSatisfy { $0.x >= 0 && $0.x <= 300 && $0.y == 0 })
    check("dropping on the Trash is deleting", dropRisk("Trash") == "delete" && dropRisk("Papierkorb") == "delete" && dropRisk("Done") == nil)
    // A drag with made-up hands: what is pressed where, when all goes well, the user takes the mouse, or Stop lets go.
    let a = CGPoint(x: 0, y: 0), b = CGPoint(x: 300, y: 0)
    func play(user: Int = .max, stop: Int = .max, covered: Bool = false) -> (end: DragEnd, seen: [(CGEventType, CGPoint)]) {
        var seen: [(CGEventType, CGPoint)] = [], asked = 0
        let end = runDrag(from: a, way: way, post: { seen.append(($0, $1)) }, wait: { _ in }, user: { asked += 1; return asked >= user }, held: { seen.count < stop }, covered: { covered })
        return (end, seen)
    }
    let fine = play(), taken = play(user: 5), stopped = play(stop: 6), over = play(covered: true), late = play(user: 5, stop: 7)
    check("a drag presses at the start and lets go on the spot", fine.end == .dropped && fine.seen.first! == (.leftMouseDown, a) && fine.seen.last! == (.leftMouseUp, b))
    check("the user takes the mouse: at once back to the start, and let go there", taken.end == .putBack && taken.seen.last! == (.leftMouseUp, a) && taken.seen.count <= 8)
    check("something lies over the spot by then: back as well", over.end == .covered && over.seen.last! == (.leftMouseUp, a) && !over.seen.contains { $0 == (.leftMouseUp, b) })
    check("Stop let go of it: nothing is pressed or moved after that", stopped.end == .notStarted && stopped.seen.count == 6 && !stopped.seen.contains { $0.0 == .leftMouseUp })
    check("also when Stop comes on the way back", late.seen.count == 7 && !late.seen.contains { $0.0 == .leftMouseUp })
    check("Stop before the press: no press", play(stop: 0).seen.isEmpty)
    check("dropping on a risky button is pressing it", dropRisk("Send to all") == "send")
}
