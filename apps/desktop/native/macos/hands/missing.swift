// Why click_text didn't find its words (`why-missing <target> <words>`): behind a popup, only part of longer words, or a
// page that shares nothing. The agent words the answer (core/misshint.mjs).
import Cocoa

/// covered: a hit click_text could have taken, had no popup been over it. longer: texts on screen that hold the words only
/// inside other words ("New Grad Software Eng" in "… Engineer"), five at most.
func whyMissing(_ hits: [(rank: TextRank, frame: CGRect, el: String)], dialogs: [CGRect]) -> (covered: Bool, longer: [String]) {
    let open = rankTextHits(hits, dialogs: dialogs)
    let covered = open.count < hits.count && rankTextHits(hits.filter { $0.rank.score < 2 }, dialogs: dialogs).count < hits.filter { $0.rank.score < 2 }.count
    var longer: [String] = []
    for t in rankTextHits(hits.filter { $0.rank.score == 2 }, dialogs: dialogs) where longer.count < 5 && !longer.contains(t) { longer.append(t) }
    return (covered, longer)
}

/// How an open dialog lies over a hit. beside: the hit is elsewhere. under: its middle lies in the dialog's box, or the dialog
/// says it blocks the page. sheet: a Mac sheet or dialog, which blocks the whole window.
enum Over { case no, beside, under, sheet }
func overOf(_ inDialog: Bool, _ f: CGRect, dialogs: [CGRect], sheets: [CGRect]) -> Over {
    let mid = CGPoint(x: f.midX, y: f.midY)
    if inDialog || dialogs.isEmpty { return .no }
    return sheets.contains { $0.contains(mid) } ? .sheet : dialogs.contains { $0.contains(mid) } ? .under : .beside
}
/// seen: what the app says is at that spot (whatIsThere). A web dialog's own menu often hangs outside the dialog but over it,
/// so a hit under one is taken when it is really there.
func mayPress(_ o: Over, seen: Bool?) -> Bool { o == .no || (o == .beside && seen != false) || (o == .under && seen == true) }
func saysBehind(_ o: Over, seen: Bool?) -> Bool { o == .sheet || (o != .no && seen == false) }
/// The hits that can be clicked, best first, only as many as fit the words as well as the first; and whether a better one was
/// behind a popup. Looking takes up to 0.7 s for one that is covered, so it stops after five of those.
func frontHits(_ hits: [TextHit], _ pid: pid_t) -> (hits: [TextHit], behind: Bool) {
    var out: [TextHit] = [], behind = false, misses = 0
    for h in hits {
        if misses == 5 { break }
        if let a = out.first, !sameRank(a.rank, h.rank) { break }
        let seen = h.over == .beside || h.over == .under ? whatIsThere(h.el, pid) : nil
        if mayPress(h.over, seen: seen) { out.append(h) } else { misses += h.over == .sheet ? 0 : 1; behind = behind || saysBehind(h.over, seen: seen) }
    }
    return (out, behind)
}
/// From looks at a few spots of a thing: true when it is at one of them, false when something else is there every time, nil
/// when no spot could be told.
func seenAt(_ looks: [Bool?]) -> Bool? { looks.contains(true) ? true : looks.contains(false) ? false : nil }
/// Whether a thing is really at its place, or something lies over it, asked of the app itself. Chrome doesn't always say that
/// a dialog blocks the page, and pressing through accessibility reaches a button no mouse could. Only asked while a dialog is
/// open: a link over two lines has nothing in its middle.
func whatIsThere(_ e: AXUIElement, _ pid: pid_t) -> Bool? {
    guard let f = frame(e), f.width > 1, f.height > 1 else { return nil }
    let app = AXUIElementCreateApplication(pid), window = { (x: AXUIElement) in attr(x, kAXWindowAttribute).map { $0 as! AXUIElement } }, mine = window(e)
    var own = [e], up = attr(e, kAXParentAttribute).map { $0 as! AXUIElement }
    for _ in 0..<3 { guard let c = up else { break }; if PRESSABLE.contains(axRole(c)) { own.append(c) }; up = attr(c, kAXParentAttribute).map { $0 as! AXUIElement } }
    let dx = min(8, f.width / 2), dy = min(8, f.height / 2)
    var looks: [Bool?] = []
    for p in [CGPoint(x: f.midX, y: f.midY), CGPoint(x: f.minX + dx, y: f.minY + dy), CGPoint(x: f.maxX - dx, y: f.maxY - dy)] {
        var seen: Bool?
        for _ in 0..<3 { // Chromium answers late: the first answer can be about the spot before
            var hit: AXUIElement?
            guard AXUIElementCopyElementAtPosition(app, Float(p.x), Float(p.y), &hit) == .success, let h = hit else { break }
            if let a = mine, let b = window(h), !CFEqual(a, b) { break } // another window of the app lies there: that says nothing
            var cur: AXUIElement? = h, found = false
            for _ in 0..<10 { guard let c = cur, !found else { break }; found = own.contains { CFEqual($0, c) }; cur = attr(c, kAXParentAttribute).map { $0 as! AXUIElement } }
            seen = found
            if found { return true }
            Thread.sleep(forTimeInterval: 0.08)
        }
        looks.append(seen)
    }
    return seenAt(looks)
}

/// Looks through the window once. What fields hold is left out: only words that are written there.
func missing(_ app: AXUIElement, _ w: Win, _ words: String) -> [String: Any] {
    let q = textFold(words.trimmingCharacters(in: .whitespacesAndNewlines)), limit = 12000
    let win = CGRect(x: w.x, y: w.y, width: w.w, height: w.h)
    var hits: [(rank: TextRank, frame: CGRect, el: String)] = [], dialogs: [CGRect] = []
    var page = false, count = 0, visited = 0, popup: String?
    var stack: [(AXUIElement, Int, Bool, Bool)] = axWindow(app, w).map { [($0, 0, false, false)] } ?? []
    while visited < limit, let (el, depth, inDialog, inPage) = stack.popLast() {
        visited += 1
        let a = attrs(el, [kAXRoleAttribute, kAXSubroleAttribute, kAXPositionAttribute, kAXSizeAttribute, kAXValueAttribute, kAXTitleAttribute, kAXDescriptionAttribute, "AXModal", kAXChildrenAttribute])
        let role = strOf(a[0]) ?? "", sub = strOf(a[1]) ?? "", f = frameOf(a[2], a[3])
        if FIELD_ROLES.contains(role) { continue }
        let web = inPage || role == "AXWebArea", own = isModal(role, sub)
        if role == "AXWebArea" { page = true }
        if own, let f, win.intersects(f) {
            dialogs.append(role == "AXSheet" || sub == "AXDialog" || (a[7] as? Bool) == true ? win : f)
            popup = String((strOf(a[5]) ?? strOf(a[6]) ?? popup ?? "").prefix(80))
        }
        if let f, f.width > 1, f.height > 1, win.intersects(f) {
            let texts = [a[4], a[5], a[6]].compactMap { strOf($0) }
            if web, role == "AXStaticText", !texts.isEmpty { count += 1 }
            if !q.isEmpty, role != "AXWebArea", let t = texts.first(where: { textFold($0).contains(q) }), !keepBack("", t) {
                let low = textFold(t.trimmingCharacters(in: .whitespacesAndNewlines))
                hits.append((TextRank(score: matchScore(low, q), dialog: inDialog || own, web: web, area: f.width * f.height, leads: leads(low, q)), f, String(t.prefix(80))))
            }
        }
        if depth < 60, let kids = a[8] as? [AXUIElement] { for k in kids.reversed() { stack.append((k, depth + 1, inDialog || own, web)) } }
    }
    let r = whyMissing(hits, dialogs: dialogs)
    return ["page": page, "words": count, "covered": r.covered, "popup": popup as Any? ?? NSNull(), "longer": r.longer, "cut": !stack.isEmpty]
}

func missingChecks(_ check: (String, Bool) -> Void) {
    let over = CGRect(x: 300, y: 200, width: 600, height: 400), under = CGRect(x: 400, y: 300, width: 40, height: 10), beside = CGRect(x: 10, y: 10, width: 40, height: 10)
    let rank = { (score: Int, dialog: Bool) in TextRank(score: score, dialog: dialog, web: true, area: 400) }
    check("missing: words under a popup are covered", whyMissing([(rank(0, false), under, "Apply")], dialogs: [over]).covered)
    check("missing: words beside a popup, or in it, aren't", !whyMissing([(rank(0, false), beside, "Apply"), (rank(0, true), under, "Apply")], dialogs: [over]).covered)
    check("missing: part of a longer word under a popup isn't called covered", !whyMissing([(rank(2, false), under, "Applying")], dialogs: [over]).covered)
    check("covered: only when every spot that could be looked at is something else", seenAt([false, false]) == false && seenAt([false, true]) == true && seenAt([nil, false]) == false && seenAt([nil, nil]) == nil && seenAt([]) == nil)
    let page = [over], sheet = [CGRect(x: 0, y: 0, width: 1000, height: 800)]
    check("over: how a dialog lies over a hit", overOf(false, under, dialogs: [], sheets: []) == .no && overOf(true, under, dialogs: page, sheets: []) == .no && overOf(false, beside, dialogs: page, sheets: []) == .beside
        && overOf(false, under, dialogs: page, sheets: []) == .under && overOf(false, beside, dialogs: sheet, sheets: sheet) == .sheet)
    check("a menu that a web dialog opened over itself can be clicked, when the app says it is there", mayPress(.under, seen: true) && !mayPress(.under, seen: nil) && !mayPress(.under, seen: false))
    check("beside a dialog only what is surely covered can't", mayPress(.beside, seen: true) && mayPress(.beside, seen: nil) && !mayPress(.beside, seen: false))
    check("behind a sheet nothing can, wherever it is", !mayPress(.sheet, seen: true) && mayPress(.no, seen: nil))
    check("behind a popup is only said when that was seen", saysBehind(.under, seen: false) && saysBehind(.beside, seen: false) && saysBehind(.sheet, seen: nil) && !saysBehind(.under, seen: nil) && !saysBehind(.no, seen: false))
    check("missing: cut-off words are part of longer ones", matchScore("new grad software engineer", "new grad software eng") == 2)
    check("missing: longer words, each once, five at most", whyMissing([(rank(2, false), beside, "Following"), (rank(2, false), beside, "Following"), (rank(1, false), beside, "Follow me")] + (0..<6).map { (rank(2, false), beside, "Followed \($0)") }, dialogs: []).longer == ["Following", "Followed 0", "Followed 1", "Followed 2", "Followed 3"])
}
