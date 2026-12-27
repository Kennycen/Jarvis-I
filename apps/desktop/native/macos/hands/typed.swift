// Whether typed text is really in the field: all of it, not just its start, and where it landed. For the type and fill steps.
import Cocoa

/// Text to compare: also without zero-width characters, and with the quotes, dashes and line breaks an app may write its own way.
func loose(_ s: String) -> String {
    var t = s
    for (from, to) in [("[\u{200B}\u{200C}\u{200D}\u{2060}\u{FEFF}]", ""), ("[\u{201C}\u{201D}\u{201E}]", "\""), ("[\u{2018}\u{2019}]", "'"), ("[\u{2013}\u{2014}]|--", "-")] {
        t = t.replacingOccurrences(of: from, with: to, options: .regularExpression)
    }
    return fold(t)
}
/// Nothing to see: only spaces, breaks and zero-width characters.
func isBlank(_ s: String) -> Bool { onlyInvisible(s) || s.allSatisfy(\.isWhitespace) }
/// A number the field writes its own way: "5550102030" as "(555) 010-2030", "1234.50" as "$1,234.50". The same digits aren't
/// enough: the sign, the number of decimals and the parts of a date have to be the same too.
private func holdsNumber(_ shows: String, _ text: String) -> Bool {
    let digits = { (s: String) in s.filter { $0.isNumber } }
    guard !text.contains(where: \.isLetter), digits(text).count > 2, !shows.contains(where: \.isLetter), digits(shows) == digits(text) else { return false }
    let minus: Set<Character> = ["-", "\u{2212}"]
    // In front of the first digit, right behind the last, or all of it in brackets, as in bookkeeping.
    let negative = { (s: String) -> Bool in
        let t = s.filter { !$0.isWhitespace }
        return t.prefix { !$0.isNumber }.contains(where: minus.contains) || t.last.map(minus.contains) == true || (t.hasPrefix("(") && t.hasSuffix(")"))
    }
    // Digits after the last point or comma. Three behind a comma, or behind a mark that is there twice, are thousands.
    let decimals = { (s: String) -> Int in
        guard let at = s.lastIndex(where: { $0 == "." || $0 == "," }) else { return 0 }
        let n = digits(String(s[at...])).count
        return n == 3 && (s[at] == "," || s.filter { $0 == s[at] }.count > 1) ? 0 : n
    }
    let parts = { (s: String) in s.split { $0 == "/" || $0 == ":" }.map { digits(String($0)) } }
    return negative(shows) == negative(text) && decimals(shows) == decimals(text) && (parts(text).count < 2 || parts(text) == parts(shows))
}
/// Whether a field that was filled in shows all of the text, or nothing when it was to be cleared. hint: the grey words some
/// empty fields give as what they hold.
func fillTook(_ shows: String, _ text: String, hint: String = "") -> Bool {
    if isBlank(text) { return isBlank(shows) || shows == hint }
    if hasLayout(text) { return sameLayout(shows, text) }
    let t = loose(text)
    return t.isEmpty ? shows.contains(text.trimmingCharacters(in: .whitespacesAndNewlines)) : loose(shows).contains(t) || holdsNumber(shows, text)
}

/// took: the text is there. changed: something else is there now. dropped: the field didn't change. unconfirmed: nothing to
/// read back, so it is never reported as plain success.
enum TypeVerdict { case took, changed, dropped, unconfirmed }
/// The same for a field that was filled in. Empty counts as dropped: filling it again repeats nothing.
func fillVerdict(before: String, shows: String, text: String, hint: String = "") -> TypeVerdict {
    if hasLayout(text) { return sameLayout(shows, text) ? .took : shows.isEmpty || shows == before ? .dropped : showsPart(shows, of: text) ? .unconfirmed : .changed }
    return fillTook(shows, text, hint: hint) ? .took : shows.isEmpty || loose(shows) == loose(before) ? .dropped : .changed
}
/// Whether typing reached the field, from its value before and after: the text is there once more, or it was typed over
/// itself (selected: what was selected before), or it's a web document's hidden input (nothing to read back there; the
/// result shows on screen).
func typingTook(before: String, now: String, text: String, selected: String? = nil) -> Bool {
    if onlyInvisible(before) && onlyInvisible(now) { return true }
    if hasLayout(text) { return now == before ? selected.map { sameLayout($0, text) } == true : layoutTimes(now, text) > layoutTimes(before, text) }
    let t = loose(text), was = loose(before), shows = loose(now)
    if now == before { return !t.isEmpty && selected.map { loose($0) == t || holdsNumber($0, text) } == true }
    let times = { (s: String) in s.components(separatedBy: t).count - 1 }
    return t.isEmpty || times(shows) > times(was) || shows == t || holdsNumber(now, text)
}
/// The focused field's value before and after typing (nil: it gives none to read). A field that still shows what it held
/// (an app that dropped keys sent in the background) is a stop: a following Return would submit that.
func typeVerdict(before: String?, now: String?, text: String, selected: String? = nil) -> TypeVerdict {
    guard let now else { return .unconfirmed }
    let was = before ?? "", t = loose(text)
    // A chat box empties itself when the Return at the end sends the message.
    if text.hasSuffix("\n"), !t.isEmpty, now.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return .unconfirmed }
    if typingTook(before: was, now: now, text: text, selected: selected) { return .took }
    guard now == was else { return hasLayout(text) && showsPart(now, of: text) ? .unconfirmed : .changed }
    if hasLayout(text) { return selected == nil && sameLayout(now, text) ? .unconfirmed : .dropped }
    // Nothing changed. The words may have been typed over themselves, if the field doesn't tell what was selected.
    return t.isEmpty || (selected == nil && (loose(now).contains(t) || holdsNumber(now, text))) ? .unconfirmed : .dropped
}
/// Reads the field again until the text is there, for about a second: a page shows long text a moment after the last key.
func reread(_ read: () -> String?, until done: (String?) -> Bool) -> String? {
    var now = read()
    for _ in 0..<10 where !done(now) { Thread.sleep(forTimeInterval: 0.1); now = read() }
    return now
}

/// What stands before and after the last place the text is: the rest of its own line, else the nearest line with words, 60
/// characters each. nil: the text isn't there as typed.
func around(_ now: String, _ text: String) -> (before: String, after: String)? {
    let words = text.split(whereSeparator: \.isWhitespace).map { NSRegularExpression.escapedPattern(for: String($0)) }
    guard !words.isEmpty, let find = try? NSRegularExpression(pattern: words.joined(separator: "\\s+")),
          let m = find.matches(in: now, range: NSRange(now.startIndex..., in: now)).last, let r = Range(m.range, in: now) else { return nil }
    let lines = { (s: Substring) in s.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !loose($0).isEmpty } }
    return (String((lines(now[..<r.lowerBound]).last ?? "").suffix(60)), String((lines(now[r.upperBound...]).first ?? "").prefix(60)))
}
/// What is new in a field, for text that didn't land as written.
func changedPart(_ before: String, _ now: String) -> String {
    let a = Array(before), b = Array(now)
    var i = 0, j = 0
    while i < min(a.count, b.count), a[i] == b[i] { i += 1 }
    while j < min(a.count, b.count) - i, a[a.count - 1 - j] == b[b.count - 1 - j] { j += 1 }
    return String(b[i..<(b.count - j)]).trimmingCharacters(in: .whitespacesAndNewlines)
}
/// The done line for text that is all there: how much, and between which lines. A line that must be kept back is left out.
func typedLine(_ text: String, now: String, label: String) -> String {
    let near = around(now, text)
    let beside = [("line before", near?.before), ("line after", near?.after)].compactMap { name, line in
        line.flatMap { $0.isEmpty || keepBack(label, $0) ? nil : "\(name): \"\(qt($0))\"" }
    }
    return "typed all \(text.count) characters" + (beside.isEmpty ? "" : " (\(beside.joined(separator: "; ")))")
}

func typedChecks(_ check: (String, Bool) -> Void) {
    let long = "Thank you for the notes from Tuesday. I read them twice, and the plan for the garden is nearly ready."
    check("text that lost its middle isn't typed", typeVerdict(before: "", now: "Large lang patterns", text: "Large language models learn patterns") == .changed)
    check("nor when only its first 40 characters are there", !fillTook(String(long.prefix(45)), long) && fillTook(long + " ", long))
    check("line breaks may differ", typeVerdict(before: "", now: "Hi Sam, \n\n\nSee you", text: "Hi Sam,\n\nSee you") == .took)
    check("and quotes and dashes that the app made curly", fillTook("\u{201C}It\u{2019}s fine\u{201D} \u{2014} Sam", "\"It's fine\" -- Sam"))
    check("words that were there before don't count", typeVerdict(before: "ok thanks", now: "ok thanks x", text: "thanks") == .changed)
    check("typed a second time they do", typeVerdict(before: "ok thanks", now: "ok thanks thanks", text: "thanks") == .took)
    check("typed over a longer text that held them, they do", typeVerdict(before: "many thanks Sam", now: "thanks", text: "thanks") == .took)
    check("typed over the same words, they do", typeVerdict(before: "thanks", now: "thanks", text: "thanks", selected: "thanks") == .took)
    // The final review of 2026-12-25: typing the app dropped, or got wrong, still counted as typed.
    let letter = "Dear Sam, see you on Friday. Bye"
    check("words that were there, with nothing selected and nothing changed, weren't typed", typeVerdict(before: letter, now: letter, text: "Friday", selected: "") == .dropped)
    check("without a selection to read, that is unconfirmed", typeVerdict(before: letter, now: letter, text: "Friday") == .unconfirmed)
    check("nor was a number that was there", typeVerdict(before: "(555) 010-2030", now: "(555) 010-2030", text: "5550102030", selected: "") == .dropped)
    check("only a break or a space counts when the field changed", typeVerdict(before: "a", now: "a", text: "\n") == .unconfirmed && typeVerdict(before: "a", now: "a b", text: " ") == .took)
    check("a field is cleared only when it is empty", fillTook("", "") && fillTook("\u{200B}\n", "") && !fillTook("old text", "") && !fillTook("old text", " ") && fillTook("Add a title", "", hint: "Add a title"))
    check("a mark on its own has to be there", fillTook("a * b", "*") && !fillTook("ab", "*"))
    check("an amount keeps its decimals", !fillTook("123.450", "1234.50") && !fillTook("$12,345.0", "1234.50") && !fillTook("12,34", "1234") && fillTook("1.234,50 \u{20AC}", "1234.50") && fillTook("$1,234", "1234"))
    check("and its sign", !fillTook("500", "-500") && !fillTook("($1,500)", "1500") && !fillTook("-$1,500", "1500") && fillTook("-$1,500", "-1500") && fillTook("($1,500)", "-1500"))
    check("a date may get its slashes, not other parts", fillTook("12/25/2026", "12252026") && !fillTook("12/34", "1/234"))
    check("a filled field that shows something else isn't filled again", fillVerdict(before: "", shows: "Hi \u{2022} one", text: "Hi - one") == .changed && fillVerdict(before: "old", shows: "old", text: "new") == .dropped && fillVerdict(before: "old", shows: "", text: "new") == .dropped && fillVerdict(before: "", shows: "new", text: "new") == .took)
    check("a number the field writes its own way is there", typeVerdict(before: "", now: "(555) 010-2030", text: "5550102030") == .took && fillTook("1,234.50", "1234.50"))
    check("but not another number", typeVerdict(before: "", now: "(555) 010-203", text: "5550102030") == .changed)
    check("a box that is empty after a Return may have sent it", typeVerdict(before: "", now: "", text: "on my way\n") == .unconfirmed)
    let doc = "Languages: Python\nTools: Postman, Jest\nConcepts: design\nInterests: chess"
    check("where it landed", around(doc, "\nConcepts: design").map { $0 == ("Tools: Postman, Jest", "Interests: chess") } ?? false)
    check("the rest of its own line comes first", around("a\nsay hello there\nb", "hello").map { $0 == ("say", "there") } ?? false)
    check("at the very start and end there is nothing beside it", around("hello", "hello").map { $0 == ("", "") } ?? false)
    check("the last place counts", around("x\nhello\ny\nhello\nz", "hello").map { $0 == ("y", "z") } ?? false)
    check("what changed", changedPart("Hi Sam. Bye.", "Hi Sam. Lrge txt Bye.") == "Lrge txt" && changedPart("aa", "aaa") == "a" && changedPart("abc", "") == "")
}
