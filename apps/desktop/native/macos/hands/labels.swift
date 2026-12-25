// Which button the words mean, for click_text: a label without the shortcut some apps write behind it, words at the start
// before words later on, and no guess between two that fit equally well.
import Cocoa

/// Without the invisible marks that say which way words run (Gmail puts them round its shortcuts).
func unmarked(_ s: String) -> String {
    let mark = { (u: Unicode.Scalar) in [0x200E, 0x200F].contains(u.value) || (0x202A...0x202E).contains(u.value) || (0x2066...0x2069).contains(u.value) }
    guard s.unicodeScalars.contains(where: mark) else { return s }
    var out = String.UnicodeScalarView()
    out.append(contentsOf: s.unicodeScalars.filter { !mark($0) })
    return String(out)
}
/// A label (lowercased) without direction marks and without one keyboard shortcut in brackets at its end: "send (⌘enter)"
/// is "send". Other brackets say which one it is ("inbox (3)", "monday (shift 2)"), so they stay.
func bareLabel(_ low: String) -> String {
    let s = unmarked(low).trimmingCharacters(in: .whitespacesAndNewlines)
    guard let r = s.range(of: "\\s*[(\\[](?:[^()\\[\\]]*[\u{2318}\u{2325}\u{21E7}\u{2303}][^()\\[\\]]*|(?:cmd|ctrl|alt|option|shift)\\s*[+-][^()\\[\\]]*)[)\\]]$", options: .regularExpression), r.lowerBound > s.startIndex else { return s }
    return String(s[..<r.lowerBound])
}
/// The label starts with the words, as whole words.
func leads(_ low: String, _ q: String) -> Bool {
    let s = bareLabel(low)
    guard !q.isEmpty, s.hasPrefix(q) else { return false }
    return s.dropFirst(q.count).first.map { !($0.isLetter || $0.isNumber || $0 == "_") } ?? true
}

/// A button the words could mean. label: as it is on screen.
struct Rival { let label: String; let frame: CGRect; let rank: TextRank }
/// The first two buttons, in click order, that fit the words equally well; nil when one is the best. The words of a button,
/// or a button on a card, lie inside the other: those aren't two choices.
func tie(_ hits: [Rival]) -> (String, String)? {
    guard let a = hits.first, a.rank.score > 0 else { return nil }
    let other = hits.dropFirst().first { b in
        sameRank(a.rank, b.rank) && bareLabel(textFold(a.label)) != bareLabel(textFold(b.label)) && !a.frame.contains(b.frame) && !b.frame.contains(a.frame)
    }
    return other.map { (a.label, $0.label) }
}
/// Two hits that fit the words equally well, but for their size.
func sameRank(_ a: TextRank, _ b: TextRank) -> Bool { a.score == b.score && a.dialog == b.dialog && a.web == b.web && a.leads == b.leads }
/// The hits that are, or sit inside, something that can be pressed. Two links to the same page (a video's picture and its
/// title) are one choice, and so are two texts in one button.
func rivals(_ hits: [TextHit]) -> [Rival] {
    var seen: [AXUIElement] = [], pages: Set<String> = [], out: [Rival] = []
    for h in hits {
        var cur: AXUIElement? = h.el, button: AXUIElement?
        for _ in 0..<4 { guard let c = cur else { break }; if PRESSABLE.contains(axRole(c)) { button = c; break }; cur = attr(c, kAXParentAttribute).map { $0 as! AXUIElement } }
        guard let b = button, !seen.contains(where: { CFEqual($0, b) }) else { continue }
        seen.append(b)
        if let page = (attr(b, "AXURL") as? URL)?.absoluteString, !pages.insert(page).inserted { continue }
        out.append(Rival(label: h.info["text"] as? String ?? "", frame: h.frame, rank: h.rank))
    }
    return out
}

func labelChecks(_ check: (String, Bool) -> Void) {
    let rank = { (label: String, q: String, area: CGFloat) in TextRank(score: matchScore(label, q), dialog: false, web: true, area: area, leads: leads(label, q)) }
    let rival = { (label: String, q: String, x: CGFloat, w: CGFloat) in
        Rival(label: label, frame: CGRect(x: x, y: 0, width: w, height: 30), rank: rank(textFold(label), q, w * 30))
    }
    let send = "send \u{202A}(\u{2318}enter)\u{202C}", more = "more send options"
    check("a shortcut at the end isn't part of a label", bareLabel(send) == "send" && matchScore(send, "send") == 0 && bareLabel("save (ctrl+s)") == "save")
    check("a label with its shortcut, as it is read, still matches", matchScore(textFold(send), textFold("Send (\u{2318}Enter)")) == 0 && textFold(send).contains(textFold("Send (\u{2318}Enter)")))
    check("other brackets are", bareLabel("inbox (3)") == "inbox (3)" && bareLabel("copy (link)") == "copy (link)" && bareLabel("monday (shift 2)") == "monday (shift 2)")
    check("a label that is only a shortcut stays", bareLabel("(\u{2318}k)") == "(\u{2318}k)")
    check("right-to-left words stay", bareLabel("\u{200F}\u{625}\u{631}\u{633}\u{627}\u{644}\u{200F}") == "\u{625}\u{631}\u{633}\u{627}\u{644}")
    check("Send beats a smaller More send options", textHitFirst(rank(send, "send", 9000), rank(more, "send", 400)))
    check("words at the start beat words later on", textHitFirst(rank("save as draft", "save", 9000), rank("don't save", "save", 400)))
    check("only whole words lead", leads("save as draft", "save") && !leads("saved items", "save") && !leads("don't save", "save"))
    let two = tie([rival("Copy link", "copy", 0, 80), rival("Copy text", "copy", 200, 80)])
    check("two buttons that fit equally well are a tie", two?.0 == "Copy link" && two?.1 == "Copy text")
    check("a button and the words in it aren't", tie([rival("Save file", "save", 0, 80), rival("Save file", "save", 0, 80)]) == nil)
    check("nor is a card and the button on it", tie([rival("Save this recipe", "save", 10, 50), rival("Save it for later", "save", 0, 400)]) == nil)
    check("an exact match is never a tie", tie([rival("Copy", "copy", 0, 80), rival("Copy text", "copy", 200, 80)]) == nil)
    // Words that can be clicked but aren't a button: "Copy" is the full words, so "Copy link" and "Copy text" don't make a tie.
    check("only hits as good as the first can tie with it", sameRank(rank("copy link", "copy", 900), rank("copy text", "copy", 400)) && !sameRank(rank("copy", "copy", 900), rank("copy link", "copy", 400)))
    check("nor is one that fits better than the rest", tie([rival("Copy link", "copy", 0, 80), rival("Don't copy", "copy", 200, 80)]) == nil)
}
