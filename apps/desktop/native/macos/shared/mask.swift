// Password fields to black out of a picture before anyone gets it: where they are, never what is in them.
//
// - The focused field fails closed. It is asked for before and after every picture. When it can't be checked (an error,
//   no answer in time, a web page that won't say, Accessibility off) there is no picture, and `Hold` says why.
// - Other password fields are searched for before and after it too, as far as the time allows, in every app with a window
//   in the picture. On a very large page one can be missed: holding every such picture would hold most of them.
//
// Not covered: apps that don't report their fields to Accessibility, and a password shown in plain text.
// Only shot.swift uses this, and only shot.swift takes pictures.
//
// Adapted from Freefall's SecureFieldMask.swift (https://github.com/walidboulanouar/freefall), under this licence:
//
// MIT License. Copyright (c) 2026 Freefall contributors
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice
// and this permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import AppKit
import ApplicationServices
import Carbon.HIToolbox

enum Mask {
    /// Why there is no picture.
    enum Hold: String, Error {
        case noAccess = "access", unknown, noBounds = "bounds", page, pageTooLarge = "large", pageHidden = "hidden", unplaced, vault, hiddenApp = "hiddenapp"
        case privateGone = "gone", privateOld = "old", privateUnset = "unset", privatePlace = "place"

        /// What the user is told: what happened and what to do.
        var text: String {
            switch self {
            case .noAccess: return "No picture was taken: I need the Accessibility permission to find password fields and hide them."
            case .unknown: return "No picture was taken: I couldn't check whether a password is being typed. Click into the window you mean, then ask again."
            case .noBounds: return "No picture was taken: a password field is in use and I can't tell where it is to hide it. Click somewhere else, then ask again."
            case .page: return "No picture was taken: I couldn't check this web page for password fields. Click into the page, then ask again."
            case .pageTooLarge: return "No picture was taken: this web page is too large to check for password fields. Click into a field on it, then ask again."
            case .pageHidden: return "No picture was taken: this browser doesn't tell me what is on the page, so I can't check it for password fields. Try again in a moment, or use Safari or Chrome."
            case .unplaced: return "The picture wasn't used: there is a password field on screen and I couldn't tell where it is in the picture. Move away from that page, then try again."
            case .vault: return "No picture was taken: that app holds passwords, so I don't look at it. Ask about another app."
            case .hiddenApp: return "No picture was taken: that app is hidden from me. To let me see it again, open the panel and take it off the list under General, Hidden apps."
            case .privateGone: return "Private mode is on and that app has no window open, so I didn't look at anything. Open its window, or turn Private mode off in the panel."
            case .privateOld: return "Private mode needs macOS 14 or newer to take this picture. Ask about the app's own window instead."
            case .privatePlace: return "Private mode is on and I couldn't tell which part of the screen that was, so I didn't use the picture. Drag across the area again."
            case .privateUnset: return "No picture was taken: I was still starting. Try again."
            }
        }
    }

    // ---------------------------------------------------------------- reading, with errors kept apart

    /// One attribute read. `absent` is only "no value" and "not supported"; every other error is `failed`.
    enum Read<T> {
        case value(T), absent, failed(AXError)
        init(_ err: AXError, _ value: T?) {
            switch err {
            case .success: self = value.map { .value($0) } ?? .failed(.failure)
            case .noValue, .attributeUnsupported: self = .absent
            default: self = .failed(err)
            }
        }
    }

    /// The Accessibility reads, as closures so the self-test can give every answer and every error.
    struct Ops<E> {
        var focused: (E) -> Read<E>
        var role: (E) -> Read<String>
        var subrole: (E) -> Read<String>
        var frame: (E) -> Read<CGRect>
        var caret: (E) -> Read<E> // a web area's element where its selection starts
        var parent: (E) -> Read<E>
        var children: (E) -> Read<[E]>
        var search: (E) -> Read<[E]> // the text fields of a page; absent when the browser can't
        var same: (E, E) -> Bool
        var now: () -> Double = { ProcessInfo.processInfo.systemUptime }
    }

    /// What has the keyboard, as far as a password goes.
    enum Field: Equatable { case none, secure(CGRect), hold(Hold) }

    static func secure(_ role: String, _ subrole: String) -> Bool { role == "AXSecureTextField" || subrole == "AXSecureTextField" }
    /// Bounds that can be blacked out: real numbers with a size.
    static func usable(_ r: CGRect) -> Bool { [r.origin.x, r.origin.y, r.size.width, r.size.height].allSatisfy(\.isFinite) && r.size.width > 0 && r.size.height > 0 }
    private static func held(_ e: AXError, _ other: Hold = .unknown) -> Field { .hold(e == .apiDisabled ? .noAccess : other) }

    /// Whether this element is a password field, and where.
    static func classify<E>(_ e: E, _ ax: Ops<E>) -> Field {
        var names: [String] = []
        for read in [ax.role(e), ax.subrole(e)] {
            switch read {
            case .value(let s): names.append(s)
            case .absent: names.append("")
            case .failed(let err): return held(err)
            }
        }
        guard secure(names[0], names[1]) else { return .none }
        switch ax.frame(e) {
        case .value(let r): return usable(r) ? .secure(r) : .hold(.noBounds)
        case .absent: return .hold(.noBounds)
        case .failed(let err): return held(err, .noBounds)
        }
    }

    private struct Failed: Error { let error: AXError }
    private static func get<T>(_ r: Read<T>) throws -> T? {
        switch r {
        case .value(let v): return v
        case .absent: return nil
        case .failed(let e): throw Failed(error: e)
        }
    }

    /// The field with the keyboard in this app. A browser may only name the page: then the page is asked, then the spot of
    /// its caret, and when neither says, the page is searched. Any read that fails on the way means no picture.
    static func focusedField<E>(_ app: E, _ ax: Ops<E>) -> Field {
        let top: E
        switch ax.focused(app) {
        case .value(let e): top = e
        case .absent: return .none
        case .failed(let err): return held(err)
        }
        do {
            let isPage = { (e: E) throws -> Bool in try get(ax.role(e)) == "AXWebArea" }
            guard try isPage(top) else { return classify(top, ax) }
            // The caret can sit in a part of the field (its text): look up to three parents.
            let field = { (e: E) throws -> Field in
                var cur = e
                for _ in 0..<3 {
                    guard let up = try get(ax.parent(cur)), try !isPage(up) else { break }
                    if secure(try get(ax.role(up)) ?? "", try get(ax.subrole(up)) ?? "") { return classify(up, ax) }
                    cur = up
                }
                return classify(e, ax)
            }
            var area = top
            for _ in 0..<4 { // pages inside pages
                guard let kids = try get(ax.children(area)), !kids.isEmpty else { return .hold(.pageHidden) }
                var inner: E?
                if let f = try get(ax.focused(area)), !ax.same(f, area) {
                    if try !isPage(f) { return try field(f) }
                    inner = f
                }
                if let c = try get(ax.caret(area)), !ax.same(c, area), try !isPage(c) { return try field(c) }
                guard let next = inner else {
                    switch checkPage(area, ax) {
                    case .clean: return .none
                    case .capped: return .hold(.pageTooLarge)
                    case .found, .failed: return .hold(.page)
                    }
                }
                area = next
            }
            return .hold(.page)
        } catch let f as Failed { return held(f.error) } catch { return .hold(.unknown) }
    }

    enum PageCheck { case clean, found, capped, failed }
    static let searchLimit = 1000
    /// Whether one page has a password field anywhere. A read that fails never counts as clean.
    static func checkPage<E>(_ page: E, _ ax: Ops<E>, maxNodes: Int = 3000, seconds: Double = 0.3) -> PageCheck {
        let isSecure = { (e: E) throws -> Bool in secure(try get(ax.role(e)) ?? "", try get(ax.subrole(e)) ?? "") }
        do {
            if let fields = try get(ax.search(page)) {
                if fields.count >= searchLimit { return .capped }
                return try fields.contains(where: isSecure) ? .found : .clean
            }
            let end = ax.now() + seconds
            var stack = [page], seen = 0
            while let e = stack.popLast() {
                guard seen < maxNodes, ax.now() < end else { return .capped }
                seen += 1
                if try isSecure(e) { return .found }
                stack += try get(ax.children(e)) ?? []
            }
            return .clean
        } catch { return .failed }
    }

    /// Every password field under these elements that can be found in the time: web pages first, asked for their fields and
    /// walked as well (a sign-in form is often a page inside the page).
    /// page: whether a web page with something in it was seen (a browser that was just woken has none yet).
    static func scan<E>(_ roots: [E], _ ax: Ops<E>, maxNodes: Int = 4000, seconds: Double = 0.35) -> (fields: [CGRect], page: Bool) {
        let text = { (r: Read<String>) -> String in if case .value(let s) = r { return s }; return "" }
        let end = ax.now() + seconds
        var out: [CGRect] = [], seen = 0, page = false
        let add = { (e: E) in if case .value(let r) = ax.frame(e), usable(r), !out.contains(r) { out.append(r) } }
        var stack = Array(roots.reversed()), pages: [E] = []
        while let e = pages.popLast() ?? stack.popLast(), seen < maxNodes, ax.now() < end {
            seen += 1
            let role = text(ax.role(e))
            if secure(role, text(ax.subrole(e))) { add(e); continue }
            if role == "AXWebArea", case .value(let fields) = ax.search(e) {
                for f in fields where secure(text(ax.role(f)), text(ax.subrole(f))) { add(f) }
            }
            guard case .value(let kids) = ax.children(e) else { continue }
            if role == "AXWebArea", !kids.isEmpty { page = true }
            for k in kids.reversed() { if case .value("AXWebArea") = ax.role(k) { pages.append(k) } else { stack.append(k) } }
        }
        return (out, page)
    }

    // ---------------------------------------------------------------- blacking out

    /// The picture (which shows `area`, in global points) with these places black, a little wider than the fields.
    static func paint(_ img: CGImage, area: CGRect, _ fields: [CGRect]) -> CGImage? {
        let hits = fields.map { $0.insetBy(dx: -4, dy: -4) }.filter { $0.intersects(area) }
        if hits.isEmpty { return img }
        guard area.width > 0, area.height > 0,
              let ctx = CGContext(data: nil, width: img.width, height: img.height, bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        let sx = CGFloat(img.width) / area.width, sy = CGFloat(img.height) / area.height
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: img.width, height: img.height))
        ctx.setFillColor(CGColor(red: 0, green: 0, blue: 0, alpha: 1))
        for r in hits { ctx.fill(CGRect(x: (r.minX - area.minX) * sx, y: CGFloat(img.height) - (r.maxY - area.minY) * sy, width: r.width * sx, height: r.height * sy).integral) }
        return ctx.makeImage()
    }

    /// The same for a frame of video (two planes: light, then colour at half the size). A copy where something is
    /// blacked out: the frame itself belongs to macOS.
    static func paint(_ px: CVPixelBuffer, area: CGRect, _ fields: [CGRect]) -> CVPixelBuffer? {
        let hits = fields.map { $0.insetBy(dx: -4, dy: -4) }.filter { $0.intersects(area) }
        if hits.isEmpty { return px }
        let w = CVPixelBufferGetWidth(px), h = CVPixelBufferGetHeight(px), kind = CVPixelBufferGetPixelFormatType(px)
        var made: CVPixelBuffer?
        guard area.width > 0, area.height > 0, kind == kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
              CVPixelBufferCreate(nil, w, h, kind, [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &made) == kCVReturnSuccess, let out = made,
              CVPixelBufferLockBaseAddress(px, .readOnly) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(px, .readOnly) }
        guard CVPixelBufferLockBaseAddress(out, []) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(out, []) }
        CVBufferPropagateAttachments(px, out)
        let sx = CGFloat(w) / area.width, sy = CGFloat(h) / area.height
        for plane in 0..<2 {
            guard let from = CVPixelBufferGetBaseAddressOfPlane(px, plane), let to = CVPixelBufferGetBaseAddressOfPlane(out, plane) else { return nil }
            let a = CVPixelBufferGetBytesPerRowOfPlane(px, plane), b = CVPixelBufferGetBytesPerRowOfPlane(out, plane), rows = CVPixelBufferGetHeightOfPlane(px, plane)
            for y in 0..<rows { memcpy(to + y * b, from + y * a, min(a, b)) }
            let part = plane == 0 ? 1 : 2 // both planes hold as many bytes across
            for r in hits {
                // Out to whole pairs of pixels, so the colour goes with the light.
                let x0 = max(0, Int((r.minX - area.minX) * sx) / 2 * 2), x1 = min(w, (Int(((r.maxX - area.minX) * sx).rounded(.up)) + 1) / 2 * 2)
                let y0 = max(0, Int((r.minY - area.minY) * sy) / 2 * 2) / part, y1 = min(rows, (Int(((r.maxY - area.minY) * sy).rounded(.up)) + 1) / 2 * 2 / part)
                guard x1 > x0, y1 > y0 else { continue }
                for y in y0..<y1 { memset(to + y * b + x0, plane == 0 ? 16 : 128, x1 - x0) }
            }
        }
        return out
    }
    /// Places seen before and after a picture. As many of them: each may have been moved in between, so also what lies
    /// between its two places.
    static func swept(_ a: [CGRect], _ b: [CGRect]) -> [CGRect] {
        a == b ? a : a.count == b.count ? zip(a, b).map { $0.union($1) } : a + b
    }

    // ---------------------------------------------------------------- the real thing

    /// No app may keep a picture waiting: every element asked gets this limit.
    private static let patience: Float = 0.15
    private static func patient(_ e: AXUIElement) -> AXUIElement { AXUIElementSetMessagingTimeout(e, patience); return e }
    private static func copy<T>(_ e: AXUIElement, _ name: String, _ make: (CFTypeRef) -> T?) -> Read<T> {
        var v: CFTypeRef?
        let err = AXUIElementCopyAttributeValue(e, name as CFString, &v)
        guard err == .success, let v else { return Read(err, nil) }
        return make(v).map { .value($0) } ?? .failed(.illegalArgument)
    }
    private static let asElement = { (v: CFTypeRef) -> AXUIElement? in CFGetTypeID(v) == AXUIElementGetTypeID() ? patient(v as! AXUIElement) : nil }

    static let live = Ops<AXUIElement>(
        focused: { copy($0, kAXFocusedUIElementAttribute, asElement) },
        role: { copy($0, kAXRoleAttribute) { $0 as? String } },
        subrole: { copy($0, kAXSubroleAttribute) { $0 as? String } },
        frame: { e in
            var at = CGPoint.zero, size = CGSize.zero
            let p: Read<Bool> = copy(e, kAXPositionAttribute) { CFGetTypeID($0) == AXValueGetTypeID() && AXValueGetValue($0 as! AXValue, .cgPoint, &at) ? true : nil }
            guard case .value = p else { if case .failed(let err) = p { return .failed(err) }; return .absent }
            let s: Read<Bool> = copy(e, kAXSizeAttribute) { CFGetTypeID($0) == AXValueGetTypeID() && AXValueGetValue($0 as! AXValue, .cgSize, &size) ? true : nil }
            guard case .value = s else { if case .failed(let err) = s { return .failed(err) }; return .absent }
            return .value(CGRect(origin: at, size: size))
        },
        caret: { area in
            var range: CFTypeRef?
            let err = AXUIElementCopyAttributeValue(area, "AXSelectedTextMarkerRange" as CFString, &range)
            guard err == .success, let range else { return Read(err, nil) }
            guard CFGetTypeID(range) == AXTextMarkerRangeGetTypeID() else { return .failed(.illegalArgument) }
            var e: CFTypeRef?
            let start = AXTextMarkerRangeCopyStartMarker(range as! AXTextMarkerRange)
            let err2 = AXUIElementCopyParameterizedAttributeValue(area, "AXUIElementForTextMarker" as CFString, start, &e)
            guard err2 == .success, let e else { return err2 == .parameterizedAttributeUnsupported ? .absent : Read(err2, nil) }
            return asElement(e).map { .value($0) } ?? .failed(.illegalArgument)
        },
        parent: { copy($0, kAXParentAttribute, asElement) },
        children: { copy($0, kAXChildrenAttribute) { ($0 as? [AXUIElement])?.map(patient) } },
        search: { page in
            let ask: [String: Any] = ["AXSearchKey": "AXTextFieldSearchKey", "AXResultsLimit": searchLimit, "AXDirection": "AXDirectionNext", "AXVisibleOnly": false, "AXImmediateDescendantsOnly": false]
            var v: CFTypeRef?
            let err = AXUIElementCopyParameterizedAttributeValue(page, "AXUIElementsForSearchPredicate" as CFString, ask as CFDictionary, &v)
            switch err {
            case .success: return (v as? [AXUIElement]).map { .value($0.map(patient)) } ?? .absent
            case .parameterizedAttributeUnsupported, .attributeUnsupported, .illegalArgument, .noValue: return .absent
            default: return .failed(err)
            }
        },
        same: { CFEqual($0, $1) })

    /// Where a picture comes from: the screen (`oursToo`: Jarvis' own windows show in it), or one app's window.
    enum Scope { case screen(oursToo: Bool), app(pid_t) }

    /// Browsers built on Chromium, and Electron apps, only describe their pages when asked to.
    private static let chromium = ["com.google.Chrome", "org.chromium.", "com.microsoft.edgemac", "com.brave.Browser", "company.thebrowser.", "com.vivaldi.", "com.operasoftware."]
    /// Asks such an app for its pages. True when it was only just asked: it needs a moment to answer.
    @discardableResult static func wake(_ pid: pid_t, force: Bool = false) -> Bool {
        let app = NSRunningApplication(processIdentifier: pid), id = app?.bundleIdentifier ?? ""
        let electron = { () -> Bool in (app?.bundleURL?.appendingPathComponent("Contents/Frameworks/Electron Framework.framework")).map { FileManager.default.fileExists(atPath: $0.path) } ?? false }
        guard force || chromium.contains(where: { id.hasPrefix($0) }) || electron() else { return false }
        let e = patient(AXUIElementCreateApplication(pid)), flag = "AXManualAccessibility"
        if case .value(true) = copy(e, flag, { $0 as? Bool }) { return woken(pid) }
        guard AXUIElementSetAttributeValue(e, flag as CFString, kCFBooleanTrue) == .success else { return false }
        wokenLock.lock(); if wokenAt[pid] == nil { wokenAt[pid] = ProcessInfo.processInfo.systemUptime }; wokenLock.unlock()
        return woken(pid)
    }
    /// Whether it was asked a moment ago, by any part of this picture.
    private static func woken(_ pid: pid_t) -> Bool {
        wokenLock.lock(); defer { wokenLock.unlock() }
        return wokenAt[pid].map { ProcessInfo.processInfo.systemUptime - $0 < 0.8 } ?? false
    }
    private static let wokenLock = NSLock()
    private static var wokenAt: [pid_t: Double] = [:]

    /// The app with the keyboard. macOS can fail to say while the apps themselves still answer: then it is the front app,
    /// unless another app has a window above it (a password manager's panel takes the keyboard without coming forward).
    private static func keyboardApp() -> (Read<AXUIElement>, guessed: Bool) {
        let told = copy(patient(AXUIElementCreateSystemWide()), kAXFocusedApplicationAttribute, asElement)
        guard case .failed(.cannotComplete) = told, let front = NSWorkspace.shared.frontmostApplication?.processIdentifier,
              onTop(front, windowList(), isOurs: Shot.isOurs) else { return (told, false) }
        return (.value(patient(AXUIElementCreateApplication(front))), true)
    }
    /// Whether this app has the topmost window, passing over Jarvis, the Dock and the menu bar.
    static func onTop(_ pid: pid_t, _ list: [OnScreen], isOurs: (pid_t) -> Bool) -> Bool { list.first { !$0.system && !isOurs($0.pid) }?.pid == pid }

    /// Whether the topmost window at this spot is one of these, passing over Jarvis, the Dock and the menu bar.
    static func isTop(at p: CGPoint, _ list: [OnScreen], mine: (pid_t) -> Bool, ours: (pid_t) -> Bool) -> Bool {
        list.first { !$0.system && !ours($0.pid) && $0.bounds.contains(p) }.map { mine($0.pid) } ?? false
    }
    /// The Dock, the menu bar and the like, by where they run from.
    static func isSystem(_ path: String) -> Bool {
        ["/System/Library/CoreServices/Dock.app/", "/System/Library/CoreServices/SystemUIServer.app/", "/System/Library/CoreServices/ControlCenter.app/", "/System/Library/PrivateFrameworks/SkyLight.framework/"].contains { path.hasPrefix($0) }
    }

    struct OnScreen { let pid: pid_t; let system: Bool; let bounds: CGRect }
    /// Every visible window, front to back, floating panels too.
    static func windowList() -> [OnScreen] {
        let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        var paths: [pid_t: String] = [:]
        return list.compactMap { w in
            guard let pid = w[kCGWindowOwnerPID as String] as? Int32, (w[kCGWindowAlpha as String] as? Double ?? 1) > 0,
                  let b = w[kCGWindowBounds as String] as? [String: Double], (b["Width"] ?? 0) > 1, (b["Height"] ?? 0) > 1 else { return nil }
            if paths[pid] == nil { paths[pid] = Shot.path(pid) ?? "" }
            // By where they run from: any app can call itself "Dock".
            return OnScreen(pid: pid, system: isSystem(paths[pid]!), bounds: CGRect(x: b["X"] ?? 0, y: b["Y"] ?? 0, width: b["Width"]!, height: b["Height"]!))
        }
    }

    /// The password field with the keyboard, tried again for a moment: a browser asked for its pages needs time to build them.
    static func focused(_ scope: Scope) throws -> [CGRect] {
        guard AXIsProcessTrusted() else { throw Hold.noAccess }
        let end = ProcessInfo.processInfo.systemUptime + 1.5
        while true {
            var guessed = false, app: Read<AXUIElement>
            switch scope {
            case .app(let pid): app = .value(patient(AXUIElementCreateApplication(pid)))
            case .screen: (app, guessed) = keyboardApp()
            }
            var pid: pid_t = 0
            var field: Field
            switch app {
            case .value(let e):
                AXUIElementGetPid(e, &pid)
                // Typing to Jarvis itself: its windows aren't in the picture, so what they hold doesn't matter.
                if case .screen(oursToo: false) = scope, Shot.isOurs(pid) { return [] }
                wake(pid)
                field = focusedField(e, live)
                // Guessed, and nothing found while some app is taking a secret: it may be another one.
                if guessed, field == .none, IsSecureEventInputEnabled() { field = .hold(.unknown) }
            case .absent: field = .none
            case .failed(let err): field = held(err)
            }
            switch field {
            case .none: return []
            case .secure(let r): return [r]
            case .hold(let why):
                if why == .noAccess || ProcessInfo.processInfo.systemUptime >= end { throw why }
                if why == .pageHidden { wake(pid, force: true) }
                Thread.sleep(forTimeInterval: 0.12)
            }
        }
    }

    /// The other password fields in view: every app with a window in `area`, asked at the same time.
    static func others(_ scope: Scope, area: CGRect?) -> [CGRect] {
        var pids: [pid_t] = []
        switch scope {
        case .app(let pid): pids = [pid]
        case .screen(let oursToo):
            for w in windowList() where !w.system && !pids.contains(w.pid) && (area.map { w.bounds.intersects($0) } ?? true) && (oursToo || !Shot.isOurs(w.pid)) { pids.append(w.pid) }
        }
        let lock = NSLock()
        var out: [CGRect] = []
        DispatchQueue.concurrentPerform(iterations: pids.count) { i in
            let fresh = wake(pids[i])
            let end = ProcessInfo.processInfo.systemUptime + (fresh ? 0.8 : 0)
            var found = scan(openWindows(pids[i]), live)
            while found.fields.isEmpty, !found.page, ProcessInfo.processInfo.systemUptime < end { // its page isn't there yet
                Thread.sleep(forTimeInterval: 0.1)
                found = scan(openWindows(pids[i]), live)
            }
            lock.lock(); out += found.fields; lock.unlock()
        }
        return out
    }
    /// An app's windows that aren't in the Dock (those keep the place they had).
    private static func openWindows(_ pid: pid_t) -> [AXUIElement] {
        guard case .value(let all) = copy(patient(AXUIElementCreateApplication(pid)), kAXWindowsAttribute, { ($0 as? [AXUIElement])?.map(patient) }) else { return [] }
        return all.filter { if case .value(true) = copy($0, kAXMinimizedAttribute, { $0 as? Bool }) { return false }; return true }
    }
}
