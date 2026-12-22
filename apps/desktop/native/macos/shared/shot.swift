// Every picture of the screen is taken here, and nowhere else: that way none goes out with a password field in it
// (mask.swift), with another app in it while Private mode is on, or with Jarvis in it (macOS 14+, ScreenCaptureKit).
// Windows in `keep` still show (the pen strokes being asked about). Older macOS: the screencapture tool, Jarvis and all.
// A picture that may not be taken throws a Mask.Hold, which says why in plain words.
import AppKit
import CoreGraphics
import ImageIO
import ScreenCaptureKit
import UniformTypeIdentifiers

enum Shot {
    private static let ourDir = URL(fileURLWithPath: CommandLine.arguments[0]).resolvingSymlinksInPath().deletingLastPathComponent().path

    /// The program a process runs.
    static func path(_ pid: pid_t) -> String? {
        var buf = [CChar](repeating: 0, count: 4096)
        return proc_pidpath(pid, &buf, UInt32(buf.count)) > 0 ? String(cString: buf) : nil
    }
    /// A Jarvis process: run from the same folder as this helper, or the app itself.
    static func isOurs(_ pid: pid_t) -> Bool {
        if pid == getpid() || pid == getppid() { return true }
        if NSRunningApplication(processIdentifier: pid)?.bundleIdentifier == "com.erictech.jarvis" { return true }
        guard let p = path(pid) else { return false }
        return URL(fileURLWithPath: p).resolvingSymlinksInPath().deletingLastPathComponent().path == ourDir
    }

    // ---------------------------------------------------------------- Private mode

    /// Which apps may be in a picture. The agent gives it to jarvis-hands in the environment and to jarvis-voice as a
    /// command; until that one has heard it, it is `unknown` and takes no pictures.
    enum Only: Equatable { case unknown, everything, app(String) }
    static var only: Only {
        get { onlyLock.lock(); defer { onlyLock.unlock() }; return onlyNow }
        set { onlyLock.lock(); onlyNow = newValue; onlyLock.unlock() }
    }
    private static let onlyLock = NSLock()
    private static var onlyNow = parse(ProcessInfo.processInfo.environment["JARVIS_ONLY_APP"])
    static func parse(_ id: String?) -> Only { (id ?? "").isEmpty ? .everything : .app(id!) }
    /// Whether Private mode leaves this app out.
    static func isOff(_ pid: pid_t) -> Bool {
        switch only {
        case .everything: return false
        case .unknown: return true
        case .app(let id): return NSRunningApplication(processIdentifier: pid)?.bundleIdentifier != id
        }
    }
    /// The one app of Private mode with a window on screen; nil when Private mode is off.
    private static func onlyApp() throws -> pid_t? {
        switch only {
        case .everything: return nil
        case .unknown: throw Mask.Hold.privateUnset
        case .app:
            guard let w = Mask.windowList().first(where: { !isOff($0.pid) }) else { throw Mask.Hold.privateGone }
            return w.pid
        }
    }

    // ---------------------------------------------------------------- the screen

    /// rect: the area in global points (top-left origin); nil = the whole main display. maxPx: the longest side in
    /// pixels. Returns the saved picture's pixel size, or nil when it couldn't be taken (no permission).
    static func capture(_ rect: CGRect?, to file: String, png: Bool, maxPx: Int? = nil, keep: [CGWindowID] = []) throws -> [Int]? {
        guard let img = try image(rect, maxPx: maxPx, keep: keep) ?? plain(rect, maxPx: maxPx) else { return nil }
        return save(img, to: file, png: png) ? [img.width, img.height] : nil
    }

    static func save(_ img: CGImage, to file: String, png: Bool) -> Bool {
        guard let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: file) as CFURL, (png ? UTType.png : UTType.jpeg).identifier as CFString, 1, nil) else { return false }
        CGImageDestinationAddImage(dst, img, png ? nil : [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
        return CGImageDestinationFinalize(dst)
    }

    /// The same picture in memory (nil when it can't). stays: it is only looked at here (finding words on screen) and
    /// never leaves this Mac, so password fields are blacked out where they can be found, and nothing is held for them.
    static func image(_ rect: CGRect?, maxPx: Int? = nil, keep: [CGWindowID] = [], stays: Bool = false) throws -> CGImage? {
        let one = try onlyApp()
        guard #available(macOS 14.0, *) else { return nil }
        return try masked(one.map { .app($0) } ?? .screen(oursToo: false), near: rect, stays: stays) { grab(rect, maxPx, keep, only: one) }
    }

    /// Takes a picture between two searches for password fields, and blacks out what was found.
    private static func masked(_ scope: Mask.Scope, near: CGRect?, stays: Bool, _ take: () throws -> (CGImage, CGRect)?) throws -> CGImage? {
        let ask = { () throws -> [CGRect] in stays ? ((try? Mask.focused(scope)) ?? []) : try Mask.focused(scope) }
        var fields = try ask()
        fields += Mask.others(scope, area: near)
        guard let (img, area) = try take() else { return nil }
        if !stays { fields += try ask() + Mask.others(scope, area: near) } // one may have come up, or moved, while the picture was taken
        guard let out = Mask.paint(img, area: area, fields) else { throw Mask.Hold.unplaced }
        return out
    }

    @available(macOS 14.0, *)
    private static func grab(_ rect: CGRect?, _ maxPx: Int?, _ keep: [CGWindowID], only: pid_t?) -> (CGImage, CGRect)? {
        let done = DispatchSemaphore(value: 0)
        let box = Box()
        SCShareableContent.getExcludingDesktopWindows(false, onScreenWindowsOnly: true) { content, _ in
            guard let content else { _ = done.signal(); return }
            let display = rect.map { r in
                content.displays.first { $0.frame.contains(CGPoint(x: r.midX, y: r.midY)) } ?? content.displays.first { $0.frame.intersects(r) }
            } ?? content.displays.first { $0.displayID == CGMainDisplayID() }
            guard let display else { _ = done.signal(); return }
            let whole = CGRect(origin: .zero, size: display.frame.size)
            let area = rect.map { $0.offsetBy(dx: -display.frame.minX, dy: -display.frame.minY).intersection(whole) } ?? whole
            guard area.width >= 1, area.height >= 1 else { _ = done.signal(); return }
            // Private mode names what may show; otherwise everything but Jarvis does.
            let filter = only.map { pid in SCContentFilter(display: display, including: content.windows.filter { $0.owningApplication?.processID == pid || keep.contains($0.windowID) }) }
                ?? SCContentFilter(display: display, excludingApplications: content.applications.filter { isOurs($0.processID) },
                                   exceptingWindows: content.windows.filter { keep.contains($0.windowID) })
            let scale = Double(CGDisplayCopyDisplayMode(display.displayID)?.pixelWidth ?? display.width) / Double(max(1, display.width))
            var w = area.width * scale, h = area.height * scale
            if let maxPx, max(w, h) > CGFloat(maxPx) { let k = CGFloat(maxPx) / max(w, h); w *= k; h *= k }
            let cfg = SCStreamConfiguration()
            cfg.sourceRect = area
            cfg.width = max(1, Int(w.rounded()))
            cfg.height = max(1, Int(h.rounded()))
            cfg.showsCursor = false
            box.area = area.offsetBy(dx: display.frame.minX, dy: display.frame.minY)
            SCScreenshotManager.captureImage(contentFilter: filter, configuration: cfg) { img, _ in
                box.image = img
                _ = done.signal()
            }
        }
        guard done.wait(timeout: .now() + 4) == .success, let img = box.image else { return nil }
        return (img, box.area)
    }

    private final class Box: @unchecked Sendable { var image: CGImage?; var area = CGRect.zero }

    // ---------------------------------------------------------------- the screencapture tool

    private static func tool(_ args: [String], whileRunning: () -> Void = {}) -> Bool {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        p.arguments = args
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return false }
        toolLock.lock(); running = (p, args.last ?? ""); toolLock.unlock()
        defer { toolLock.lock(); running = nil; toolLock.unlock() }
        while p.isRunning { whileRunning(); usleep(8000) }
        return p.terminationStatus == 0
    }
    /// The helper is being stopped: its tool goes too (the crosshair would stay), and so does the picture it was making.
    static func endTool() {
        toolLock.lock(); defer { toolLock.unlock() }
        guard let (p, file) = running else { return }
        p.terminate()
        p.waitUntilExit()
        if file.hasPrefix(NSTemporaryDirectory()) { try? FileManager.default.removeItem(atPath: file) }
    }
    private static let toolLock = NSLock()
    private static var running: (Process, String)?
    /// The tool only writes files, so its picture sits in the user's own temp folder until it is read, masked or not used.
    private static func viaFile(_ args: [String], jpg: Bool = false, maxPx: Int? = nil) -> CGImage? {
        let file = NSTemporaryDirectory() + "jarvis-look-\(getpid()).\(jpg ? "jpg" : "png")"
        defer { try? FileManager.default.removeItem(atPath: file) }
        guard tool(["-x", "-t", jpg ? "jpg" : "png"] + args + [file]) else { return nil }
        return load(file, maxPx: maxPx)
    }
    /// Decoded at once: the picture would otherwise be read from the file later, after it's gone.
    static func load(_ file: String, maxPx: Int? = nil) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
              let w = props[kCGImagePropertyPixelWidth] as? Int, let h = props[kCGImagePropertyPixelHeight] as? Int else { return nil }
        if let maxPx, max(w, h) > maxPx {
            return CGImageSourceCreateThumbnailAtIndex(src, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: maxPx,
                                                                kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceShouldCacheImmediately: true] as CFDictionary)
        }
        return CGImageSourceCreateImageAtIndex(src, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary)
    }

    /// The screen on older macOS. Everything shows in it, so not in Private mode.
    private static func plain(_ rect: CGRect?, maxPx: Int?) throws -> CGImage? {
        if try onlyApp() != nil { if #available(macOS 14.0, *) { return nil }; throw Mask.Hold.privateOld }
        let area = (rect ?? CGDisplayBounds(CGMainDisplayID())).integral
        let at = "\(Int(area.minX)),\(Int(area.minY)),\(Int(area.width)),\(Int(area.height))"
        return try masked(.screen(oursToo: true), near: rect, stays: false) { viaFile(["-R", at], maxPx: maxPx).map { ($0, area) } }
    }

    /// One window, even behind others. place: what the picture covers, from its size in pixels, and whether that is certain.
    static func window(_ id: Int, pid: pid_t, jpg: Bool, maxPx: Int? = nil, stays: Bool = false, place: (_ px: [Int]) -> (area: CGRect, sure: Bool)) throws -> CGImage? {
        if isOff(pid) { throw only == .unknown ? Mask.Hold.privateUnset : .privateGone }
        var sure = true
        let out = try masked(.app(pid), near: nil, stays: stays) {
            guard let img = viaFile(["-o", "-l", String(id)], jpg: jpg, maxPx: maxPx) else { return nil }
            let p = place([img.width, img.height])
            sure = p.sure
            return (img, p.area)
        }
        // Not the shape of its window (an effect, a sheet hanging out): a black box could land beside the field.
        if !sure, !stays, try !(Mask.focused(.app(pid)) + Mask.others(.app(pid), area: nil)).isEmpty { throw Mask.Hold.unplaced }
        return out
    }

    // ---------------------------------------------------------------- an area the user picks

    /// macOS' own crosshair. It doesn't say where the area was, so the mouse is followed; when that fits the picture's
    /// size, the area is taken again the normal way. Otherwise its own picture is used, if no password field is in view.
    /// False: they pressed Esc.
    static func pick(to file: String) throws -> Bool {
        if only == .unknown { throw Mask.Hold.privateUnset }
        var drag = Drag()
        let raw = NSTemporaryDirectory() + "jarvis-pick-\(getpid()).png" // unmasked: never under the name the caller knows
        defer { try? FileManager.default.removeItem(atPath: raw) }
        _ = tool(["-i", "-s", "-x", "-t", "png", raw]) {
            drag.feed(down: CGEventSource.buttonState(.combinedSessionState, button: .left), at: CGEvent(source: nil)?.location ?? .zero)
        }
        guard FileManager.default.fileExists(atPath: raw) else { return false }
        guard let img = load(raw) else { throw Mask.Hold.unplaced }
        if let area = drag.area(px: [img.width, img.height], scale: scale(at: drag.to)), try capture(area, to: file, png: true) != nil { return true }
        if only != .everything { throw Mask.Hold.privatePlace }
        guard try Mask.focused(.screen(oursToo: true)).isEmpty, Mask.others(.screen(oursToo: true), area: nil).isEmpty else { throw Mask.Hold.unplaced }
        return save(img, to: file, png: true)
    }
    private static func scale(at p: CGPoint) -> Double {
        var id: CGDirectDisplayID = 0, n: UInt32 = 0
        guard CGGetDisplaysWithPoint(p, 1, &id, &n) == .success, n > 0, let mode = CGDisplayCopyDisplayMode(id) else { return 1 }
        return Double(mode.pixelWidth) / Double(max(1, mode.width))
    }

    /// The last drag of the mouse, and the area it spans if a picture of that size can have come from it. Moving the
    /// area with Space, or drawing it from its middle with Option, gives another size and so no area.
    struct Drag {
        var from = CGPoint.zero, to = CGPoint.zero
        private var held = false
        init() {}
        mutating func feed(down: Bool, at p: CGPoint) {
            if down && !held { from = p }
            if down || held { to = p }
            held = down
        }
        func area(px: [Int], scale: Double) -> CGRect? {
            let r = CGRect(x: min(from.x, to.x), y: min(from.y, to.y), width: abs(to.x - from.x), height: abs(to.y - from.y))
            guard px.count == 2, scale > 0, r.width >= 1, r.height >= 1, abs(Double(px[0]) / scale - r.width) <= 3, abs(Double(px[1]) / scale - r.height) <= 3 else { return nil }
            return r
        }
    }

    /// Whether a picture can really be taken (the permission can read as given and not work yet). It is thrown away.
    static func works() -> Bool {
        let file = NSTemporaryDirectory() + "jarvis-screencheck-\(getpid()).jpg"
        defer { try? FileManager.default.removeItem(atPath: file) }
        return tool(["-x", "-t", "jpg", file]) && ((try? FileManager.default.attributesOfItem(atPath: file))?[.size] as? Int ?? 0) > 0
    }
}
