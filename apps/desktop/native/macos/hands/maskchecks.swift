// The self-test of what keeps passwords and other apps out of pictures (shared/mask.swift, shared/shot.swift).
// Apps are made up here, so every answer and every error can be tried without a screen.
import AppKit
import ApplicationServices

/// A made-up element. An attribute left out is absent; `fails` makes one of them an error.
private final class Node {
    var role: String, sub: String?, frame: CGRect?, kids: [Node], focus: Node?, caret: Node?, searchable: Bool
    var fails: [String: AXError] = [:]
    weak var up: Node?
    init(_ role: String, sub: String? = nil, frame: CGRect? = nil, kids: [Node] = [], focus: Node? = nil, caret: Node? = nil, searchable: Bool = false, fails: [String: AXError] = [:]) {
        self.role = role; self.sub = sub; self.frame = frame; self.kids = kids; self.focus = focus; self.caret = caret; self.searchable = searchable; self.fails = fails
        kids.forEach { $0.up = self }
    }
    var all: [Node] { kids + kids.flatMap { $0.all } }
}
private func read<T>(_ n: Node, _ name: String, _ v: T?) -> Mask.Read<T> { n.fails[name].map { .failed($0) } ?? v.map { .value($0) } ?? .absent }
private func ops(clock: @escaping () -> Double = { 0 }) -> Mask.Ops<Node> {
    Mask.Ops(focused: { read($0, "focus", $0.focus) }, role: { read($0, "role", $0.role) }, subrole: { read($0, "sub", $0.sub) }, frame: { read($0, "frame", $0.frame) },
             caret: { read($0, "caret", $0.caret) }, parent: { read($0, "up", $0.up) }, children: { read($0, "kids", $0.kids) },
             search: { n in read(n, "search", n.searchable ? n.all.filter { $0.role == "AXTextField" } : nil) }, same: { $0 === $1 }, now: clock)
}

func maskChecks(_ check: (String, Bool) -> Void) {
    let box = CGRect(x: 100, y: 50, width: 200, height: 20), ax = ops()
    let password = { (fails: [String: AXError]) in Node("AXTextField", sub: "AXSecureTextField", frame: box, fails: fails) }
    let plain = { Node("AXTextField", frame: box) }
    let app = { (f: Node?) in Node("AXApplication", focus: f) }
    let field = { (f: Node?) in Mask.focusedField(app(f), ax) }

    check("mask: a password field in use is found", field(password([:])) == .secure(box))
    check("mask: by its role too", field(Node("AXSecureTextField", frame: box)) == .secure(box))
    check("mask: an ordinary field is none", field(plain()) == .none)
    check("mask: nothing in use is none", field(nil) == .none)
    for e in [AXError.cannotComplete, .failure, .invalidUIElement, .notImplemented, .illegalArgument] {
        check("mask: no picture when the app answers with error \(e.rawValue)", Mask.focusedField(Node("AXApplication", fails: ["focus": e]), ax) == .hold(.unknown))
        check("mask: nor when the field's kind can't be read (\(e.rawValue))", field(password(["sub": e])) == .hold(.unknown))
    }
    check("mask: Accessibility off is its own reason", Mask.focusedField(Node("AXApplication", fails: ["focus": .apiDisabled]), ax) == .hold(.noAccess))
    check("mask: a password field without a place", field(Node("AXSecureTextField")) == .hold(.noBounds))
    check("mask: or whose place can't be read", field(password(["frame": .cannotComplete])) == .hold(.noBounds))
    for r in [CGRect(x: 1, y: 1, width: 0, height: 10), CGRect(x: CGFloat.nan, y: 1, width: 5, height: 5), CGRect(x: 1, y: 1, width: CGFloat.infinity, height: 5)] {
        check("mask: or with a place that isn't one (\(r.width))", field(Node("AXSecureTextField", frame: r)) == .hold(.noBounds))
    }

    // Web pages, which may only say "the page" has the keyboard.
    check("mask: a page that shows nothing", field(Node("AXWebArea")) == .hold(.pageHidden))
    let p1 = password([:])
    check("mask: the page names the field", field(Node("AXWebArea", kids: [p1], focus: p1)) == .secure(box))
    let text = Node("AXStaticText"), p2 = Node("AXTextField", sub: "AXSecureTextField", frame: box, kids: [Node("AXGroup", kids: [text])])
    check("mask: the caret is inside a password field", field(Node("AXWebArea", kids: [p2], caret: text)) == .secure(box))
    let p3 = password([:]), inner = Node("AXWebArea", kids: [p3], focus: p3)
    check("mask: a sign-in form in a page inside the page", field(Node("AXWebArea", kids: [inner], focus: inner)) == .secure(box))
    check("mask: a page that won't say, with a password field", field(Node("AXWebArea", kids: [plain(), password([:])])) == .hold(.page))
    check("mask: the same, asked by search", field(Node("AXWebArea", kids: [plain(), password([:])], searchable: true)) == .hold(.page))
    check("mask: a page that won't say, without one", field(Node("AXWebArea", kids: [plain()])) == .none)
    check("mask: a page that can't be read", field(Node("AXWebArea", kids: [plain()], fails: ["search": .cannotComplete])) == .hold(.page))
    check("mask: a caret that can't be read", field(Node("AXWebArea", kids: [plain()], fails: ["caret": .cannotComplete])) == .hold(.unknown))
    check("mask: a page too large to check", field(Node("AXWebArea", kids: (0..<3100).map { _ in Node("AXGroup") })) == .hold(.pageTooLarge))
    check("mask: a page nested too deep", { var n = Node("AXWebArea", kids: [plain()]); for _ in 0..<5 { n = Node("AXWebArea", kids: [n], focus: n) }; return field(n) == .hold(.page) }())

    // The other fields on screen.
    let far = CGRect(x: 10, y: 500, width: 80, height: 20)
    let window = Node("AXWindow", kids: [Node("AXGroup", kids: [plain(), password([:])]), Node("AXWebArea", kids: [Node("AXWebArea", kids: [Node("AXSecureTextField", frame: far)])])])
    check("mask: every password field in a window is found", Set(Mask.scan([window], ax).fields.map { $0.minY }) == [50, 500])
    check("mask: one found twice counts once", Mask.scan([Node("AXWebArea", kids: [password([:])], searchable: true)], ax).fields.count == 1)
    var t = 0.0
    check("mask: the search ends when its time is up", Mask.scan([Node("AXWindow", kids: (0..<500).map { _ in Node("AXGroup") })], ops(clock: { t += 0.01; return t })).fields.isEmpty && t < 1)

    // Blacking out: a white picture of an area that starts at (100, 100), two pixels to a point.
    let area = CGRect(x: 100, y: 100, width: 100, height: 50)
    let ctx = CGContext(data: nil, width: 200, height: 100, bitsPerComponent: 8, bytesPerRow: 800, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: 200, height: 100))
    let white = ctx.makeImage()!
    func dark(_ img: CGImage?, _ x: Int, _ y: Int) -> Bool? {
        guard let img, let c = CGContext(data: nil, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        c.draw(img, in: CGRect(x: -x, y: y - img.height + 1, width: img.width, height: img.height))
        return c.data!.load(as: UInt8.self) < 40
    }
    let done = Mask.paint(white, area: area, [CGRect(x: 120, y: 110, width: 30, height: 10)])
    check("mask: the field is black in the picture", dark(done, 40, 20) == true && dark(done, 70, 30) == true && dark(done, 99, 39) == true)
    check("mask: and the rest isn't", dark(done, 20, 30) == false && dark(done, 120, 30) == false && dark(done, 70, 60) == false && dark(done, 70, 5) == false)
    check("mask: the picture keeps its size", done?.width == 200 && done?.height == 100)
    check("mask: a field outside the area changes nothing", Mask.paint(white, area: area, [CGRect(x: 400, y: 400, width: 9, height: 9)]) === white)

    // Which app has the keyboard when macOS won't say.
    let on = { (pid: pid_t, system: Bool) in Mask.OnScreen(pid: pid, system: system, bounds: .zero) }
    check("mask: the front app under the menu bar and Jarvis is on top", Mask.onTop(5, [on(1, true), on(2, false), on(5, false)], isOurs: { $0 == 2 }))
    check("mask: under another app's panel it isn't", !Mask.onTop(5, [on(9, false), on(5, false)], isOurs: { _ in false }))
    check("mask: with no window it isn't", !Mask.onTop(5, [], isOurs: { _ in false }))

    // Where a picked area was.
    func drag(_ pts: [(Bool, Double, Double)]) -> Shot.Drag { var d = Shot.Drag(); pts.forEach { d.feed(down: $0.0, at: CGPoint(x: $0.1, y: $0.2)) }; return d }
    let down = drag([(false, 0, 0), (true, 10, 20), (true, 60, 70), (false, 110, 220), (false, 500, 500)])
    check("area: from where the mouse went down to where it came up", down.area(px: [200, 400], scale: 2) == CGRect(x: 10, y: 20, width: 100, height: 200))
    check("area: dragged up and to the left", drag([(true, 110, 220), (false, 10, 20)]).area(px: [200, 400], scale: 2) == CGRect(x: 10, y: 20, width: 100, height: 200))
    check("area: not when the picture has another size", down.area(px: [260, 400], scale: 2) == nil)
    check("area: the last of two drags counts", drag([(true, 0, 0), (false, 50, 50), (true, 10, 20), (false, 110, 220)]).area(px: [200, 400], scale: 2)?.minX == 10)
    check("area: a click is none", drag([(true, 10, 20), (false, 10, 20)]).area(px: [0, 0], scale: 2) == nil)
    check("area: a window's picture has its shape", sameShape(CGRect(x: 0, y: 0, width: 1000, height: 500), [1568, 784]) && !sameShape(CGRect(x: 0, y: 0, width: 1000, height: 500), [1568, 900]))

    check("mask: a page with something in it is noticed, an empty one isn't", Mask.scan([Node("AXWebArea", kids: [Node("AXGroup")])], ax).page && !Mask.scan([Node("AXWebArea")], ax).page)

    // What is on top at a spot: windows front to back, app 1 behind app 2, with Jarvis (9) and the Dock (8) above both.
    let at = { (pid: pid_t, r: CGRect) in Mask.OnScreen(pid: pid, system: pid == 8, bounds: r) }, full = CGRect(x: 0, y: 0, width: 1000, height: 1000)
    let stack = [at(9, full), at(8, full), at(2, CGRect(x: 0, y: 0, width: 100, height: 100)), at(1, CGRect(x: 0, y: 0, width: 500, height: 500))]
    let top = { (x: Double, y: Double) in Mask.isTop(at: CGPoint(x: x, y: y), stack, mine: { $0 == 1 }, ours: { $0 == 9 }) }
    check("private: a spot another app covers isn't its app's", !top(50, 50))
    check("private: a spot only its app has is", top(300, 300))
    check("private: a spot with no window isn't", !top(800, 800))
    check("private: keys that lead out of the app", ["cmd+space", "Cmd + Tab", "cmd+shift+tab", "ctrl+up", "ctrl+left", "ctrl+2", "f3", "cmd+shift+4", "cmd+shift+q", "ctrl+cmd+q", "cmd+opt+esc"].allSatisfy(leavesApp))
    check("private: keys that stay in it", ["cmd+t", "cmd+s", "tab", "space", "return", "ctrl+a", "cmd+left", "opt+left", "cmd+1", "f5", "shift+tab", "cmd+w"].allSatisfy { !leavesApp($0) })

    // Private mode.
    let was = Shot.only
    defer { Shot.only = was }
    check("private: nothing given is every app", Shot.parse(nil) == .everything && Shot.parse("") == .everything)
    Shot.only = .everything
    check("private: off leaves no app out", !Shot.isOff(1))
    Shot.only = .unknown
    check("private: before it is known every app is left out", Shot.isOff(getpid()))
    Shot.only = Shot.parse("com.example.not-running")
    check("private: other apps are left out", Shot.isOff(getpid()) && Shot.isOff(1))
    check("private: their windows aren't listed", windows().isEmpty && resolveWin("front") == nil && resolveWin("app:Finder") == nil)
    let held = { (take: () throws -> Any?) -> Mask.Hold? in do { _ = try take(); return nil } catch { return error as? Mask.Hold } }
    check("private: its window gone, no picture of the screen", held { try Shot.image(nil) } == .privateGone)
    check("private: nor to look at here", held { try Shot.image(nil, stays: true) } == .privateGone)
    check("private: nor of another app's window", held { try Shot.window(1, pid: 1, jpg: true) { _ in (.zero, true) } } == .privateGone)

    let wide = CGContext(data: nil, width: 2940, height: 1666, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!.makeImage()!
    check("shrunk: the longest side fits and the shape stays", Shot.shrunk(wide, 1568).map { $0.width == 1568 && $0.height == 889 } == true)
    check("shrunk: a small picture is left alone", Shot.shrunk(wide, 4000)?.width == 2940 && Shot.shrunk(wide, nil)?.width == 2940)

    // Password managers: their windows, and the parts of them that show.
    let vault = { (id: String?, app: String?, title: String?) in Vaults.matches(bundle: id, app: app, title: title) }
    check("vault: known by its id or its name", vault("com.1password.1password", nil, nil) && vault("com.apple.Passwords", "Passwords", nil) && vault(nil, "1Password 8", nil) && vault("org.x", "KeePassXC", nil) && vault(nil, "SecurityAgent", nil))
    check("vault: Keeper, Enpass, NordPass and Password Safe too", ["Keeper Password Manager", "Enpass", "NordPass", "NordPass Password Manager", "pwSafe", "Password Safe"].allSatisfy { vault(nil, $0, nil) } && !vault(nil, "Keeper", nil) && !vault(nil, "NordVPN", nil))
    check("vault: the Passwords pane of System Settings, not the others", vault("com.apple.systempreferences", "System Settings", "Passwords") && !vault("com.apple.systempreferences", "System Settings", "Wi-Fi"))
    check("vault: other apps aren't", !vault("com.apple.Safari", "Safari", "Passwords") && !vault(nil, nil, nil) && !vault("com.apple.TextEdit", "TextEdit", "1Password.txt"))
    // Apps the user hid are treated the same.
    let hiddenBefore = Vaults.hidden
    Vaults.hidden = Vaults.parse("com.example.bank,com.Example.Mail, ,a b")
    check("hidden: only real app ids are taken", Vaults.hidden == ["com.example.bank", "com.example.mail"] && Vaults.parse(nil).isEmpty && Vaults.parse("").isEmpty)
    check("hidden: known by its id, whatever its name", vault("com.example.bank", "My Bank", nil) && vault("com.example.MAIL", nil, nil) && !vault("com.example.other", "com.example.bank", nil))
    if let me = NSWorkspace.shared.runningApplications.first(where: { $0.bundleIdentifier == "com.apple.finder" }) {
        Vaults.hidden = ["com.apple.finder"]
        check("hidden: why there is no picture, and no clicks", Vaults.hold(me.processIdentifier, []) == .hiddenApp && handsOff(me.processIdentifier)?.contains("the user hid") == true)
        check("hidden: its windows have no titles", windows().allSatisfy { $0.pid != me.processIdentifier || $0.title.isEmpty })
        Vaults.hidden = []
        check("hidden: shown again", Vaults.hold(me.processIdentifier, []) == nil && handsOff(me.processIdentifier) == nil)
    }
    Vaults.hidden = hiddenBefore
    let win = { (vault: Bool, covers: Bool, r: CGRect) in Vaults.Seen(pid: 1, vault: vault, covers: covers, bounds: r) }
    let v = CGRect(x: 100, y: 100, width: 200, height: 100)
    check("vault: all of it when nothing is over it", Vaults.rects([win(true, true, v)]) == [v])
    check("vault: nothing when a window hides it", Vaults.rects([win(false, true, v.insetBy(dx: -5, dy: -5)), win(true, true, v)]).isEmpty)
    check("vault: a see-through window doesn't hide it, nor one behind it", Vaults.rects([win(false, false, v), win(true, true, v), win(false, true, v)]) == [v])
    let part = Vaults.rects([win(false, true, CGRect(x: 0, y: 0, width: 200, height: 500)), win(true, true, v)])
    check("vault: only the part that shows", part == [CGRect(x: 200, y: 100, width: 100, height: 100)])
    let hole = Vaults.visible(v, [CGRect(x: 150, y: 120, width: 50, height: 20)])
    check("vault: round a window in its middle, nothing twice", hole.count == 4 && hole.reduce(0) { $0 + $1.width * $1.height } == 200 * 100 - 50 * 20)

    // Watching the screen in a Live call.
    check("watch: the first look is a change, the same screen isn't", Watch.changed(nil, [1, 2]) && !Watch.changed([1, 2], [1, 2]))
    check("watch: a question may say how large, within reason", Watch.question("look") == (false, Watch.maxPx) && Watch.question("fresh 2000") == (true, 2000) && Watch.question("look 99999") == (false, 2560) && Watch.question("look x") == (false, Watch.maxPx))
    check("watch: noise isn't a change, one clear spot is", !Watch.changed([100, 100], [110, 90]) && Watch.changed([100, 100], [100, 130]))
    check("watch: another screen size is", Watch.changed([1, 2], [1, 2, 3]))

    // Apple's screenshot tool can hang once its picture is saved (Spotlight stuck: 54 s for each picture). sh stands in for it.
    let dir = NSTemporaryDirectory() + "jarvis-toolcheck-\(getpid())"
    try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(atPath: dir) }
    let ready = dir + "/ready.png", file = dir + "/out.png"
    let dot = CGContext(data: nil, width: 8, height: 8, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!.makeImage()!
    _ = Shot.save(dot, to: ready, png: true)
    let tool = { (script: String, limit: Double?) -> (ok: Bool, secs: Double, picture: Bool) in
        try? FileManager.default.removeItem(atPath: file)
        let t = ProcessInfo.processInfo.systemUptime
        let ok = Shot.tool(["-c", script, "sh", ready, file], limit: limit, exe: "/bin/sh")
        return (ok, ProcessInfo.processInfo.systemUptime - t, Shot.load(file) != nil)
    }
    let hung = tool("cp \"$1\" \"$2\"; exec sleep 20", nil), silent = tool("exec sleep 20", 0.5), half = tool("head -c 60 \"$1\" > \"$2\"; exec sleep 20", 0.8)
    check("tool: a saved picture is used though the tool hangs", hung.ok && hung.picture && hung.secs < 3)
    check("tool: with no picture it is given up at its limit", !silent.ok && silent.secs < 3)
    check("tool: half a picture isn't one", !half.ok && half.secs < 3)
    let fine = tool("cp \"$1\" \"$2\"", nil)
    check("tool: one that ends by itself is fine", fine.ok && fine.picture)
    check("tool: one that fails is a failure", !tool("exit 1", nil).ok)
}
