// The self-test of the live video for a phone (stream.swift, and what blacks out its pictures in shared/), with made-up pictures.
import AppKit
import VideoToolbox

private func frame(_ w: Int, _ h: Int, light: UInt8) -> CVPixelBuffer {
    var made: CVPixelBuffer?
    CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange, [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &made)
    let px = made!
    CVPixelBufferLockBaseAddress(px, [])
    for p in 0..<2 { memset(CVPixelBufferGetBaseAddressOfPlane(px, p)!, p == 0 ? Int32(light) : 90, CVPixelBufferGetBytesPerRowOfPlane(px, p) * CVPixelBufferGetHeightOfPlane(px, p)) }
    CVPixelBufferUnlockBaseAddress(px, [])
    return px
}
/// The light and colour of the pixel at x, y.
private func at(_ px: CVPixelBuffer?, _ x: Int, _ y: Int) -> [UInt8] {
    guard let px, CVPixelBufferLockBaseAddress(px, .readOnly) == kCVReturnSuccess else { return [] }
    defer { CVPixelBufferUnlockBaseAddress(px, .readOnly) }
    let read = { (p: Int, row: Int, col: Int) in CVPixelBufferGetBaseAddressOfPlane(px, p)!.load(fromByteOffset: row * CVPixelBufferGetBytesPerRowOfPlane(px, p) + col, as: UInt8.self) }
    return [read(0, y, x), read(1, y / 2, x / 2 * 2), read(1, y / 2, x / 2 * 2 + 1)]
}

func streamChecks(_ check: (String, Bool) -> Void) {
    // Blacking out: an area that starts at (100, 100), two pixels to a point.
    let area = CGRect(x: 100, y: 100, width: 100, height: 50), white = frame(200, 100, light: 235), black: [UInt8] = [16, 128, 128], clear: [UInt8] = [235, 90, 90]
    let done = Mask.paint(white, area: area, [CGRect(x: 120, y: 110, width: 30, height: 10)])
    check("video: the field is black, light and colour, to its edges", [(40, 20), (70, 30), (99, 39), (32, 12), (107, 47)].allSatisfy { at(done, $0.0, $0.1) == black })
    check("video: and the rest isn't", [(20, 30), (120, 30), (70, 60), (70, 5), (30, 20), (70, 50)].allSatisfy { at(done, $0.0, $0.1) == clear })
    check("video: macOS' own frame is left as it was", done !== white && at(white, 40, 20) == clear)
    check("video: a field outside the area changes nothing", Mask.paint(white, area: area, [CGRect(x: 400, y: 400, width: 9, height: 9)]) === white)
    let edge = Mask.paint(white, area: area, [CGRect(x: 190, y: 140, width: 50, height: 50), CGRect(x: 60, y: 60, width: 45, height: 45)])
    check("video: a field over the edge is black up to it", at(edge, 199, 99) == black && at(edge, 0, 0) == black && at(edge, 100, 50) == clear)
    let a = CGRect(x: 0, y: 0, width: 10, height: 10), b = CGRect(x: 30, y: 20, width: 10, height: 10)
    check("video: a window that moved is black where it was, where it is and in between", Mask.swept([a], [b]) == [CGRect(x: 0, y: 0, width: 40, height: 30)] && Mask.swept([a], [a]) == [a])
    check("video: one that came or went is black too", Mask.swept([], [b]) == [b] && Mask.swept([a, b], [b]) == [a, b, b])

    // Size: even, and never blown up.
    check("video: a big screen is made smaller, in even numbers", Shot.liveSize(CGSize(width: 1470, height: 956), scale: 2, maxPx: 2048) == (2048, 1332))
    check("video: a small one stays as it is", Shot.liveSize(CGSize(width: 1281, height: 801), scale: 1, maxPx: 2048) == (1280, 800) || Shot.liveSize(CGSize(width: 1281, height: 801), scale: 1, maxPx: 2048) == (1282, 802))

    // Pace: no more on their way than the phones keep up with.
    var w = Stream.Work()
    check("video: the first picture stands by itself", w.ready(0) && w.key)
    w.key = false
    for _ in 0..<Stream.ahead { w.fresh = true; w.out(new: true, 0) }
    check("video: then it waits until one is shown", !w.ready(100))
    w.told("got 1")
    check("video: and goes on", w.ready(100))
    w.told("got 99"); w.told("got x"); w.told("got")
    check("video: a number it never sent means nothing", w.got == 1)
    w.told("got \(w.sent)"); w.fresh = false
    check("video: a still screen is sent again until it is sharp", !w.ready(0) && w.ready(1))
    for _ in 0..<Stream.settleCount { w.out(new: false, 1) }
    w.told("got \(w.sent)")
    check("video: and then no more", !w.ready(1000))
    w.told("key")
    check("video: unless a phone needs a whole one", w.ready(1000) && w.key)
    w.rest = 2000
    check("video: with no picture to be had it rests, also when a phone waits for one", !w.ready(1000) && w.nap(1999.5) == 0.5 && w.nap(0) == 1 && w.ready(2000))
    check("video: number and time go in front", Array(Stream.head(258, 0.002)) == [0, 0, 1, 2, 0x40, 0, 0, 0, 0, 0, 0, 0])
    check("video: the name of the H.264", Stream.codec(Data([1, 0x64, 0, 0x32, 0xff])) == "avc1.640032")

    // The video chip, where there is one.
    if let film = Stream.Film(w: 640, h: 400) {
        let one = film.make(frame(640, 400, light: 60), key: true), two = film.make(frame(640, 400, light: 160), key: false), three = film.make(frame(640, 400, light: 90), key: true)
        check("video: a whole picture, one that builds on it, and a whole one when asked", one?.key == true && two?.key == false && three?.key == true)
        check("video: with what a browser needs to play it", one.map { Stream.codec($0.desc).hasPrefix("avc1.64") && $0.data.count > 20 } == true)
    }

    // A finger on the phone: Jarvis's own windows.
    let screen = CGRect(x: 0, y: 0, width: 1470, height: 956), win = { (pid: pid_t, r: CGRect, system: Bool) in Mask.OnScreen(pid: pid, system: system, bounds: r) }
    let panel = win(2, CGRect(x: 100, y: 100, width: 400, height: 300), false), overlay = win(2, screen, false), app = win(5, screen.insetBy(dx: 0, dy: 20), false), pointer = win(3, CGRect(x: 180, y: 180, width: 90, height: 90), false)
    let own = { (list: [Mask.OnScreen], p: CGPoint) in onOwnWindow(p, list, screens: [screen], app: { $0 == 2 }, ours: { $0 == 2 || $0 == 3 }) }, p = CGPoint(x: 200, y: 200)
    check("by hand: the panel over an app is Jarvis's own", own([overlay, win(9, screen, true), pointer, panel, app], p))
    check("by hand: beside it, or under another app, it isn't", !own([overlay, panel, app], CGPoint(x: 900, y: 500)) && !own([overlay, app, panel], p))
    check("by hand: the overlay over everything isn't in the way", !own([overlay, app], p) && !own([overlay], p))
}
