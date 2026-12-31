// Every picture of the screen is taken here, and nowhere else: that way none goes out with a password field in it
// (mask.swift) or a password manager or an app the user hid in it (vaults.swift), with another app in it while Private mode is on, or with Jarvis in it (macOS 14+, ScreenCaptureKit).
// Only a linked phone sees Jarvis' own windows (`cards`, and Live, its video): it shows the user their own screen, and no AI gets it.
// Windows in `keep` still show (the pen strokes being asked about). Older macOS: the screencapture tool, Jarvis and all.
// A picture that may not be taken throws a Mask.Hold, which says why in plain words.
import AppKit
import CoreGraphics
import CoreMedia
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
        if let id = NSRunningApplication(processIdentifier: pid)?.bundleIdentifier, ["io.github.kennycen.jarvis", "com.erictech.jarvis"].contains(id) { return true } // the second is its ID up to 0.2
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
    static func capture(_ rect: CGRect?, to file: String, png: Bool, maxPx: Int? = nil, keep: [CGWindowID] = [], cards: Bool = false) throws -> [Int]? {
        guard let img = try image(rect, maxPx: maxPx, keep: keep, cards: cards) ?? plain(rect, maxPx: maxPx) else { return nil }
        return save(img, to: file, png: png) ? [img.width, img.height] : nil
    }

    static func save(_ img: CGImage, to file: String, png: Bool) -> Bool {
        guard let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: file) as CFURL, (png ? UTType.png : UTType.jpeg).identifier as CFString, 1, nil) else { return false }
        CGImageDestinationAddImage(dst, img, png ? nil : [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
        return CGImageDestinationFinalize(dst)
    }

    /// The same picture in memory (nil when it can't). stays: it is only looked at here (finding words on screen) and
    /// never leaves this Mac, so password fields are blacked out where they can be found, and nothing is held for them.
    /// cards: with Jarvis' own windows in it, for a phone. Never in Private mode: that shows one app.
    static func image(_ rect: CGRect?, maxPx: Int? = nil, keep: [CGWindowID] = [], stays: Bool = false, cards: Bool = false) throws -> CGImage? {
        let one = try onlyApp()
        guard #available(macOS 14.0, *) else { return nil }
        return try masked(one.map { .app($0) } ?? .screen(oursToo: cards), near: rect, stays: stays) { grab(rect, maxPx, keep, only: one, cards: cards) }
    }

    /// The main display as a tiny grey picture, to see whether anything changed (watch.swift). Nothing is blacked out in
    /// it, so it never leaves this program. nil when it can't be taken.
    @available(macOS 14.0, *)
    static func glance(cards: Bool = false) throws -> [UInt8]? {
        guard let (img, _) = grab(nil, 160, [], only: try onlyApp(), cards: cards) else { return nil }
        var px = [UInt8](repeating: 0, count: img.width * img.height)
        let ok = px.withUnsafeMutableBytes { b -> Bool in
            guard let ctx = CGContext(data: b.baseAddress, width: img.width, height: img.height, bitsPerComponent: 8, bytesPerRow: img.width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
            ctx.draw(img, in: CGRect(x: 0, y: 0, width: img.width, height: img.height))
            return true
        }
        return ok ? px : nil
    }
    static func jpeg(_ img: CGImage, quality: Double = 0.8) -> Data? {
        let d = NSMutableData()
        guard let dst = CGImageDestinationCreateWithData(d, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(dst, img, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
        return CGImageDestinationFinalize(dst) ? d as Data : nil
    }

    /// Takes a picture between two searches for password fields and password managers, and blacks out what was found.
    private static func masked(_ scope: Mask.Scope, near: CGRect?, stays: Bool, _ take: () throws -> (CGImage, CGRect)?) throws -> CGImage? {
        let ask = { () throws -> [CGRect] in stays ? ((try? Mask.focused(scope)) ?? []) : try Mask.focused(scope) }
        let vaults = { () throws -> [CGRect] in
            let list = Vaults.onScreen()
            switch scope {
            case .screen: return Vaults.rects(list)
            case .app(let pid): if let why = Vaults.hold(pid, list) { throw why }; return []
            }
        }
        var fields = try vaults() + ask()
        fields += Mask.others(scope, area: near)
        guard let (img, area) = try take() else { return nil }
        fields += try vaults()
        if !stays { fields += try ask() + Mask.others(scope, area: near) } // one may have come up, or moved, while the picture was taken
        guard let out = Mask.paint(img, area: area, fields) else { throw Mask.Hold.unplaced }
        return out
    }

    @available(macOS 14.0, *)
    private static func grab(_ rect: CGRect?, _ maxPx: Int?, _ keep: [CGWindowID], only: pid_t?, cards: Bool = false) -> (CGImage, CGRect)? {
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
            // Private mode names what may show; otherwise everything but Jarvis does (and Jarvis too, with cards).
            let filter = only.map { pid in SCContentFilter(display: display, including: content.windows.filter { $0.owningApplication?.processID == pid || keep.contains($0.windowID) }) }
                ?? SCContentFilter(display: display, excludingApplications: cards ? [] : content.applications.filter { isOurs($0.processID) },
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

    // ---------------------------------------------------------------- the screen as it moves, for a phone

    /// The main display as macOS draws it, for a phone's live screen (hands/stream.swift). What macOS hands over stays in
    /// here; only `take` gives a picture out, with everything black that has to be:
    /// - password managers, hidden apps and the field with the keyboard: looked for after every picture, and what the look
    ///   before it found counts too. When the field can't be checked there is no picture, as for a still one.
    /// - other password fields: searched for over and over beside the pictures, as a search takes longer than a picture. One
    ///   that has just come up or moved can show for about half a second. The owner chose that for the phone (30 December
    ///   2026); pictures for an AI wait for the search.
    @available(macOS 14.0, *)
    final class Live: NSObject, SCStreamOutput, SCStreamDelegate {
        /// The display, in global points.
        let area = CGDisplayBounds(CGMainDisplayID())
        private let display = CGMainDisplayID(), one: pid_t?, lock = NSLock(), dirty = DispatchSemaphore(value: 0), onChange: () -> Void
        private var stream: SCStream?, raw: CVPixelBuffer?, rawAt = 0.0, over = false
        private var fields: [CGRect]?, before: (vaults: [CGRect], field: [CGRect])?

        /// onChange: there is something new to take, or it ended.
        init(onChange: @escaping () -> Void) throws { one = try Shot.onlyApp(); self.onChange = onChange; super.init() }
        private var scope: Mask.Scope { one.map { .app($0) } ?? .screen(oursToo: true) }
        /// It ended, or the display it shows is another one now, or another size: a new one is needed.
        var ended: Bool { lock.lock(); defer { lock.unlock() }; return over || CGMainDisplayID() != display || CGDisplayBounds(display) != area }

        /// Starts it, with the longest side at most maxPx. Its size in pixels; nil when it can't.
        func start(maxPx: Int) -> (w: Int, h: Int)? {
            let done = DispatchSemaphore(value: 0)
            var size: (w: Int, h: Int)?
            SCShareableContent.getExcludingDesktopWindows(false, onScreenWindowsOnly: true) { [self] content, _ in
                guard let content, let shown = content.displays.first(where: { $0.displayID == display }) else { _ = done.signal(); return }
                // By app, so windows that open later are in it as well.
                let filter = one.map { pid in SCContentFilter(display: shown, including: content.applications.filter { $0.processID == pid }, exceptingWindows: []) }
                    ?? SCContentFilter(display: shown, excludingApplications: [], exceptingWindows: [])
                let px = Shot.liveSize(area.size, scale: Double(CGDisplayCopyDisplayMode(display)?.pixelWidth ?? shown.width) / Double(max(1, shown.width)), maxPx: maxPx)
                let cfg = SCStreamConfiguration()
                (cfg.width, cfg.height) = px
                cfg.scalesToFit = true
                cfg.preservesAspectRatio = false // filled to the edges, so a spot in the picture is that spot on the screen
                cfg.pixelFormat = kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange // what the video chip takes
                cfg.colorMatrix = CGDisplayStream.yCbCrMatrix_ITU_R_709_2
                cfg.minimumFrameInterval = CMTime(value: 1, timescale: 30)
                cfg.queueDepth = 5
                cfg.showsCursor = true
                let s = SCStream(filter: filter, configuration: cfg, delegate: self)
                guard (try? s.addStreamOutput(self, type: .screen, sampleHandlerQueue: DispatchQueue(label: "jarvis.live"))) != nil else { _ = done.signal(); return }
                stream = s
                s.startCapture { error in if error == nil { size = px }; _ = done.signal() }
            }
            guard done.wait(timeout: .now() + 6) == .success, let size else { return nil }
            Thread.detachNewThread { [self] in search() }
            return size
        }

        func stream(_ stream: SCStream, didOutputSampleBuffer s: CMSampleBuffer, of type: SCStreamOutputType) {
            guard type == .screen, let px = CMSampleBufferGetImageBuffer(s),
                  let info = (CMSampleBufferGetSampleAttachmentsArray(s, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first,
                  let status = info[.status] as? Int, status == SCFrameStatus.complete.rawValue else { return } // nothing changed
            let ago = (info[.displayTime] as? UInt64).map { CMTimeGetSeconds(CMTimeSubtract(CMClockGetTime(CMClockGetHostTimeClock()), CMClockMakeHostTimeFromSystemUnits($0))) } ?? 0
            lock.lock(); raw = px; rawAt = Date().timeIntervalSince1970 - max(0, ago); lock.unlock()
            dirty.signal(); onChange()
        }
        func stream(_ stream: SCStream, didStopWithError error: Error) { lock.lock(); over = true; lock.unlock(); onChange() }

        /// The other password fields, for as long as the screen changes. Two searches in a row count: one can run out of time.
        private func search() {
            var last: [CGRect] = []
            while true {
                dirty.wait()
                while dirty.wait(timeout: .now()) == .success {}
                let found = autoreleasepool { Mask.others(scope, area: nil) }
                let both = found + last.filter { !found.contains($0) }
                lock.lock(); let was = fields; fields = both; lock.unlock()
                if was != both { onChange() } // a still screen gives no new picture by itself
                if found != last { dirty.signal() } // once more, or a field that has gone would stay black
                last = found
                Thread.sleep(forTimeInterval: 0.1)
            }
        }

        /// The newest picture, and when it was on screen (seconds since 1970). nil: none yet, or `again` in a moment.
        func take() throws -> (px: CVPixelBuffer, at: Double)? {
            lock.lock(); let px = raw, at = rawAt, early = fields; lock.unlock()
            guard let px, let early else { return nil }
            if one != nil { _ = try Shot.onlyApp() } // its window may have gone
            let last = before
            before = nil // stays so when the look below fails: the next good one then only counts as the look before
            let list = Vaults.onScreen()
            if let one, let why = Vaults.hold(one, list) { throw why }
            let now = (vaults: one == nil ? Vaults.rects(list) : [], field: try Mask.focused(scope))
            before = now
            guard let last else { again = true; return nil }
            again = false
            lock.lock(); let late = fields ?? []; lock.unlock()
            guard let out = Mask.paint(px, area: area, Mask.swept(last.vaults, now.vaults) + last.field + now.field + early + late) else { throw Mask.Hold.unplaced }
            return (out, at)
        }
        /// Whether `take` gave nothing only because it needs a second look first.
        private(set) var again = false
    }
    /// The size of a video of a screen this large: even numbers (the video chip's rule), never larger than the screen itself.
    static func liveSize(_ points: CGSize, scale: Double, maxPx: Int) -> (Int, Int) {
        let w = points.width * scale, h = points.height * scale, k = min(1, Double(maxPx) / max(w, h, 1))
        let even = { (v: Double) in max(2, Int((v * k / 2).rounded()) * 2) }
        return (even(w), even(h))
    }

    /// One window straight from macOS, without its shadow. nil when it can't: then the tool tries.
    private static func direct(_ id: Int, maxPx: Int?) -> CGImage? {
        guard #available(macOS 14.2, *) else { return nil }
        let done = DispatchSemaphore(value: 0)
        let box = Box()
        SCShareableContent.getExcludingDesktopWindows(false, onScreenWindowsOnly: true) { content, _ in
            guard let win = content?.windows.first(where: { Int($0.windowID) == id }) else { _ = done.signal(); return }
            let filter = SCContentFilter(desktopIndependentWindow: win)
            #if compiler(>=6.2)
            if #available(macOS 26.0, *) {
                // What Apple's own tool asks for: with the window's child windows, and as large as they need (shotArea).
                let cfg = SCScreenshotConfiguration()
                cfg.showsCursor = false
                cfg.ignoreShadows = true
                cfg.ignoreClipping = true
                cfg.includeChildWindows = true
                SCScreenshotManager.captureScreenshot(contentFilter: filter, configuration: cfg) { shot, _ in
                    box.image = shot?.sdrImage
                    _ = done.signal()
                }
                return
            }
            #endif
            let cfg = SCStreamConfiguration()
            cfg.width = max(1, Int((filter.contentRect.width * CGFloat(filter.pointPixelScale)).rounded()))
            cfg.height = max(1, Int((filter.contentRect.height * CGFloat(filter.pointPixelScale)).rounded()))
            cfg.showsCursor = false
            cfg.ignoreShadowsSingleWindow = true
            cfg.ignoreGlobalClipSingleWindow = true
            // They would be squeezed into the same size here, and a password's black box would land beside its field.
            cfg.includeChildWindows = false
            SCScreenshotManager.captureImage(contentFilter: filter, configuration: cfg) { img, _ in
                box.image = img
                _ = done.signal()
            }
        }
        guard done.wait(timeout: .now() + 4) == .success, let img = box.image else { return nil }
        return shrunk(img, maxPx)
    }
    /// The picture with its longest side at most maxPx.
    static func shrunk(_ img: CGImage, _ maxPx: Int?) -> CGImage? {
        guard let maxPx, max(img.width, img.height) > maxPx else { return img }
        let k = CGFloat(maxPx) / CGFloat(max(img.width, img.height)), w = max(1, Int((CGFloat(img.width) * k).rounded())), h = max(1, Int((CGFloat(img.height) * k).rounded()))
        guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        ctx.interpolationQuality = .high
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
        return ctx.makeImage()
    }

    private final class Box: @unchecked Sendable { var image: CGImage?; var area = CGRect.zero }

    // ---------------------------------------------------------------- the screencapture tool

    /// Taking a picture is quick; the tool can still hang for a minute afterwards, tagging the file for Spotlight, when that
    /// is stuck. So it is waited for only until its picture is saved. limit: how long it may take to get that far (none
    /// while the user is dragging). exe: for the self-test.
    static func tool(_ args: [String], limit: Double? = nil, exe: String = "/usr/sbin/screencapture", whileRunning: () -> Void = {}) -> Bool {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: exe)
        p.arguments = args
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return false }
        toolLock.lock(); running = (p, args.last ?? ""); toolLock.unlock()
        defer { toolLock.lock(); running = nil; toolLock.unlock() }
        let now = { ProcessInfo.processInfo.systemUptime }, start = now()
        var savedAt: Double?
        while p.isRunning {
            if savedAt == nil { whileRunning(); if saved(args.last ?? "") { savedAt = now() } }
            if let at = savedAt ?? limit.map({ start + $0 }), now() - at > (savedAt == nil ? 0 : 0.3) {
                p.terminate()
                for _ in 0..<25 where p.isRunning { usleep(8000) }
                if p.isRunning { kill(p.processIdentifier, SIGKILL) }
                return savedAt != nil
            }
            usleep(8000)
        }
        return p.terminationStatus == 0
    }
    private static let TOOL_LIMIT = 6.0
    /// Whether a whole PNG or JPEG is there: both say where they end.
    private static func saved(_ file: String) -> Bool {
        guard let f = FileHandle(forReadingAtPath: file) else { return false }
        defer { try? f.close() }
        guard let size = try? f.seekToEnd(), size > 8, (try? f.seek(toOffset: size - 8)) != nil, let end = try? f.readToEnd() else { return false }
        return end.elementsEqual([0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82]) || end.suffix(2).elementsEqual([0xFF, 0xD9])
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
        guard tool(["-x", "-t", jpg ? "jpg" : "png"] + args + [file], limit: TOOL_LIMIT) else { return nil }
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
            guard let img = direct(id, maxPx: maxPx) ?? viaFile(["-o", "-l", String(id)], jpg: jpg, maxPx: maxPx) else { return nil }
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
        guard try Mask.focused(.screen(oursToo: true)).isEmpty, Mask.others(.screen(oursToo: true), area: nil).isEmpty, Vaults.rects(Vaults.onScreen()).isEmpty else { throw Mask.Hold.unplaced }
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
        return tool(["-x", "-t", "jpg", file], limit: TOOL_LIMIT) && ((try? FileManager.default.attributesOfItem(atPath: file))?[.size] as? Int ?? 0) > 0
    }
}
