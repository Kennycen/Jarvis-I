// Whether the last press of a plan did anything that can be read in the window, so the agent knows when to look before it
// says "done" (core/donecheck.mjs). Only true or false goes back, never what was on the screen.
import Cocoa

/// All that can be read in a window at one moment.
struct WindowLook: Equatable { let win: Int, title: String, controls: [String], texts: [String] }

/// A control as one line: all that is known of it but its number, and the focus. A button that was pressed gets the focus,
/// and that alone is no result.
func controlLine(_ info: [String: Any]) -> String {
    info.filter { $0.key != "id" && $0.key != "focused" }.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: "|")
}

/// The last step that isn't a wait, when it is one that presses something: after typing or scrolling there is nothing to tell.
func lastPress(_ steps: [[String: Any]]) -> Int? {
    guard let i = steps.lastIndex(where: { !["wait", "wait_for"].contains($0["do"] as? String ?? "") }) else { return nil }
    switch steps[i]["do"] as? String ?? "" {
    case "click", "click_text", "click_at", "press_button", "drag": return i
    case "key": return ["return", "enter", "space", "spacebar"].contains((steps[i]["key"] as? String ?? "").lowercased().trimmingCharacters(in: .whitespaces)) ? i : nil
    default: return nil
    }
}

/// Whether a press changed the window. nil: it can't be told. inField: it put the cursor in a text field, which is a result
/// with nothing to read.
func didChange(_ before: WindowLook?, _ after: WindowLook, inField: Bool) -> Bool? {
    guard let before else { return nil }
    if before != after { return true }
    return inField || after.texts.isEmpty ? nil : false
}

/// What a press can do outside the window's own words: another window, menu or app came up, or something else is selected.
struct Around { let windows: Set<Int>, front: pid_t?, picked: String, typing: String, focus: AXUIElement? }
func lookAround(_ app: AXUIElement) -> Around {
    let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
    let ids = list.compactMap { w -> Int? in (w[kCGWindowOwnerPID as String] as? Int32).map(isJarvis) == false ? w[kCGWindowNumber as String] as? Int : nil }
    let focus = focusedEl(app)
    let rows = focus.flatMap { (attr($0, kAXSelectedRowsAttribute) ?? attr($0, kAXSelectedChildrenAttribute)) as? [AXUIElement] } ?? []
    return Around(windows: Set(ids), front: NSWorkspace.shared.frontmostApplication?.processIdentifier,
                  picked: rows.prefix(50).map { "\(frame($0) ?? .zero)" }.joined(separator: ";"),
                  typing: focus.map { "\(attr($0, kAXNumberOfCharactersAttribute) as? Int ?? -1)|\(attr($0, kAXSelectedTextRangeAttribute).map { "\($0)" } ?? "")" } ?? "", focus: focus)
}
/// Whether anything around the window differs. Only something newly selected counts: the focus going elsewhere is no result.
func aroundChanged(_ a: Around, _ b: Around, borrowed: Bool) -> Bool {
    let sameFocus = a.focus == nil && b.focus == nil || (a.focus.flatMap { x in b.focus.map { CFEqual(x, $0) } } ?? false)
    return (sameFocus && a.typing != b.typing) || a.windows != b.windows || (!borrowed && a.front != b.front) || (!b.picked.isEmpty && a.picked != b.picked)
}

/// Whether it changes after all: a page that waits for its server shows nothing for a while. look: whether it has by now.
func changedLater(within: Double, every: Double, wait: (Double) -> Void = { Thread.sleep(forTimeInterval: $0) }, _ look: () -> Bool) -> Bool {
    for _ in 0..<Int(within / every) { wait(every); if look() { return true } }
    return false
}
/// Whether a click went into the text field that has the cursor: a result with nothing to read, also when it was there before.
func clickedInto(_ field: CGRect?, editable: Bool, at p: CGPoint?) -> Bool { editable && (p.map { field?.contains($0) ?? false } ?? false) }

func changedChecks(_ check: (String, Bool) -> Void) {
    let a = WindowLook(win: 1, title: "Inbox", controls: ["AXButton|Send"], texts: ["Hello"]), b = WindowLook(win: 1, title: "Inbox", controls: ["AXButton|Send"], texts: ["Sent"])
    let other = WindowLook(win: 2, title: "Inbox", controls: a.controls, texts: a.texts), blank = WindowLook(win: 1, title: "", controls: [], texts: [])
    check("the same window: nothing changed", didChange(a, a, inField: false) == false)
    check("other words, or another window: changed", didChange(a, b, inField: false) == true && didChange(a, other, inField: false) == true)
    check("a click into a text field changes nothing to read", didChange(a, a, inField: true) == nil)
    check("a page that shares no words can't be judged", didChange(blank, blank, inField: false) == nil)
    check("no look before: not known", didChange(nil, a, inField: false) == nil)
    check("the last press counts, waits don't", lastPress([["do": "fill"], ["do": "click_text"], ["do": "wait"]]) == 1 && lastPress([["do": "click"], ["do": "type"]]) == nil && lastPress([]) == nil)
    check("Return is a press, Cmd+C isn't", lastPress([["do": "key", "key": "return"]]) == 0 && lastPress([["do": "key", "key": "cmd+c"]]) == nil)
    let still = Around(windows: [1], front: 1, picked: "", typing: "90|90,0", focus: nil), more = Around(windows: [1], front: 1, picked: "", typing: "91|91,0", focus: nil)
    check("a new line at the end of a long note is a change", aroundChanged(still, more, borrowed: false) && !aroundChanged(still, still, borrowed: false))
    var looks = 0
    check("a slow page gets a second look before it counts as nothing", changedLater(within: 1.5, every: 0.25, wait: { _ in }) { looks += 1; return looks == 3 } && looks == 3)
    looks = 0
    check("but not without end", !changedLater(within: 1.5, every: 0.25, wait: { _ in }) { looks += 1; return false } && looks == 6)
    let field = CGRect(x: 0, y: 0, width: 200, height: 30)
    check("a click in the field that has the cursor already is no doubt", clickedInto(field, editable: true, at: CGPoint(x: 50, y: 10)) && !clickedInto(field, editable: false, at: CGPoint(x: 50, y: 10)) && !clickedInto(field, editable: true, at: CGPoint(x: 500, y: 10)) && !clickedInto(field, editable: true, at: nil))
    check("a control is all of it but its number and the focus", controlLine(["id": 3, "role": "button", "label": "Send", "focused": true]) == controlLine(["id": 4, "role": "button", "label": "Send"])
        && controlLine(["role": "checkbox", "label": "A", "value": "0"]) != controlLine(["role": "checkbox", "label": "A", "value": "1"]))
}
