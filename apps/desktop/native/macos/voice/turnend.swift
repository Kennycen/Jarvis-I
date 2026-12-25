// When a hands-free take is over: how long to wait after the last words, going by the words themselves. Half a sentence
// ("I want you to") waits much longer than a whole one. The recogniser ends half sentences with a full stop too, so
// punctuation says little; the last words say more. Pure: main.swift does the listening. Checked by --test-turnend.
import Foundation

enum TurnEnd {
    /// done: reads as finished. unsure: could go on. open: stops halfway. hold: they asked for a moment.
    enum Shape: String { case done, unsure, open, hold }

    static let short = 1.5, long = 2.5, unsure = 3.5, open = 5.0, hold = 20.0
    /// More words than this is somebody explaining, who stops to think between whole sentences too.
    static let shortWords = 12
    /// With sound in the room (a fan, music) only the words tell, and they arrive late: this much longer.
    static let noise = 1.0

    /// How long to wait after the last words. paused: the longest stop so far in this take that they talked on after.
    static func wait(_ text: String, english: Bool, paused: Double = 0) -> Double {
        let words = tokens(text).count
        let base: Double
        switch shape(text, english: english) {
        case .hold: return hold
        case .open: return open
        case .unsure: base = unsure
        // The word lists are English: in another language every sentence gets the longer wait.
        case .done: base = english && words <= shortWords ? short : long
        }
        return max(base, min(open, paused > 0.7 ? paused + 1 : 0))
    }

    static func shape(_ text: String, english: Bool = true) -> Shape {
        let raw = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let mark = raw.last else { return .open }
        if [",", "…", "-", "–", "—", ":"].contains(mark) || raw.hasSuffix("...") { return .open }
        guard english else { return .done }
        let w = tokens(raw)
        guard let last = w.last else { return .open }
        if holds.contains(where: { ends(w, $0) }) || clause(raw) == ["wait"] { return .hold }
        if mark == "?" { return .done }
        let before = w.count > 1 ? w[w.count - 2] : ""
        if openWords.contains(last) || openEnds.contains(where: { ends(w, $0) }) { return .open }
        // "Open", "and then search": a verb with nothing after it. "Leave it open" is whole.
        if verbs.contains(last) && (before.isEmpty || verbLeads.contains(before)) { return .open }
        if unsureWords.contains(last) && !(closers.contains(before)) { return .unsure }
        return .done
    }

    /// "Never mind" as the last thing said: the take is dropped. The others only after something they can take back,
    /// since on their own they may be about what Jarvis did ("cancel that").
    static func drops(_ text: String) -> Bool {
        let all = clauses(text)
        guard let last = all.last else { return false }
        return neverMind.contains(last) || (all.count > 1 && takeBacks.contains(last))
    }

    // ---------- the words ----------

    private static func phrases(_ s: String) -> [[String]] { s.split(separator: "|").map { $0.split(separator: " ").map(String.init) } }
    private static func set(_ s: String) -> Set<String> { Set(s.split(separator: " ").map(String.init)) }
    private static let openWords = set("and or but because the a an my your our their to of i i'm i'd i'll i've into um uh uhm erm er hmm if whether than it's let's also plus every")
    private static let openEnds = phrases("i want|i need|i want you|i need you|i'd like|i would like|i'd like you|i would like you|can you|could you|would you|will you|help me|show me|tell me|give me|search for|look for|looking for|ask for|and then|as well as|such as|for example|called|named|a new|the new|my new|the latest|my latest")
    private static let verbs = set("open play search send write find click create make go type draw show")
    private static let verbLeads = set("to and then please jarvis you can could just also")
    private static let unsureWords = set("with for from in on at by about as so then like is are was were who what where when while how which want need")
    // "Turn it on", "log in", "where it is": whole, though the last word often isn't.
    private static let closers = set("it that this them him her there he she they log sign zoom turn plug check come go move scroll")
    private static let holds = phrases("hold on|hang on|one second|one sec|one moment|just a second|just a sec|just a moment|give me a second|give me a sec|give me a moment|give me a minute|wait a second|wait a sec|wait a minute|let me think")
    private static let neverMind: Set<[String]> = Set(phrases("never mind|nevermind"))
    private static let takeBacks: Set<[String]> = Set(phrases("cancel|cancel that|cancel it|scratch that|forget it|forget that|forget about it"))

    private static func ends(_ words: [String], _ phrase: [String]) -> Bool { words.count >= phrase.count && Array(words.suffix(phrase.count)) == phrase }
    static func tokens(_ s: String) -> [String] {
        s.lowercased().replacingOccurrences(of: "’", with: "'")
            .split(whereSeparator: { !($0.isLetter || $0.isNumber || $0 == "'") }).map(String.init)
    }
    /// What was said between marks, without the words people wrap round these phrases ("oh, never mind, Jarvis").
    private static func clauses(_ s: String) -> [[String]] {
        let filler = set("jarvis please ok okay oh no actually sorry well you know what")
        return s.split(whereSeparator: { ".,!?;:…".contains($0) }).map { part in
            var w = tokens(String(part))
            while let f = w.first, filler.contains(f) { w.removeFirst() }
            while let l = w.last, filler.contains(l) { w.removeLast() }
            return w
        }.filter { !$0.isEmpty }
    }
    private static func clause(_ s: String) -> [String] { clauses(s).last ?? [] }

    // ---------- --test-turnend ----------

    static func selfTest() -> Int {
        var bad = 0
        func check(_ name: String, _ ok: Bool) { print("\(ok ? "ok" : "FAIL") \(name)"); if !ok { bad += 1 } }
        func shapes(_ want: Shape, _ all: [String]) { for t in all { let got = shape(t); check("\(want): \(t)\(got == want ? "" : " (got \(got))")", got == want) } }
        // The first one was sent like this by a real take: the full stop is the recogniser's.
        shapes(.open, ["Jarvis, I want you to.", "I want you to", "Open Chrome and", "Open Chrome, and then.", "Search for", "Send this to my", "Can you", "I need", "Open", "Go to Overleaf and then search", "Um", "Play the latest", "Open Chrome,", "So I was thinking…", ""])
        shapes(.unsure, ["Write an email about", "I want to talk with", "Tell me when", "Find out how"])
        shapes(.done, ["Open YouTube.", "Scroll down", "Turn it on", "Log in", "What can you do?", "Who is it for?", "Do that", "What's this", "Leave it open", "Thank you", "Hello Jarvis.", "Yes", "Tell me where it is", "Open my calendar for tomorrow."])
        shapes(.hold, ["Search for flights to Lisbon. Hold on.", "hold on", "give me a second", "Open Safari, wait"])
        check("a short whole sentence goes out fast", wait("Open YouTube.", english: true) == short)
        check("a long one leaves time to think", wait("Go to Google Maps and look for a coffee place that is open late near my office.", english: true) == long)
        check("half a sentence waits longest", wait("I want you to.", english: true) == open)
        check("someone who stops for long gets longer", wait("Open YouTube.", english: true, paused: 1.4) == 2.4)
        check("but never more than half a sentence does", wait("Open YouTube.", english: true, paused: 30) == open)
        check("other languages: the longer wait, no word lists", wait("Abre la", english: false) == long && shape("vamos a", english: false) == .done)
        for t in ["Never mind.", "Open Safari. Never mind.", "Send it to Anna, oh never mind, Jarvis.", "Open Safari. Cancel that."] { check("dropped: \(t)", drops(t)) }
        for t in ["Cancel that.", "Tell her never mind", "Never mind the noise, open Safari.", "Never mind, open Safari.", "Forget it.", "Open Safari.", ""] { check("kept: \(t)", !drops(t)) }
        return bad
    }
}
