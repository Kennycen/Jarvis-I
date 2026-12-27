// Code and other text whose line breaks and indentation carry meaning: which text that is, and whether a field shows it that way.
import Cocoa

/// A line after the first is indented, as in code. A list with sub-points isn't meant: mail and notes draw those their own way.
func hasLayout(_ text: String) -> Bool {
    layoutLines(text).dropFirst().contains { line in
        guard line.first == " " || line.first == "\t" else { return false }
        return line.trimmingCharacters(in: .whitespaces).range(of: "^([-*\u{2022}\u{25E6}]|[0-9]+[.)]) ", options: .regularExpression) == nil
    }
}
/// The lines without what an editor may add or leave out: invisible marks, spaces at a line's end, empty lines at the end.
private func layoutLines(_ s: String) -> [String] {
    let clean = s.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\u{A0}", with: " ")
        .replacingOccurrences(of: "[\u{200B}\u{200C}\u{200D}\u{2060}\u{FEFF}]", with: "", options: .regularExpression)
    var lines = clean.components(separatedBy: "\n").map { $0.replacingOccurrences(of: "[ \t]+$", with: "", options: .regularExpression) }
    while lines.last == "" { lines.removeLast() }
    return lines
}
/// How often the text's lines stand in what a field shows: next to each other, in order, with the same indentation. The
/// first may follow and the last may be followed by words that were there. A tab counts as 2, 4 or 8 spaces, one width for all.
func layoutTimes(_ shows: String, _ text: String) -> Int {
    let shown = layoutLines(shows), wanted = Array(layoutLines(text).drop { $0.isEmpty })
    guard let last = wanted.indices.last, shown.count >= wanted.count else { return 0 }
    return [4, 2, 8].map { width in
        let spaces = { (l: String) in l.replacingOccurrences(of: "\t", with: String(repeating: " ", count: width)) }
        let a = shown.map(spaces), b = wanted.map(spaces)
        return (0...(a.count - b.count)).filter { at in
            b.indices.allSatisfy { i in
                let l = a[at + i]
                if last == 0 { return l.contains(b[0]) }
                return i == 0 ? l.hasSuffix(b[0]) : i == last ? l.hasPrefix(b[last]) : l == b[i]
            }
        }.count
    }.max() ?? 0
}
func sameLayout(_ shows: String, _ text: String) -> Bool { layoutTimes(shows, text) > 0 }
/// Only some of the text's lines, all of them right: an editor that gives the lines in view, or text that is still arriving.
func showsPart(_ shows: String, of text: String) -> Bool { !isBlank(shows) && !sameLayout(shows, text) && sameLayout(text, shows) }

func layoutChecks(_ check: (String, Bool) -> Void) {
    let code = "def f(n):\n    if n:\n        return 1\n    return 0"
    let growing = "def f(n):\n        if n:\n                return 1\n                    return 0"
    let oneLine = code.replacingOccurrences(of: "\n", with: " ")
    check("code has a layout, a letter hasn't", hasLayout(code) && hasLayout("a {\n\tb\n}") && !hasLayout("Hi Sam,\n\nSee you") && !hasLayout("  one line") && !hasLayout("a\n   \nb"))
    check("a list with sub-points is not code", !hasLayout("Plan:\n- one\n  - two\n  * three\n  1. four\n  \u{2022} five"))
    check("code as written", sameLayout(code, code))
    check("code between other code", sameLayout("# old\n" + code + "\n\nprint(f(1))\n", code))
    check("code put in a line that has words", sameLayout("x = 1; " + code + "  # end", code))
    check("indentation that grows is wrong", !sameLayout(growing, code))
    check("all on one line is wrong", !sameLayout(oneLine, code))
    check("a missing line is wrong", !sameLayout(code.replacingOccurrences(of: "        return 1\n", with: ""), code))
    check("signs count in code", !sameLayout("def f(a):\n    return ab", "def f(a):\n    return a*b"))
    check("tabs may become spaces, of one width", sameLayout(code, code.replacingOccurrences(of: "    ", with: "\t")) && sameLayout("a {\n  b {\n    c", "a {\n\tb {\n\t\tc") && !sameLayout("a {\n  b {\n        c", "a {\n\tb {\n\t\tc"))
    check("spaces at line ends and Windows breaks don't matter", sameLayout("def f(n):  \r\n    if n:\r\n        return 1\r\n    \r\n    return 0\r\n", "def f(n):\n    if n:\n        return 1\n\n    return 0\n"))
    check("counted twice when it is there twice", layoutTimes(code + "\n" + code, code) == 2)
    // The checks after typing and filling go by it.
    check("typed code that lost its layout isn't there as written", typeVerdict(before: "", now: growing, text: code) == .changed && typeVerdict(before: "", now: oneLine, text: code) == .changed && typeVerdict(before: "", now: code, text: code) == .took)
    check("a field filled with code that lost its layout isn't right", !fillTook(growing, code) && !fillTook(oneLine, code) && fillTook(code, code) && fillVerdict(before: "", shows: growing, text: code) == .changed)
    check("code that didn't arrive", typeVerdict(before: "x", now: "x", text: code) == .dropped && fillVerdict(before: "", shows: "", text: code) == .dropped)
    check("right code that was there and came back broken isn't called unchanged", fillVerdict(before: code, shows: growing, text: code) == .changed)
    check("the same code put in again", typeVerdict(before: code, now: code + "\n" + code, text: code) == .took && typeVerdict(before: code, now: code, text: code, selected: code) == .took)
    check("an editor that shows only a part can't be confirmed", typeVerdict(before: "", now: "def f(n):\n    if n:", text: code) == .unconfirmed && fillVerdict(before: "", shows: "def f(n):\n    if n:", text: code) == .unconfirmed)
}
