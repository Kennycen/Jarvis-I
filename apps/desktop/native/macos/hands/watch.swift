// jarvis-hands watch: looks at the main screen for a Live call (agent/src/voice/livewatch.mjs) or a phone (agent/src/
// phone/eye.mjs). One question a line on stdin, "look" or "fresh" (even when nothing changed), with the picture's longest
// side in pixels after it if it shouldn't be maxPx; one answer a line on stdout:
//   {"jpg": base64}  the screen now, as Shot takes it: passwords and password managers black, only Private mode's app;
//                    "at": [x, y, width, height] is where that screen is, in points, for a phone's taps
//   {"same": true}   nothing changed since the last picture
//   {"held": why}    no picture: a Mask.Hold, "permission" (Screen Recording is off) or "failed"
//   {"unsupported": true}  this macOS can't, and it ends
// `camera-watch` answers the same way for the camera (camera.swift): run() takes what to look with.
// `watch cards` is a phone's: Jarvis' own cards and windows are in it.
// Whether something changed is seen from a tiny grey picture that stays in memory here. It ends when stdin closes.
import AppKit

enum Watch {
    static let maxPx = 1280 // what the Live services use of a screen
    private static let threshold = 24 // of 255: noise and shades that barely differ are no change (as Freefall does)

    /// Whether two tiny pictures differ anywhere. Another size is a change.
    static func changed(_ a: [UInt8]?, _ b: [UInt8]) -> Bool {
        guard let a, a.count == b.count else { return true }
        return zip(a, b).contains { abs(Int($0) - Int($1)) > threshold }
    }

    private static func say(_ o: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: o) else { return }
        FileHandle.standardOutput.write(d + Data("\n".utf8))
    }

    /// What is looked with: glance is the tiny grey picture, image the one that goes out; held says why there is none.
    struct Eye { let held: () -> String?; let glance: () throws -> [UInt8]?; let image: (Int) throws -> CGImage?; var place: () -> [Int]? = { nil } }

    /// A question: whether the whole picture is wanted, and how large.
    static func question(_ line: String) -> (fresh: Bool, px: Int) {
        let words = line.split(separator: " ")
        return (words.first == "fresh", words.count > 1 ? Int(words[1]).map { min(2560, max(320, $0)) } ?? maxPx : maxPx)
    }

    static func screen(cards: Bool = false) -> Never {
        guard #available(macOS 14.0, *) else { say(["unsupported": true]); exit(0) }
        run(Eye(held: { CGPreflightScreenCaptureAccess() ? nil : "permission" }, glance: { try Shot.glance(cards: cards) }, image: { try Shot.image(nil, maxPx: $0, cards: cards) }, place: {
            let b = CGDisplayBounds(CGMainDisplayID())
            return [Int(b.minX), Int(b.minY), Int(b.width), Int(b.height)]
        }))
    }

    static func run(_ eye: Eye) -> Never {
        let asked = DispatchSemaphore(value: 0), lock = NSLock()
        var fresh = false, px = maxPx
        Thread.detachNewThread {
            while let line = readLine() {
                let q = question(line)
                lock.lock(); if q.fresh { fresh = true }; px = q.px; lock.unlock()
                asked.signal()
            }
            exit(0) // Jarvis closed it, or is gone: also in the middle of a picture
        }
        Thread.detachNewThread {
            var last: [UInt8]?
            while true {
                asked.wait()
                autoreleasepool {
                    lock.lock(); let whole = fresh, size = px; fresh = false; lock.unlock()
                    if let why = eye.held() { return say(["held": why]) }
                    do {
                        guard let now = try eye.glance() else { return say(["held": "failed"]) }
                        if !whole, !changed(last, now) { return say(["same": true]) }
                        guard let img = try eye.image(size), let jpg = Shot.jpeg(img) else { return say(["held": "failed"]) }
                        last = now
                        var answer: [String: Any] = ["jpg": jpg.base64EncodedString()]
                        if let at = eye.place() { answer["at"] = at }
                        say(answer)
                    } catch { say(["held": (error as? Mask.Hold)?.rawValue ?? "failed"]) }
                }
            }
        }
        stay()
    }

    /// The main thread of a helper that stays open: macOS only tells a program which app is in front while it runs like this.
    static func stay() -> Never {
        _ = NSWorkspace.shared.frontmostApplication
        Timer.scheduledTimer(withTimeInterval: 3600, repeats: true) { _ in }
        while true { RunLoop.main.run(mode: .default, before: .distantFuture) }
    }
}
