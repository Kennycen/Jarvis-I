// The helper's own half of the safety check (the first half is agent/src/safety/modes.mjs): which mode a plan runs in,
// what needs the user's yes first, waiting while they use the mouse, a dry run, and letting go of keys when stopped.
import Carbon.HIToolbox
import Cocoa

// ---------- the mode ----------

enum Mode: String { case guide, dryRun = "dry-run", background, drive }
/// The mode a plan came with. None given is Background, the one that never takes the pointer; an unknown one is nil,
/// and the plan is refused.
func planMode(_ plan: [String: Any]) -> Mode? {
    guard let m = plan["mode"], !(m is NSNull) else { return .background }
    return (m as? String).flatMap(Mode.init(rawValue:))
}

/// A quick plan (an instant command like "next tab") reads nothing off the window, so it starts at once. Only keys,
/// scrolling the window and a click where the pointer is; anything that looks for something needs the window read.
/// By hand (byHand) nothing is looked for either: every step names its spot, or goes where the keyboard is.
func isQuick(_ plan: [String: Any], _ steps: [[String: Any]]) -> Bool {
    if byHand(plan) { return steps.allSatisfy { ["key", "scroll", "click_at", "type"].contains($0["do"] as? String ?? "") } }
    return (plan["quick"] as? Bool) == true && steps.allSatisfy { s in
        switch s["do"] as? String ?? "" {
        case "key": return true
        case "scroll": return s["id"] == nil && s["text"] == nil && (s["to_end"] as? Bool) != true
        case "click_at": return (s["pointer"] as? Bool) == true
        default: return false
        }
    }
}
/// The user's own hand, on their phone's view of this screen (agent/src/phone/hand.mjs): it reaches whatever is under the
/// finger, as a real click would, and what it opens or brings forward stays in front.
func byHand(_ plan: [String: Any]) -> Bool { (plan["hand"] as? Bool) == true }
/// The spot such a plan is about, in screen points.
func handSpot(_ plan: [String: Any]) -> CGPoint? {
    guard byHand(plan), let at = plan["at"] as? [Double], at.count == 2 else { return nil }
    return CGPoint(x: at[0], y: at[1])
}
/// The window a hand's spot belongs to, from the app found there: its window at the spot, else its front one (a menu
/// sticks out of its window). No app found: whatever window is there.
func windowUnder(_ p: CGPoint, app pid: pid_t?, _ all: [Win]) -> Win? {
    let holds = { (w: Win) in CGRect(x: w.x, y: w.y, width: w.w, height: w.h).contains(p) }
    guard let pid else { return all.first(where: holds) }
    let own = all.filter { $0.pid == pid }
    return own.first(where: holds) ?? own.first ?? all.first(where: holds)
}
/// The kinds of click: "click", "double click" and "right click".
enum ClickHow: String { case single, double, right }
/// The mouse events of a click, in order; count tells apps it is the second press of a double click.
func clickEvents(_ how: ClickHow) -> [(type: CGEventType, count: Int64)] {
    switch how {
    case .single: return [(.mouseMoved, 0), (.leftMouseDown, 1), (.leftMouseUp, 1)]
    case .double: return [(.mouseMoved, 0), (.leftMouseDown, 1), (.leftMouseUp, 1), (.leftMouseDown, 2), (.leftMouseUp, 2)]
    case .right: return [(.mouseMoved, 0), (.rightMouseDown, 1), (.rightMouseUp, 1)]
    }
}
/// How far "a page" scrolls, in points: most of the window, so a little of what was there stays. Up is positive.
func pageScroll(_ pages: Double, height: Double) -> Int32 { Int32((-max(-10, min(10, pages)) * height * 0.85).rounded()) }

/// Whether a Background plan may take the pointer: the user said yes to that for this task.
var mayBorrow = false
/// Set when a step needs the real pointer and may not take it: the plan stops before that step and says so.
var needsDrive = false
/// The step being done and what was finished before it, for a plan that stops halfway.
var stepAt = 0
var stepDone: [String] = []

/// The answer for a plan that stopped because step `at` needs the pointer (the agent asks, then sends the rest).
/// Where the user pointed when a click for the pointer's own spot began.
var pointedAt: CGPoint?
func driveNeeded() -> [String: Any] {
    var d: [String: Any] = ["ok": false, "needs": "drive", "at": stepAt, "done": stepDone,
     "error": "Step \(stepAt + 1) needs the real mouse and keyboard, and Background mode leaves those to the user."]
    // Saying yes moves their pointer: this is where it was, for the click that follows.
    if let p = pointedAt { d["spot"] = [Double(p.x), Double(p.y)] }
    return d
}
/// Stops before a step that needs the user's yes. kind: the risky word, "send", "delete", "quit", "close", "password" or "card".
/// at: the button or field it is about, so the agent can tell where that is (safety/standingyes.mjs). Without it, it always asks.
func askFirst(kind: String, label: String, at e: AXUIElement? = nil, _ error: String) -> Never {
    needsDrive = false
    var d: [String: Any] = ["ok": false, "needs": "yes", "kind": kind, "label": String(label.prefix(80)), "at": stepAt, "done": stepDone, "error": error]
    if let e, let w = whereIs(e) { d["where"] = w }
    out(d)
}

/// The origin of a page's address: "https://mail.google.com", "chrome-extension://<id>". nil for one that says nothing
/// about where it is (about:blank, a file), and for one with a name before the host, which can look like another site.
func siteOf(_ address: String?) -> String? {
    guard let address, let u = URLComponents(string: address), let scheme = u.scheme?.lowercased(), let host = u.host?.lowercased(), !host.isEmpty, u.user == nil,
          ["http", "https", "chrome-extension", "moz-extension", "safari-web-extension"].contains(scheme) else { return nil }
    return "\(scheme)://\(host)\(u.port.map { ":\($0)" } ?? "")"
}
/// Where an element is: its app, the web page or extension nearest round it, and the words of the dialog it is in.
func whereIs(_ e: AXUIElement) -> [String: Any]? {
    var pid: pid_t = 0
    guard AXUIElementGetPid(e, &pid) == .success, let app = NSRunningApplication(processIdentifier: pid), let name = app.localizedName, let bundle = app.bundleIdentifier else { return nil }
    var d: [String: Any] = ["app": name, "bundle": bundle, "browser": BROWSERS.contains(name)]
    var cur: AXUIElement? = e, dialog: AXUIElement?
    for _ in 0..<60 {
        guard let c = cur else { break }
        let role = str(c, kAXRoleAttribute) ?? ""
        let sub = str(c, kAXSubroleAttribute) ?? ""
        if dialog == nil, isModal(role, sub) || sub == "AXApplicationAlertDialog" { dialog = c }
        // The nearest one that has an address: a frame inside a page is a place of its own.
        if role == "AXWebArea", d["site"] == nil, let site = siteOf((attr(c, "AXURL") as? URL)?.absoluteString ?? str(c, "AXURL")) {
            d["site"] = site
            if let t = str(c, kAXTitleAttribute) ?? str(c, kAXDescriptionAttribute) { d["title"] = String(t.prefix(80)) }
        }
        cur = attr(c, kAXParentAttribute).map { $0 as! AXUIElement }
    }
    if let dialog { d["near"] = wordsIn(dialog) }
    return d
}
/// The words a dialog says ("This can't be undone"), up to 600 characters.
private func wordsIn(_ dialog: AXUIElement) -> String {
    var queue = [dialog], at = 0, words: [String] = [], count = 0
    while at < queue.count, at < 300, count < 600 {
        let e = queue[at]; at += 1
        if axRole(e) == "AXStaticText", let t = str(e, kAXValueAttribute) ?? str(e, kAXTitleAttribute) { words.append(t); count += t.count }
        if let t = str(e, "AXTitle"), axRole(e) == "AXHeading" { words.append(t); count += t.count }
        queue.append(contentsOf: ((attr(e, kAXChildrenAttribute) as? [AXUIElement]) ?? []).prefix(60))
    }
    return String(words.joined(separator: " ").prefix(600))
}

/// Whether the user said yes to exactly this: the same kind of thing, and the same button, field or message. The page
/// can change while they make up their mind. confirmed without said: they picked the spot themselves (a phone tap).
func saidYes(_ s: [String: Any], kind: String, label: String) -> Bool {
    if let said = s["said"] as? [[String: Any]] {
        return said.contains { ($0["kind"] as? String) == kind && String((($0["label"] as? String) ?? "").prefix(80)) == String(label.prefix(80)) }
    }
    return (s["confirmed"] as? Bool) == true
}
/// Before pressing something with this label: a risky one needs a yes.
func checkPress(_ label: String, _ s: [String: Any], _ verb: String = "clicking", at e: AXUIElement? = nil) {
    guard let kind = riskyWord(label), !saidYes(s, kind: kind, label: label) else { return }
    askFirst(kind: kind, label: label, at: e, "Stopped before \(verb) \"\(qt(label))\": it could delete, pay, send, share personal data or sign out, and the user hasn't said yes to that. Tell them, and let them click it themselves.")
}

/// Whether a control is still the one the step meant. No label given: nothing to compare.
func sameControl(want: String?, now: String?) -> Bool {
    guard let want, !want.isEmpty else { return true }
    return String((now ?? "").prefix(80)) == String(want.prefix(80))
}

/// A control as it was read, or as it is now: what tells it from the others.
struct Seen {
    let role: String, label: String, box: CGRect
    init(role: String, label: String, box: CGRect) { self.role = role; self.label = label; self.box = box }
    init(_ info: [String: Any]) {
        let b = (info["bounds"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.doubleValue }
        self.init(role: info["role"] as? String ?? "", label: info["label"] as? String ?? "", box: b.count == 4 ? CGRect(x: b[0], y: b[1], width: b[2], height: b[3]) : .null)
    }
}
/// How much two boxes cover each other: 1 the same, 0 apart.
func overlap(_ a: CGRect, _ b: CGRect) -> CGFloat {
    let both = a.intersection(b)
    guard !both.isNull, both.width > 0, both.height > 0 else { return 0 }
    return both.width * both.height / (a.width * a.height + b.width * b.height - both.width * both.height)
}
/// Where the control a step means is in the list now (from 0), or nil when it isn't there. A named one: its number, if
/// the name is still the same. One without a name (an email's body): the same kind at the same place, since its number
/// is another box's once one appears before it. Nothing to compare (nil): its number.
func whichControl(_ id: Int, _ want: Seen?, _ now: [Seen]) -> Int? {
    let at = id >= 1 && id <= now.count ? id - 1 : nil
    guard let want, !(want.label.isEmpty && want.role.isEmpty) else { return at }
    if !want.label.isEmpty { return at.flatMap { sameControl(want: want.label, now: now[$0].label) ? $0 : nil } }
    let alike = now.indices.filter { now[$0].role == want.role && now[$0].label.isEmpty }
    if let best = alike.max(by: { overlap(want.box, now[$0].box) < overlap(want.box, now[$1].box) }), overlap(want.box, now[best].box) >= 0.3 { return best }
    return at.flatMap { alike.contains($0) && now[$0].box.size == want.box.size ? $0 : nil }
}

// ---------- risky words ----------

private func bare(_ s: String) -> String { s.folding(options: .diacriticInsensitive, locale: Locale(identifier: "en_US_POSIX")).precomposedStringWithCanonicalMapping }
private let INVISIBLE = try! NSRegularExpression(pattern: "[\\u00ad\\u034f\\u061c\\u115f\\u1160\\u17b4\\u17b5\\u180b-\\u180f\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u206f\\u3164\\ufe00-\\ufe0f\\ufeff\\uffa0]")
private let RISKY: NSRegularExpression = {
    let words = Set(RISK_WORDS + RISK_WORDS.map(bare)).sorted().map(NSRegularExpression.escapedPattern).joined(separator: "|")
    return try! NSRegularExpression(pattern: "(?<!\\p{L})(\(words))(?!\\p{L})|\(RISK_INSIDE.map(NSRegularExpression.escapedPattern).joined(separator: "|"))")
}()
private let ALONE = RISK_WHOLE.union(RISK_WHOLE.map(bare))

/// A label the ways a person could read it. The same as `readings` in riskwords.mjs.
private func readings(_ label: String) -> [String] {
    var plain = label.precomposedStringWithCompatibilityMapping
    plain = INVISIBLE.stringByReplacingMatches(in: plain, range: NSRange(plain.startIndex..., in: plain), withTemplate: "").lowercased()
    plain = plain.components(separatedBy: CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: "_"))).filter { !$0.isEmpty }.joined(separator: " ")
    let latin = { (s: String) in String(s.map { LOOKALIKES[$0] ?? $0 }) }
    return [plain, bare(plain), latin(plain), latin(bare(plain))]
}
/// The risky word in a label ("Delete post" gives "delete"), or nil. The same reading as riskyWord in riskwords.mjs.
func riskyWord(_ label: String) -> String? {
    for t in readings(label) {
        if let m = RISKY.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)), let r = Range(m.range, in: t) { return String(t[r]) }
        let alone = t.trimmingCharacters(in: CharacterSet.letters.inverted)
        if ALONE.contains(alone) { return alone }
    }
    return nil
}
func risky(_ s: String) -> Bool { riskyWord(s) != nil }
/// Whether a label names the place deleted things go ("Trash (3)", "Papierkorb"): dropping something there deletes it.
func isBin(_ label: String) -> Bool { readings(label).contains { RISK_BINS.contains($0.trimmingCharacters(in: CharacterSet.letters.inverted)) } }

private let SECRET: NSRegularExpression = {
    let words = Set(SECRET_FIELDS + SECRET_FIELDS.map(bare)).sorted().map(NSRegularExpression.escapedPattern).joined(separator: "|")
    return try! NSRegularExpression(pattern: "(?<!\\p{L})(\(words))(?!\\p{L})|\(SECRET_INSIDE.map(NSRegularExpression.escapedPattern).joined(separator: "|"))")
}()
/// Whether a field's name says it takes a card, a bank account or a code that proves who they are.
func isSecretField(_ label: String) -> Bool { readings(label).contains { has(SECRET, $0) } }

/// Whether what a field holds stays on this Mac: the field is for a card, a bank account or a code, or its text has the
/// shape of a card number, an IBAN or a US social security number. The AI is told it's filled in, not with what.
/// The idea is Freefall's (pull request #3014). A picture of the screen still shows it: only passwords are blacked out there.
func keepBack(_ label: String, _ value: String) -> Bool {
    let v = value.trimmingCharacters(in: .whitespacesAndNewlines)
    return !v.isEmpty && (isSecretField(label) || secretShape(v))
}
let KEPT_BACK = "(filled in, kept private)"
private func secretShape(_ v: String) -> Bool {
    let tight = v.filter { $0 != " " && $0 != "-" }, digit = { (c: Character) in c.isASCII && c.isNumber }
    if v.range(of: "^[0-9]{3}-[0-9]{2}-[0-9]{4}$", options: .regularExpression) != nil { return true }
    // Cards begin with 2 to 6, which leaves out book and article numbers. The last digit has to fit the others.
    if (13...19).contains(tight.count), tight.allSatisfy(digit), let first = tight.first, "23456".contains(first) {
        let sum = tight.reversed().enumerated().reduce(0) { n, d in let x = d.element.wholeNumberValue! * (d.offset % 2 == 1 ? 2 : 1); return n + (x > 9 ? x - 9 : x) }
        return sum % 10 == 0
    }
    // An IBAN has a check of its own: moved round and read as one number, it leaves 1 when divided by 97.
    guard tight.range(of: "^[A-Za-z]{2}[0-9]{2}[A-Za-z0-9]{11,30}$", options: .regularExpression) != nil else { return false }
    return (tight.dropFirst(4) + tight.prefix(4)).uppercased().reduce(0) { n, c in let x = Int(String(c), radix: 36)!; return (n * (x > 9 ? 100 : 10) + x) % 97 } == 1
}

// ---------- keys that send or delete ----------

/// Apps where Return in the text box sends.
let CHAT_APPS: Set<String> = ["com.apple.MobileSMS", "com.tinyspeck.slackmacgap", "net.whatsapp.WhatsApp", "desktop.WhatsApp", "ru.keepcoder.Telegram", "org.telegram.desktop", "com.tdesktop.Telegram",
    "com.hnc.Discord", "com.microsoft.teams", "com.microsoft.teams2", "org.whispersystems.signal-desktop", "com.facebook.archon", "com.tencent.xinWeChat", "com.tencent.qq", "jp.naver.line.mac",
    "com.viber.osx", "us.zoom.xos", "com.google.Chat", "com.beeper.beeper-desktop"]
private let MESSAGE_WORDS = try! NSRegularExpression(pattern: "(?<!\\p{L})(message|messages|reply|replies|comment|comments|chat|tweet|post|compose|what[’']s happening|what[’']s on your mind|write a|mensaje|respuesta|responder|comentario|comentar|répondre|réponse|commentaire|commenter|nachricht|antwort|antworten|kommentar|kommentieren|mensagem|resposta|comentário|messaggio|rispondi|commento|bericht|reactie|mesej|pesan|komentar|сообщение|ответ|комментарий)(?!\\p{L})|消息|訊息|评论|評論|回复|回覆|メッセージ|返信|コメント|메시지|댓글|답장|رسالة|تعليق|संदेश|टिप्पणी", options: .caseInsensitive)
private let NOT_MESSAGE = try! NSRegularExpression(pattern: "(?<!\\p{L})(search|find|filter|buscar|rechercher|suchen|pesquisar|cerca|body|address|url)(?!\\p{L})|搜索|検索|검색", options: .caseInsensitive)
private func has(_ re: NSRegularExpression, _ s: String) -> Bool { re.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) != nil }

/// What the keyboard is in: its role, its label and hint, whether text can be typed there.
struct Focus { var role = "", label = "", editable = false, search = false, secure = false }

/// Whether Return there would send a message, not start a new line or search.
func isMessageBox(_ f: Focus, app: String?) -> Bool {
    guard f.editable, !f.search, !f.secure, !has(NOT_MESSAGE, f.label) else { return false }
    return app.map(CHAT_APPS.contains) == true || has(MESSAGE_WORDS, f.label)
}

/// What pressing these keys would do that needs a yes, or nil. defaultButton: the button Return presses in the dialog in front.
func riskyKey(_ combo: String, _ f: Focus, app: String?, defaultButton: String?) -> (kind: String, label: String)? {
    guard let (mods, key) = parseKey(combo) else { return nil } // the same reading as pressKey, so nothing slips past
    if key == "return" || key == "space" {
        // A button with the keyboard on it is pressed by either key; a dialog's highlighted button by Return.
        if ["AXButton", "AXMenuItem", "AXPopUpButton", "AXLink"].contains(f.role), let k = riskyWord(f.label) { return (k, f.label) }
        if key == "space" { return nil }
        if !f.editable || f.role != "AXTextArea", let b = defaultButton, let k = riskyWord(b) { return (k, b) }
        if f.editable, !f.search, !mods.isDisjoint(with: ["cmd", "ctrl"]) { return ("send", f.label) }
        return mods.isDisjoint(with: ["shift", "opt"]) && isMessageBox(f, app: app) ? ("send", f.label) : nil
    }
    // Quitting an app or closing a window or tab can lose work (Freefall's rule). Cmd+Shift+Q logs out.
    if key == "q", mods.contains("cmd") { return ("quit", "") }
    if key == "w", mods.contains("cmd") { return ("close", "") }
    if key == "d", mods == ["cmd", "shift"], app == "com.apple.mail" { return ("send", "the email") }
    if key == "delete" || key == "forwarddelete" {
        // Emptying the Trash, or a browser's "clear browsing data".
        if mods.contains("cmd"), mods.contains("shift") || mods.contains("opt") { return ("delete", "") }
        if f.editable { return nil }
        // In a list the selected thing goes. Where the app doesn't say what has the keyboard, plain Delete is most likely text.
        let lists: Set<String> = ["AXOutline", "AXTable", "AXList", "AXBrowser", "AXGrid", "AXRow", "AXCell", "AXImage", "AXLayoutArea", "AXLayoutItem", "AXCollectionView"]
        return lists.contains(f.role) || mods.contains("cmd") ? ("delete", "the selected item") : nil
    }
    return nil
}

func isSecure(_ e: AXUIElement) -> Bool { axRole(e) == "AXSecureTextField" || str(e, kAXSubroleAttribute) == "AXSecureTextField" }
func focusOf(_ e: AXUIElement?) -> Focus {
    guard let e else { return Focus() }
    let words = [str(e, kAXTitleAttribute), str(e, kAXDescriptionAttribute), str(e, "AXPlaceholderValue"), nearbyLabel(e)].compactMap { $0 }
    return Focus(role: axRole(e), label: words.joined(separator: " "), editable: isEditable(e), search: axRole(e) == "AXSearchField" || str(e, kAXSubroleAttribute) == "AXSearchField", secure: isSecure(e))
}
/// The button Return presses in the sheet or window with the keyboard.
func defaultButton(_ app: AXUIElement) -> String? { defaultPress(app)?.label }
/// The same, with the button itself.
func defaultPress(_ app: AXUIElement) -> (label: String, button: AXUIElement)? {
    guard let w = attr(app, kAXFocusedWindowAttribute) else { return nil }
    let win = w as! AXUIElement
    let sheet = ((attr(win, kAXChildrenAttribute) as? [AXUIElement]) ?? []).first { axRole($0) == "AXSheet" }
    for at in [sheet, win].compactMap({ $0 }) {
        if let b = attr(at, kAXDefaultButtonAttribute) {
            let e = b as! AXUIElement
            return (str(e, kAXTitleAttribute) ?? str(e, kAXDescriptionAttribute)).map { ($0, e) }
        }
    }
    return nil
}
/// Keys that macOS takes itself and that lead out of the app in front: Spotlight, the app switcher, Mission Control and
/// Spaces, the Dock, screenshots, logging out, locking. Refused in Private mode.
func leavesApp(_ combo: String) -> Bool {
    guard let (mods, key) = parseKey(combo) else { return false }
    if mods.contains("cmd"), ["space", "tab"].contains(key) { return true }
    if mods.contains("ctrl"), !mods.contains("cmd"), ["up", "down", "left", "right", "space"].contains(key) || (key.count == 1 && Int(key) != nil) { return true }
    if ["f3", "f4", "f11", "f12"].contains(key) { return true }
    if key == "q", mods.contains("cmd"), mods.contains("shift") || mods.contains("ctrl") { return true }
    if mods.contains("cmd"), mods.contains("shift"), ["3", "4", "5", "6"].contains(key) { return true }
    return mods.contains("cmd") && mods.contains("opt") && ["escape", "esc", "d"].contains(key)
}
/// Before a key: stops for a yes when it would send or delete.
func checkKey(_ combo: String, _ s: [String: Any], _ app: AXUIElement, _ pid: pid_t) {
    let id = NSRunningApplication(processIdentifier: pid)?.bundleIdentifier
    let focused = focusedEl(app), f = focusOf(focused), press = defaultPress(app)
    if let r = riskyKey(combo, f, app: id, defaultButton: press?.label), !saidYes(s, kind: r.kind, label: r.label) {
        // What the dialog's own button would do is about that dialog, wherever the keyboard is.
        let place = press.map { $0.label == r.label && f.label != r.label } == true ? press?.button : focused
        askFirst(kind: r.kind, label: r.label, at: place, "Stopped before pressing \(combo): it could \(r.kind) something, and the user hasn't said yes to that.")
    }
}
/// The name of the button, link or menu item at a spot, so clicking by position asks for the same things as by name.
func buttonAt(_ pid: pid_t, _ p: CGPoint) -> (name: String, el: AXUIElement)? {
    var hit: AXUIElement?
    guard AXUIElementCopyElementAtPosition(AXUIElementCreateApplication(pid), Float(p.x), Float(p.y), &hit) == .success, var cur = hit else { return nil }
    for _ in 0..<5 {
        if ["AXButton", "AXLink", "AXMenuItem", "AXMenuButton", "AXPopUpButton"].contains(axRole(cur)) {
            let own = [str(cur, kAXTitleAttribute), str(cur, kAXDescriptionAttribute), str(cur, kAXValueAttribute)].compactMap { $0 }.first { !$0.isEmpty }
            return (own ?? ((attr(cur, kAXChildrenAttribute) as? [AXUIElement]) ?? []).lazy.compactMap { str($0, kAXValueAttribute) ?? str($0, kAXTitleAttribute) }.first).map { ($0, cur) }
        }
        guard let up = attr(cur, kAXParentAttribute) else { return nil }
        cur = up as! AXUIElement
    }
    return nil
}
/// Before typing: a password, card or security code field needs a yes, and so does a line break in a message box (it sends what's before it).
func checkTyping(_ text: String, into e: AXUIElement?, label: String, _ s: [String: Any], _ pid: pid_t) {
    guard !text.isEmpty else { return }
    var f = focusOf(e)
    // macOS turns this on while a password field has the keyboard, which tells about apps that hide their fields.
    if f.secure || (!f.editable && IsSecureEventInputEnabled()), !saidYes(s, kind: "password", label: label) {
        askFirst(kind: "password", label: label, "Stopped before typing in a password field: the user hasn't said yes to that.")
    }
    f.label += " " + label
    if !f.search, isSecretField(f.label), !saidYes(s, kind: "card", label: label) {
        askFirst(kind: "card", label: label, "Stopped before typing in a field for a card, a bank account or a security code: the user hasn't said yes to that.")
    }
    if text.contains(where: \.isNewline), isMessageBox(f, app: NSRunningApplication(processIdentifier: pid)?.bundleIdentifier), !saidYes(s, kind: "send", label: label) {
        askFirst(kind: "send", label: label, at: e, "Stopped before typing a line break in a message box: that sends it, and the user hasn't said yes to that.")
    }
}

// ---------- the user's own mouse and keys ----------

/// On every event the helper makes (main.swift sets it on the event source), so it can tell its own from the user's.
let OUR_EVENTS: Int64 = 0x4A52_5653

/// Watches for the user's mouse and keyboard while the real ones are in use. It only listens: nothing is held back.
enum UserWatch {
    private static let lock = NSLock()
    private static var last = Date.distantPast
    private static var started = false
    /// macOS didn't let us watch, so we can't tell when they use the mouse.
    private(set) static var blind = false
    fileprivate static var tap: CFMachPort?
    fileprivate static var moves: UserMoves? // only used on the thread that listens
    static func touched(_ at: Date = Date()) { lock.lock(); last = at; lock.unlock() }
    static func idle(_ now: Date = Date()) -> TimeInterval { lock.lock(); defer { lock.unlock() }; return now.timeIntervalSince(last) }
    /// Whether an event is the user's: not tagged as ours, and more than a nudge of the desk.
    static func isUsers(tag: Int64, moved: Bool, dx: Int64, dy: Int64) -> Bool { tag != OUR_EVENTS && (!moved || abs(dx) + abs(dy) > 2) }
    /// The pointer drifts by itself (a head pointer, a joystick): only a deliberate move is the user's. Clicks, keys and
    /// the wheel always are.
    static func start(steady: Bool = false) {
        guard !started else { return }
        started = true
        moves = steady ? UserMoves() : nil
        let ready = DispatchSemaphore(value: 0)
        Thread.detachNewThread {
            let kinds: [CGEventType] = [.keyDown, .mouseMoved, .leftMouseDown, .rightMouseDown, .otherMouseDown, .leftMouseDragged, .scrollWheel]
            let mask = kinds.reduce(CGEventMask(0)) { $0 | (1 << $1.rawValue) }
            let seen: CGEventTapCallBack = { _, type, e, _ in
                if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
                    if let t = UserWatch.tap { CGEvent.tapEnable(tap: t, enable: true) }
                } else if type == .mouseMoved, UserWatch.moves != nil {
                    if e.getIntegerValueField(.eventSourceUserData) != OUR_EVENTS, UserWatch.moves!.counts(at: ProcessInfo.processInfo.systemUptime, e.location) { UserWatch.touched() }
                } else if UserWatch.isUsers(tag: e.getIntegerValueField(.eventSourceUserData), moved: type == .mouseMoved || type == .leftMouseDragged,
                                            dx: e.getIntegerValueField(.mouseEventDeltaX), dy: e.getIntegerValueField(.mouseEventDeltaY)) { UserWatch.touched() }
                return Unmanaged.passUnretained(e)
            }
            guard let t = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .headInsertEventTap, options: .listenOnly, eventsOfInterest: mask, callback: seen, userInfo: nil) else { blind = true; ready.signal(); return }
            tap = t
            CFRunLoopAddSource(CFRunLoopGetCurrent(), CFMachPortCreateRunLoopSource(nil, t, 0), .commonModes)
            ready.signal()
            CFRunLoopRun()
        }
        _ = ready.wait(timeout: .now() + 1)
    }
}

/// Whether the steady rule holds for this plan. The agent sets JARVIS_STEADY_POINTER for the whole process, as it does
/// Private mode's app; only Drive mode uses it, where the pointer is shared the whole time.
func isSteady(_ plan: [String: Any], _ env: String? = ProcessInfo.processInfo.environment["JARVIS_STEADY_POINTER"]) -> Bool { planMode(plan) == .drive && env == "1" }

/// Tells a deliberate move of the pointer from drift and shaking: three moves within half a second that end at least 48
/// points from where they began. The numbers are Freefall's "Assistive" pointer tolerance (Safety.swift, MIT, its licence
/// is in mask.swift).
struct UserMoves {
    private var seen: [(at: Double, p: CGPoint)] = []
    mutating func counts(at t: Double, _ p: CGPoint) -> Bool {
        seen = seen.filter { t - $0.at <= 0.5 } + [(t, p)]
        return seen.count >= 3 && hypot(p.x - seen[0].p.x, p.y - seen[0].p.y) >= 48
    }
}

/// Esc alone goes to the app itself, also in Drive. Pressed for the whole Mac it is the user's Stop (the shell holds that key while
/// Jarvis is on screen): Jarvis ended its own answer with it, and the app never got the key.
func appAlone(_ mods: Set<String>, _ key: String) -> Bool { mods.isEmpty && key == "escape" }

/// How often a step had to wait for the user, so what comes after knows the screen may have changed.
var pauses = 0
/// While typing into a field: whether it still has the keyboard.
var holdsFocus: (() -> Bool)?
/// Right before every real key, click or turn of the wheel: not while the user has the mouse, never in an app they
/// switched to, and not once they have clicked out of the field being filled.
func mayPost() -> Bool {
    guard mayType() else { return false }
    if let ok = mustHold, !ok() { wrongFront = NOT_EXPECTED; return false }
    return true
}
let NOT_EXPECTED = "what's in the text box or which chat is open isn't what the user said yes to, so nothing was pressed." // messages.mjs looks for the end
/// For a key that sends: what has to be true in the moment it is pressed ("expect" in the step).
var mustHold: (() -> Bool)?
/// Text as people read it, for comparing: no invisible marks, straight quotes, single spaces. As `plain` in messages.mjs.
func plainText(_ s: String) -> String {
    let hidden: (Unicode.Scalar) -> Bool = { [0xAD, 0xFE0F, 0xFEFF].contains($0.value) || (0x200B...0x200F).contains($0.value) || (0x202A...0x202E).contains($0.value) || (0x2060...0x206F).contains($0.value) }
    var kept = String.UnicodeScalarView()
    kept.append(contentsOf: s.precomposedStringWithCompatibilityMapping.unicodeScalars.filter { !hidden($0) })
    return String(kept).replacingOccurrences(of: "[\u{2018}\u{2019}]", with: "'", options: .regularExpression).replacingOccurrences(of: "[\u{201C}\u{201D}]", with: "\"", options: .regularExpression)
        .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
}
/// Whether the box with the cursor holds exactly this text, and the window in front still has this name (when one is given).
func stillExpected(_ want: [String: Any], _ app: AXUIElement) -> Bool {
    guard let text = want["text"] as? String, !text.isEmpty, let box = focusedEl(app), let now = str(box, kAXValueAttribute), plainText(now) == plainText(text) else { return false }
    guard let title = want["title"] as? String else { return true }
    return attr(app, kAXFocusedWindowAttribute).flatMap { str($0 as! AXUIElement, kAXTitleAttribute) }.map { plainText($0) == plainText(title) } ?? false
}
private func mayType() -> Bool {
    if inBackground { return true }
    let before = pauses
    guard waitForUser(), wrongFront == nil else { return false }
    guard let w = bgWin else { return true }
    if frontPid() != w.pid, let why = borrowVerdict(target: w.app, targetPid: w.pid, frontPid: frontPid(), frontName: NSWorkspace.shared.frontmostApplication?.localizedName) { wrongFront = why; return false }
    if pauses != before, let ok = holdsFocus, !ok() { wrongFront = "the user clicked somewhere else while I was typing, so I stopped partway through the text."; return false }
    return true
}

/// While the real mouse and keyboard are in use: waits until the user has let go of theirs for a second. False when
/// they kept going for a minute; the plan then stops with what's done.
func waitForUser() -> Bool {
    if getppid() == 1 { letGo(); exit(1) } // Jarvis has gone: nobody is left to stop this plan
    guard !inBackground, UserWatch.idle() < 1 else { return true }
    progress(["ev": "pause"])
    pauses += 1
    let until = Date().addingTimeInterval(60)
    while UserWatch.idle() < 1 {
        if Date() > until { userBusy = true; return false }
        Thread.sleep(forTimeInterval: 0.1)
    }
    progress(["ev": "resume"])
    return true
}

/// Whether the list or page at a spot still has somewhere to scroll, by its scroll bar. nil: it doesn't say.
func scrollRoom(_ pid: pid_t, _ p: CGPoint, up: Bool) -> Bool? {
    var hit: AXUIElement?
    guard AXUIElementCopyElementAtPosition(AXUIElementCreateApplication(pid), Float(p.x), Float(p.y), &hit) == .success, var cur = hit else { return nil }
    for _ in 0..<25 {
        if let bar = attr(cur, kAXVerticalScrollBarAttribute), let v = (attr(bar as! AXUIElement, kAXValueAttribute) as? NSNumber)?.doubleValue { return up ? v > 0.001 : v < 0.999 }
        guard let up = attr(cur, kAXParentAttribute) else { return nil }
        cur = up as! AXUIElement
    }
    return nil
}
/// Added to a scroll that moved nothing in the background and may just be at the end.
let NOTHING_MOVED = " (nothing moved: it may already be at the end. If it isn't, this app only scrolls with the real mouse, which needs Drive mode)"

// ---------- being stopped ----------

/// The key or mouse button that is down right now, so it's never left down when the helper is stopped.
var heldKey: CGKeyCode?
var heldMouse: CGPoint?
var heldButton: CGMouseButton = .left
/// A drag is on its way: heldMouse is where it began, and letting go puts the thing back there.
var heldDrag = false
func letGo() {
    if let k = heldKey, let up = CGEvent(keyboardEventSource: src, virtualKey: k, keyDown: false) { up.flags = []; up.post(tap: .cghidEventTap); if let p = bgPid { up.postToPid(p) } }
    let dragging = heldDrag
    heldDrag = false
    if dragging, let p = heldMouse { CGEvent(mouseEventSource: src, mouseType: .leftMouseDragged, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap); Thread.sleep(forTimeInterval: 0.05) }
    if let p = heldMouse { CGEvent(mouseEventSource: src, mouseType: heldButton == .right ? .rightMouseUp : .leftMouseUp, mouseCursorPosition: p, mouseButton: heldButton)?.post(tap: .cghidEventTap) }
    heldKey = nil; heldMouse = nil
}
private var stopSignals: [DispatchSourceSignal] = []
private let stoppedLock = NSLock()
private var stoppedDone: [String] = []
/// What is done so far, for the answer when the plan is cut short: the agent mustn't do it again.
func noteDone(_ d: [String]) { stoppedLock.lock(); stoppedDone = d; stoppedLock.unlock() }
/// Stop (Esc twice, or the Stop button) ends the helper with SIGTERM: it lets go of everything and leaves at once.
func leaveWhenStopped() {
    for sig in [SIGTERM, SIGINT] {
        signal(sig, SIG_IGN)
        let s = DispatchSource.makeSignalSource(signal: sig, queue: .global(qos: .userInteractive))
        s.setEventHandler { letGo(); giveClipBack(); Shot.endTool(); progress(["ev": "return"])
            stoppedLock.lock()
            let o: [String: Any] = ["ok": false, "done": stoppedDone, "error": "Stopped partway: the step it was on may be half done, and nothing after it ran."]
            if let d = try? JSONSerialization.data(withJSONObject: o) { FileHandle.standardOutput.write(d + Data("\n".utf8)) }
            exit(143)
        }
        s.resume()
        stopSignals.append(s)
    }
}

// ---------- a dry run ----------

/// Where each step would act, without touching anything: [{ i, do, label, bounds?, asks?, later?, missing? }].
/// later: it comes after a click, so its place may only exist by then. Nothing is scrolled to look for it.
func dryPlan(_ app: AXUIElement, _ w: Win, _ steps: [[String: Any]]) -> [[String: Any]] {
    let controls = walk(app, w)
    let box = { (f: CGRect) in [Int(f.minX), Int(f.minY), Int(f.width), Int(f.height)] }
    var changed = false
    return steps.enumerated().map { i, s in
        let what = s["do"] as? String ?? ""
        var o: [String: Any] = ["i": i, "do": what]
        var found: AXUIElement?, label = ""
        let byId = (s["id"] as? Int).flatMap { whichControl($0, s["label"] == nil ? nil : Seen(s), controls.map { Seen($0.1) }) }.map { controls[$0] }
        let near = (s["near"] as? String).flatMap { $0.isEmpty ? nil : anchorFrame(app, w, $0) }
        switch what {
        case "click", "press_button", "focus", "set":
            found = byId?.0; label = (byId?.1["label"] as? String) ?? ""
        case "click_text":
            label = s["text"] as? String ?? ""
            let hits = findTextEls(app, w, label, hidden: near != nil, limit: near == nil ? 8 : 200).filter { clickMatch($0.1) }
            let hit = near.map { nearestAfter($0, hits) } ?? hits.first
            found = hit?.0; label = (hit?.1["text"] as? String) ?? label
        case "fill", "choose":
            label = s["field"] as? String ?? ""
            let hit = byId ?? fieldFor(app, w, controls, label, roles: what == "fill" ? FIELD_ROLES : DROP_ROLES)
            found = hit?.0; label = (hit?.1["label"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? label
        case "click_at":
            if let x = s["x"] as? Double, let y = s["y"] as? Double {
                let p = (s["global"] as? Bool) == true ? CGPoint(x: x, y: y) : CGPoint(x: w.x + x, y: w.y + y)
                o["bounds"] = [Int(p.x) - 12, Int(p.y) - 12, 24, 24]
            }
        case "drag":
            let end = { (t: [String: Any]) -> (label: String, box: [Int]?) in
                if let q = t["text"] as? String { let hit = findTextEls(app, w, q, limit: 8).first { clickMatch($0.1) }; return ((hit?.1["text"] as? String) ?? q, (hit?.0).flatMap(frame).map(box)) }
                if let n = t["id"] as? Int, let at = whichControl(n, t["label"] == nil ? nil : Seen(t), controls.map { Seen($0.1) }) { return ((controls[at].1["label"] as? String) ?? "", frame(controls[at].0).map(box)) }
                guard let x = t["x"] as? Double, let y = t["y"] as? Double else { return ("", nil) }
                return (namesAt(w.pid, CGPoint(x: x, y: y)).first ?? "", [Int(x) - 12, Int(y) - 12, 24, 24])
            }
            let from = end(s), to = end(s["to"] as? [String: Any] ?? [:])
            label = from.label
            if let b = from.box, let c = to.box { o["bounds"] = b; o["to"] = ["label": String(to.label.prefix(80)), "bounds": c] } else { o["to"] = ["label": String(to.label.prefix(80))] }
            if dropRisk(to.label) != nil { o["asks"] = true }
        case "key":
            label = s["key"] as? String ?? ""
            // What has the keyboard now only counts until something is clicked.
            if !changed, riskyKey(label, focusOf(focusedEl(app)), app: NSRunningApplication(processIdentifier: w.pid)?.bundleIdentifier, defaultButton: defaultButton(app)) != nil { o["asks"] = true }
        case "type": if !changed { found = focusedEl(app).flatMap { isEditable($0) ? $0 : nil } }
        case "scroll": label = s["direction"] as? String ?? "down"
        default: break
        }
        if let f = found.flatMap(frame) { o["bounds"] = box(f) }
        o["label"] = String(label.prefix(80))
        if let how = s["how"] as? String, how != "single" { o["how"] = how }
        let option = what == "choose" ? (s["option"] as? String ?? s["text"] as? String ?? "") : label
        if ["click", "press_button", "click_text", "choose"].contains(what), risky(option) || (what == "choose" && risky(label) && !(found.map { FIELD_ROLES.contains(axRole($0)) } ?? false)) { o["asks"] = true }
        if let e = found, ["fill", "set", "type"].contains(what), isSecure(e) || (axRole(e) != "AXSearchField" && isSecretField(focusOf(e).label + " " + label)) { o["asks"] = true }
        if o["bounds"] == nil, !["key", "scroll", "wait", "wait_for"].contains(what) { o[changed ? "later" : "missing"] = true }
        if ["click", "press_button", "click_text", "key", "click_at", "choose", "drag"].contains(what) { changed = true }
        return o
    }
}

// ---------- --self-test ----------

func modeChecks(_ check: (String, Bool) -> Void) {
    check("a plan without a mode is Background", planMode([:]) == .background && planMode(["mode": NSNull()]) == .background)
    check("each mode is known", planMode(["mode": "guide"]) == .guide && planMode(["mode": "dry-run"]) == .dryRun && planMode(["mode": "drive"]) == .drive)
    check("an unknown mode is refused", planMode(["mode": "root"]) == nil && planMode(["mode": 3]) == nil)
    let yes: [String: Any] = ["said": [["kind": "delete", "label": "Delete draft"]]]
    let quick: (([String: Any]) -> Bool) = { isQuick(["quick": true], [$0]) }
    // Drive: Esc pressed for the whole Mac is the user's own Stop, so Jarvis ended its own answer (29 December).
    check("Jarvis's own Esc goes to the app alone", appAlone([], "escape"))
    check("other keys, and Esc with others, go the usual way", !appAlone([], "return") && !appAlone(["cmd"], "escape") && !appAlone(["shift"], "tab"))
    // A press that got no clear answer isn't done again when it can have worked: windows opened twice.
    check("a press that worked is done", pressTook(.success) { false })
    check("an app too busy to answer was still pressed", pressTook(.cannotComplete) { false })
    check("a press said to have failed counts when something changed", pressTook(.failure) { true } && !pressTook(.failure) { false })
    check("what can't be pressed wasn't", !pressTook(.actionUnsupported) { true } && !pressTook(.invalidUIElement) { true })
    // Drive: the pointer goes there in view instead of jumping.
    let way = glidePath(from: CGPoint(x: 0, y: 0), to: CGPoint(x: 800, y: 400))
    check("the pointer ends exactly on the spot", way.last == CGPoint(x: 800, y: 400) && glidePath(from: .zero, to: CGPoint(x: 3, y: 0)).last == CGPoint(x: 3, y: 0))
    check("it goes straight there, never back", zip(way, way.dropFirst()).allSatisfy { $0.x < $1.x && $0.y < $1.y } && way.allSatisfy { abs($0.y * 2 - $0.x) < 0.01 })
    check("in small steps, and in under half a second", way.count >= 10 && Double(glidePath(from: .zero, to: CGPoint(x: 6000, y: 3000)).count) * GLIDE_STEP <= 0.5)
    check("already there: no move", glidePath(from: CGPoint(x: 5, y: 5), to: CGPoint(x: 5.5, y: 5)).isEmpty)
    // A real click only where it lands on the thing itself. up: from what is at the spot to the outside; at: where the thing is.
    let row = { (id: Int, press: Bool) in SpotEl(id: id, presses: press) }
    check("on the button, or its picture or words", landsOn(1, up: [row(1, true)], within: []) && landsOn(1, up: [row(7, false), row(1, true)], within: []))
    check("on the button round these words", landsOn(7, up: [row(1, true), row(0, false)], within: [1]))
    check("not on another button inside it", !landsOn(1, up: [row(9, true), row(1, true)], within: []))
    check("not on something else that covers it", !landsOn(1, up: [row(5, false), row(6, false)], within: [2]) && !landsOn(1, up: [], within: [2]))
    check("a click is one press, a double click two that count up", clickEvents(.single).map { $0.count } == [0, 1, 1] && clickEvents(.double).map { $0.count } == [0, 1, 1, 2, 2])
    check("a right click presses the other button", clickEvents(.right).map { $0.type } == [.mouseMoved, .rightMouseDown, .rightMouseUp] && clickEvents(.single).map { $0.type } == [.mouseMoved, .leftMouseDown, .leftMouseUp])
    check("an unknown kind of click is refused", ClickHow(rawValue: "triple") == nil && ClickHow(rawValue: "right") == .right)
    check("a quick plan is only keys, plain scrolling and a click at the pointer", quick(["do": "key", "key": "ctrl+tab"]) && quick(["do": "scroll", "pages": 1.0]) && quick(["do": "click_at", "pointer": true]))
    check("by hand every step starts at once, and only the ones a phone has", isQuick(["hand": true], [["do": "click_at", "x": 1.0], ["do": "type", "text": "x"], ["do": "scroll"], ["do": "key"]]) && !isQuick(["hand": true], [["do": "click_text"]]) && !byHand([:]) && !byHand(["hand": 1.5]))
    check("a hand has a spot only with both numbers", handSpot(["hand": true, "at": [3.0, 4.0]]) == CGPoint(x: 3, y: 4) && handSpot(["hand": true, "at": [3.0]]) == nil && handSpot(["at": [3.0, 4.0]]) == nil)
    let win = { (id: Int, pid: pid_t, x: Double) in Win(id: id, pid: pid, app: "", title: "", x: x, y: 0, w: 100, h: 100) }
    let wins = [win(1, 7, 0), win(2, 7, 200), win(3, 8, 50)]
    check("a finger reaches the window of the app under it", windowUnder(CGPoint(x: 120, y: 5), app: 8, wins)?.id == 3 && windowUnder(CGPoint(x: 250, y: 5), app: 7, wins)?.id == 2)
    check("a menu that sticks out belongs to its app, not to the window behind", windowUnder(CGPoint(x: 140, y: 5), app: 7, wins)?.id == 1)
    check("with no app found, the window that is there", windowUnder(CGPoint(x: 60, y: 5), app: nil, wins)?.id == 1 && windowUnder(CGPoint(x: 900, y: 5), app: nil, wins) == nil)
    check("anything that looks for something reads the window first", !quick(["do": "click_text", "text": "Send"]) && !quick(["do": "click_at", "x": 1.0, "y": 1.0]) && !quick(["do": "scroll", "text": "Inbox"]) && !quick(["do": "scroll", "to_end": true]) && !quick(["do": "type", "text": "x"]) && !isQuick([:], [["do": "key"]]))
    check("a page is most of the window, down is negative, and never more than ten", pageScroll(1, height: 1000) == -850 && pageScroll(-0.5, height: 1000) == 425 && pageScroll(99, height: 100) == -850)
    check("the approved message and the box are compared whole, but not by their quotes or hidden marks", plainText("\u{200E}It\u{2019}s \u{201C}ok\u{201D}\n now\u{2026}") == plainText("it's \"ok\" now...") && plainText("bring 500") != plainText("bring 50") && plainText("caf\u{E9}") == plainText("cafe\u{301}"))
    check("a site is its address, never what comes before an @", siteOf("https://mail.google.com/mail/u/0/#inbox") == "https://mail.google.com" && siteOf("https://mail.google.com@evil.example/") == nil && siteOf("https://mail.google.com.evil.example/") == "https://mail.google.com.evil.example")
    check("an extension is a place of its own, a blank page isn't one", siteOf("chrome-extension://abc/sidepanel.html") == "chrome-extension://abc" && siteOf("about:blank") == nil && siteOf("file:///tmp/a.html") == nil && siteOf(nil) == nil)
    check("a yes covers only what was asked", saidYes(yes, kind: "delete", label: "Delete draft") && !saidYes(yes, kind: "delete", label: "Delete account") && !saidYes(yes, kind: "send", label: "Delete draft") && !saidYes([:], kind: "delete", label: ""))
    check("a yes to one thing isn't a yes to all, even with confirmed beside it", !saidYes(["confirmed": true, "said": [["kind": "send", "label": ""]]], kind: "delete", label: "") && saidYes(["confirmed": true], kind: "delete", label: "x"))
    check("a control whose label changed isn't the one that was allowed", !sameControl(want: "Delete draft", now: "Delete account") && !sameControl(want: "Delete draft", now: nil))
    check("the same label, or none to compare, is", sameControl(want: "Delete draft", now: "Delete draft") && sameControl(want: nil, now: "Anything") && sameControl(want: "", now: "x"))
    let to = Seen(role: "field", label: "To", box: CGRect(x: 400, y: 150, width: 600, height: 24)), cc = Seen(role: "textarea", label: "", box: CGRect(x: 400, y: 200, width: 600, height: 24))
    let body = Seen(role: "textarea", label: "", box: CGRect(x: 400, y: 300, width: 600, height: 400)), pushed = Seen(role: "textarea", label: "", box: CGRect(x: 400, y: 330, width: 600, height: 370))
    check("a box without a name is known by its kind and place, not its number", whichControl(2, body, [to, body]) == 1 && whichControl(2, body, [to, cc, pushed]) == 2 && whichControl(3, body, [to, body]) == 1)
    check("another box without a name is never taken for it", whichControl(2, body, [to, cc]) == nil && whichControl(2, body, [to, to]) == nil && whichControl(2, body, []) == nil)
    check("a named one still has to have its name", whichControl(1, to, [to, cc]) == 0 && whichControl(1, to, [cc, to]) == nil)
    check("nothing to compare: the number, as after a click", whichControl(1, nil, [cc]) == 0 && whichControl(2, nil, [cc]) == nil && whichControl(0, nil, [cc]) == nil)
    check("risky buttons in several languages", ["Delete", "Send message", "Submit", "Post", "Konto löschen", "Cerrar sesion", "Отправить", "删除账户", "Удалить"].allSatisfy(risky))
    check("a bin is known by its whole name", isBin("Trash (3)") && isBin("Papelera") && isBin("Papierkorb") && !isBin("Trash day") && !isBin("Done"))
    check("handing over personal data and emptying a bin", ["Share my contacts", "Empty (3)", "Mover a la papelera"].allSatisfy(risky) && !["Share", "Upload documents", "Empty cart"].contains(where: risky))
    check("ordinary buttons aren't", !["Settings", "Payment history", "Blog post", "Sending tips", "Sign in", "Forward", "Deleted Items", "Kopenhagen"].contains(where: risky))
    check("more languages, and losing unsaved work", ["Usuń", "Gönder", "ชำระเงิน", "מחק", "Don\u{2019}t Save", "Shut Down"].allSatisfy(risky) && !["Zapisz", "Kaydet", "Save", "Restart"].contains(where: risky))
    check("disguised words are read as people see them", ["Ｓｅｎｄ", "Se\u{200B}nd", "Ѕеnd", "send_button", "SUBMİT"].allSatisfy(risky) && riskyWord("Delete post") == "delete")
    let box = Focus(role: "AXTextArea", label: "Message #general", editable: true), plain = Focus(role: "AXTextArea", label: "", editable: true)
    check("Return in a message box sends", riskyKey("return", box, app: nil, defaultButton: nil)?.kind == "send" && riskyKey("Enter", plain, app: "com.apple.MobileSMS", defaultButton: nil)?.kind == "send")
    check("keys in any order and by any name are the same keys", ["return+cmd", "Cmd + Enter", "enter+command"].allSatisfy { riskyKey($0, plain, app: nil, defaultButton: nil)?.kind == "send" }
        && riskyKey("spacebar", Focus(role: "AXButton", label: "Pay now"), app: nil, defaultButton: nil)?.kind == "pay" && riskyKey("back", Focus(role: "AXOutline"), app: nil, defaultButton: nil)?.kind == "delete")
    check("Shift+Return there is a new line", riskyKey("shift+return", box, app: nil, defaultButton: nil) == nil)
    check("Return in a document is a new line", riskyKey("return", plain, app: "com.apple.TextEdit", defaultButton: nil) == nil)
    check("Return in a search field searches", riskyKey("return", Focus(role: "AXTextField", label: "Search messages", editable: true), app: nil, defaultButton: nil) == nil
        && riskyKey("return", Focus(role: "AXSearchField", label: "", editable: true, search: true), app: "com.apple.MobileSMS", defaultButton: nil) == nil)
    check("Cmd+Return in a text box sends", riskyKey("cmd+return", plain, app: "com.google.Chrome", defaultButton: nil)?.kind == "send")
    check("Mail's send shortcut", riskyKey("Command+Shift+D", plain, app: "com.apple.mail", defaultButton: nil)?.kind == "send" && riskyKey("cmd+shift+d", plain, app: "com.apple.TextEdit", defaultButton: nil) == nil)
    check("Return on a dialog's risky button", riskyKey("return", Focus(role: "AXWindow"), app: nil, defaultButton: "Delete")?.kind == "delete" && riskyKey("return", Focus(role: "AXWindow"), app: nil, defaultButton: "OK") == nil)
    check("Space on a risky button", riskyKey("space", Focus(role: "AXButton", label: "Pay now"), app: nil, defaultButton: nil)?.kind == "pay" && riskyKey("space", plain, app: nil, defaultButton: "Delete") == nil)
    check("Delete in a list removes what's selected", riskyKey("delete", Focus(role: "AXOutline"), app: nil, defaultButton: nil)?.kind == "delete" && riskyKey("cmd+backspace", Focus(role: "AXGroup"), app: "com.apple.finder", defaultButton: nil)?.kind == "delete")
    check("Delete in text only deletes text", riskyKey("backspace", plain, app: nil, defaultButton: nil) == nil && riskyKey("cmd+delete", plain, app: nil, defaultButton: nil) == nil && riskyKey("delete", Focus(), app: nil, defaultButton: nil) == nil)
    check("emptying the Trash", riskyKey("cmd+shift+delete", Focus(role: "AXOutline"), app: "com.apple.finder", defaultButton: nil)?.kind == "delete")
    check("other keys are just keys", ["cmd+s", "tab", "a", "down", "escape", "+", ""].allSatisfy { riskyKey($0, box, app: "com.apple.MobileSMS", defaultButton: "Delete") == nil })
    check("quitting and closing need a yes", riskyKey("cmd+q", box, app: nil, defaultButton: nil)?.kind == "quit" && ["cmd+w", "Command+Shift+W", "w+opt+cmd"].allSatisfy { riskyKey($0, plain, app: nil, defaultButton: nil)?.kind == "close" })
    check("typing those letters doesn't", ["q", "w", "shift+w", "ctrl+w", "cmd+e"].allSatisfy { riskyKey($0, plain, app: nil, defaultButton: nil) == nil })
    check("card and code fields", ["Card number", "CVV", "Security code", "Kartennummer", "Numéro de carte", "IBAN", "Verification code", "One-time code", "卡号", "card_number", "ＣＶＣ"].allSatisfy(isSecretField))
    check("fields that only sound like them", !["Card title", "Zip code", "Promo code", "Country code", "Name", "Email", "Business card design", "Discard", "Card", ""].contains(where: isSecretField))
    // Freefall's pull request #3014: a filled card field is a plain text field, so its number went to the AI as "value".
    check("kept back: what a card, code or bank field holds", keepBack("Card number", "4111 1111 1111 1111") && keepBack("CVV", "123") && keepBack("Verification code", "482913") && keepBack("卡号", "1"))
    check("kept back: a card, IBAN or US social security number in any field", keepBack("Number", "4111 1111 1111 1111") && keepBack("", "5555-5555-5555-4444") && keepBack("Notes", "GB82 WEST 1234 5698 7654 32") && keepBack("ID", "123-45-6789"))
    check("not kept back: ordinary fields and numbers", ![("Search", "shoes"), ("City", "Berlin"), ("Quantity", "12"), ("Phone", "+49 170 1234567"), ("ISBN", "9780306406157"), ("Order", "4111 1111 1111 1112"), ("Order", "AB12CDEFGHIJKLMN"), ("Zip code", "10115"), ("Date", "2026-12-24"), ("Card number", " "), ("CVV", "")].contains { keepBack($0.0, $0.1) })
    // #3002: Calculator takes only the first character of a key event, so "2+2=" in one event entered 2.
    check("typing: a key for each character where the app shows no text field", keyChunks("2+2=", each: true) == ["2", "+", "2", "="])
    check("typing: a text field gets a few at a time, never half an emoji", keyChunks(String(repeating: "a", count: 15) + "😀b", each: false) == [String(repeating: "a", count: 15), "😀b"] && keyChunks(String(repeating: "a", count: 33), each: false).map(\.count) == [16, 16, 1])
    let a = { String(repeating: "a", count: $0) }
    check("typing: no piece starts with a line break or a tab, which would be taken for that key and lose the rest", keyChunks(a(16) + "\n- Large language", each: false) == [a(15), "a\n- Large langua", "ge"]
        && keyChunks(a(15) + "\n\nHi", each: false) == [a(14), "a\n\nHi"] && keyChunks(a(16) + "\tb", each: false) == [a(15), "a\tb"])
    check("typing: a break at the very start is a piece of its own", keyChunks("\n\nConcepts: design", each: false) == ["\n", "\n", "Concepts: design"] && keyChunks("\r\nab", each: false) == ["\r\n", "ab"])
    check("typing: nothing is lost", ["", "Grüße, 👨‍👩‍👧‍👦!", "a\r\nb", "\n" + a(16) + String(repeating: "\n", count: 40) + "b"].allSatisfy { t in [true, false].allSatisfy { keyChunks(t, each: $0).joined() == t } })
    var hand = UserMoves()
    let drift = (0..<60).map { i in hand.counts(at: Double(i) * 0.05, CGPoint(x: 100 + (i % 2) * 9, y: 100)) }
    check("steady: a pointer that shakes in place isn't the user", !drift.contains(true))
    check("steady: nor one that creeps", !(0..<60).contains { i in hand.counts(at: 10 + Double(i) * 0.05, CGPoint(x: 200 + i * 2, y: 100)) })
    check("steady: a real move is", (0..<10).contains { i in hand.counts(at: 20 + Double(i) * 0.05, CGPoint(x: 100 + i * 12, y: 100)) })
    check("steady: one jump isn't enough to tell", !hand.counts(at: 40, CGPoint(x: 900, y: 900)))
    check("steady only in Drive mode, and only when asked for", isSteady(["mode": "drive"], "1") && !isSteady(["mode": "background"], "1") && !isSteady(["mode": "drive"], nil) && !isSteady(["mode": "drive"], "0"))
    check("an email's body isn't a message box", !isMessageBox(Focus(role: "AXTextArea", label: "Message Body", editable: true), app: "com.google.Chrome"))
    check("our own events aren't the user's", !UserWatch.isUsers(tag: OUR_EVENTS, moved: false, dx: 0, dy: 0) && UserWatch.isUsers(tag: 0, moved: false, dx: 0, dy: 0))
    check("a nudge of the desk isn't either", !UserWatch.isUsers(tag: 0, moved: true, dx: 1, dy: 1) && UserWatch.isUsers(tag: 0, moved: true, dx: 5, dy: 0))
    let t = Date()
    UserWatch.touched(t)
    check("the pause ends a second after they stop", UserWatch.idle(t.addingTimeInterval(0.4)) < 1 && UserWatch.idle(t.addingTimeInterval(1.1)) >= 1)
}
