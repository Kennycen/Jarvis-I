// The Mac's camera, for "what am I holding?". It is opened here and nowhere else, on for one look (`camera`) or for as long
// as a Live call asks for pictures (`camera-watch`, the same answers as `watch`), and macOS shows its light meanwhile. No
// picture is ever written to a file. Private mode keeps it off, whatever the agent asks for.
// JARVIS_TEST_CAMERA=<picture file> stands in for the camera, to test without one.
import AVFoundation
import CoreImage
import ImageIO
import Vision

enum Camera {
    /// Why there is no picture. `camera`: macOS doesn't allow it, which the agent opens System Settings for.
    enum Hold: String {
        case privateOn = "private", camera, none, closed, silent
        var text: String {
            switch self {
            case .privateOn: return "Private mode is on, so the camera stays off."
            case .camera: return "macOS isn't letting me use the camera. I just opened System Settings → Privacy & Security → Camera: switch on Jarvis there, then ask again. Tell the user exactly that, briefly."
            case .none: return "I can't find a camera on this Mac. Tell the user to connect one, then ask again."
            case .closed: return "The camera is covered: the lid of this Mac is closed. Tell the user to open it, or to connect another camera."
            case .silent: return "The camera gave no picture. Another app may have it to itself: tell the user to close other camera apps, then ask again."
            }
        }
    }

    // ---------------------------------------------------------------- pure

    /// How sharp a grey picture is: how much each spot differs from the ones around it. A hand that moves gives a low one.
    static func sharpness(_ px: [UInt8], width: Int) -> Double {
        let h = width > 0 ? px.count / width : 0
        guard width > 2, h > 2 else { return 0 }
        var sum = 0
        for y in 1 ..< h - 1 { for x in 1 ..< width - 1 {
            let i = y * width + x
            sum += abs(4 * Int(px[i]) - Int(px[i - 1]) - Int(px[i + 1]) - Int(px[i - width]) - Int(px[i + width]))
        } }
        return Double(sum) / Double((width - 2) * (h - 2))
    }
    /// The size that fits in maxPx, never larger than it was.
    static func fit(_ w: Int, _ h: Int, _ maxPx: Int) -> (Int, Int) {
        let k = min(1, Double(maxPx) / Double(max(w, h, 1)))
        return (max(1, Int((Double(w) * k).rounded())), max(1, Int((Double(h) * k).rounded())))
    }

    // ---------------------------------------------------------------- pictures

    static func scaled(_ img: CGImage, _ maxPx: Int, grey: Bool = false) -> CGContext? {
        let (w, h) = fit(img.width, img.height, maxPx)
        let ctx = grey ? CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
            : CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
        ctx?.interpolationQuality = grey ? .low : .high
        ctx?.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
        return ctx
    }
    static func grey(_ img: CGImage, _ maxPx: Int) -> (px: [UInt8], width: Int)? {
        guard let ctx = scaled(img, maxPx, grey: true), let data = ctx.data else { return nil }
        return ([UInt8](UnsafeRawBufferPointer(start: data, count: ctx.width * ctx.height)), ctx.width)
    }
    /// The numbers of the shop barcodes in a picture. Read on this Mac. QR codes are left alone: they hold links and words.
    static func barcodes(_ img: CGImage) -> [String] {
        let ask = VNDetectBarcodesRequest()
        ask.symbologies = [.ean13, .ean8, .upce]
        try? VNImageRequestHandler(cgImage: img, options: [:]).perform([ask])
        return (ask.results ?? []).compactMap { $0.payloadStringValue }.filter { !$0.isEmpty && $0.allSatisfy { ("0" ... "9").contains($0) } }
    }

    // ---------------------------------------------------------------- the camera

    /// The camera while it is on. It keeps the newest picture only.
    final class Feed: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
        private let session = AVCaptureSession(), lock = NSLock(), ci = CIContext()
        private var newest: CVPixelBuffer?, count = 0
        private var still: CGImage?

        /// Switches it on; a Hold when it can't.
        func start() -> Hold? {
            if let file = ProcessInfo.processInfo.environment["JARVIS_TEST_CAMERA"], !file.isEmpty {
                guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil) else { return Hold.none }
                still = CGImageSourceCreateImageAtIndex(src, 0, nil)
                return still == nil ? Hold.none : nil
            }
            if let why = Camera.allowed() { return why }
            var device = AVCaptureDevice.default(for: .video)
            if #available(macOS 13.0, *), let best = AVCaptureDevice.systemPreferredCamera { device = best }
            guard let device else { return Hold.none }
            if device.isSuspended { return .closed }
            guard let input = try? AVCaptureDeviceInput(device: device), session.canAddInput(input) else { return .silent }
            let output = AVCaptureVideoDataOutput()
            output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
            output.alwaysDiscardsLateVideoFrames = true
            output.setSampleBufferDelegate(self, queue: DispatchQueue(label: "jarvis.camera"))
            session.beginConfiguration()
            session.sessionPreset = .high
            session.addInput(input)
            guard session.canAddOutput(output) else { session.commitConfiguration(); return .silent }
            session.addOutput(output)
            session.commitConfiguration()
            session.startRunning()
            return nil
        }
        func stop() { session.stopRunning() }

        func captureOutput(_ output: AVCaptureOutput, didOutput buffer: CMSampleBuffer, from connection: AVCaptureConnection) {
            guard let px = CMSampleBufferGetImageBuffer(buffer) else { return }
            lock.lock(); newest = px; count += 1; lock.unlock()
        }
        /// How many pictures came in so far.
        var seen: Int { lock.lock(); defer { lock.unlock() }; return still != nil ? .max : count }
        func image() -> CGImage? {
            if let still { return still }
            lock.lock(); let px = newest; lock.unlock()
            return px.flatMap { let c = CIImage(cvPixelBuffer: $0); return ci.createCGImage(c, from: c.extent) }
        }
        /// Waits for the first picture, then until light and colour have settled. A phone used as a camera takes a few seconds.
        func warm() -> Bool {
            if still != nil { return true }
            let end = Date().addingTimeInterval(FIRST)
            while seen == 0 { if Date() > end { return false }; usleep(20_000) }
            usleep(SETTLE)
            return true
        }
    }
    private static let FIRST: TimeInterval = 8, SETTLE: useconds_t = 900_000
    private static let TRIES = 5, GAP: useconds_t = 100_000

    /// Asks macOS the first time, and waits for the answer. nil: go ahead.
    static func allowed() -> Hold? {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: return nil
        case .notDetermined:
            let done = DispatchSemaphore(value: 0)
            var ok = false
            AVCaptureDevice.requestAccess(for: .video) { ok = $0; done.signal() }
            done.wait()
            return ok ? nil : .camera
        default: return .camera
        }
    }

    /// One look: the sharpest of a few pictures, small enough for the AI, and the barcodes in any of them.
    static func look(maxPx: Int) -> [String: Any] {
        func no(_ h: Hold) -> [String: Any] { ["ok": false, "held": h.rawValue, "error": h.text] }
        guard Shot.only == .everything else { return no(.privateOn) }
        let feed = Feed()
        if let why = feed.start() { return no(why) }
        defer { feed.stop() }
        guard feed.warm() else { return no(.silent) }
        var best: (img: CGImage, score: Double)?, codes: [String] = []
        for i in 0 ..< TRIES {
            if i > 0 { usleep(GAP) }
            autoreleasepool {
                guard let img = feed.image(), let g = grey(img, 480) else { return }
                let score = sharpness(g.px, width: g.width)
                if score > best?.score ?? -1 { best = (img, score) }
                if codes.isEmpty { codes = barcodes(img) }
            }
        }
        guard let img = best?.img, let small = scaled(img, maxPx)?.makeImage(), let jpg = Shot.jpeg(small) else { return no(.silent) }
        return ["ok": true, "jpg": jpg.base64EncodedString(), "pixels": [small.width, small.height], "codes": codes]
    }

    /// Keeps the camera on and answers `look` and `fresh` like the screen's watch, until its stdin closes.
    static func watch() -> Never {
        let feed = Feed()
        var ready: Bool?, seen = 0
        Watch.run(Watch.Eye(
            held: {
                if Shot.only != .everything { return Hold.privateOn.rawValue }
                if ready == nil { ready = feed.start() == nil && feed.warm() }
                // Unplugged, or the lid was closed: no new picture came since the last look.
                let now = feed.seen, stuck = now != .max && now == seen
                seen = now
                return ready == true && !stuck ? nil : "failed"
            },
            glance: { feed.image().flatMap { grey($0, 160)?.px } },
            image: { feed.image().flatMap { scaled($0, Watch.maxPx)?.makeImage() } }
        ))
    }
}

func cameraChecks(_ check: (String, Bool) -> Void) {
    let flat = [UInt8](repeating: 90, count: 400), lines = (0 ..< 400).map { UInt8($0 % 2 == 0 ? 0 : 255) }, soft = (0 ..< 400).map { UInt8($0 % 20 * 5) }
    check("a flat picture has no sharpness", Camera.sharpness(flat, width: 20) == 0)
    check("sharp edges beat a soft slope", Camera.sharpness(lines, width: 20) > Camera.sharpness(soft, width: 20))
    check("a picture too small to tell is no crash", Camera.sharpness([1, 2], width: 1) == 0 && Camera.sharpness([], width: 0) == 0)
    check("a camera picture is made to fit", Camera.fit(1920, 1080, 1568) == (1568, 882))
    check("and never enlarged", Camera.fit(640, 480, 1568) == (640, 480))
    check("every reason for no picture says what to do", [Camera.Hold.privateOn, .camera, .none, .closed, .silent].allSatisfy { !$0.text.isEmpty })
}
