// jarvis-hands watch: looks at the main screen for a Live call (agent/src/voice/livewatch.mjs). One question a line on
// stdin, "look" or "fresh" (even when nothing changed); one answer a line on stdout:
//   {"jpg": base64}  the screen now, as Shot takes it: passwords and password managers black, only Private mode's app
//   {"same": true}   nothing changed since the last picture
//   {"held": why}    no picture: a Mask.Hold, "permission" (Screen Recording is off) or "failed"
//   {"unsupported": true}  this macOS can't, and it ends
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

    static func run() -> Never {
        guard #available(macOS 14.0, *) else { say(["unsupported": true]); exit(0) }
        let asked = DispatchSemaphore(value: 0), lock = NSLock()
        var fresh = false
        Thread.detachNewThread {
            while let line = readLine() {
                lock.lock(); if line == "fresh" { fresh = true }; lock.unlock()
                asked.signal()
            }
            exit(0) // Jarvis closed it, or is gone: also in the middle of a picture
        }
        Thread.detachNewThread {
            var last: [UInt8]?
            while true {
                asked.wait()
                autoreleasepool {
                    lock.lock(); let whole = fresh; fresh = false; lock.unlock()
                    guard CGPreflightScreenCaptureAccess() else { return say(["held": "permission"]) }
                    do {
                        guard let now = try Shot.glance() else { return say(["held": "failed"]) }
                        if !whole, !changed(last, now) { return say(["same": true]) }
                        guard let img = try Shot.image(nil, maxPx: maxPx), let jpg = Shot.jpeg(img) else { return say(["held": "failed"]) }
                        last = now
                        say(["jpg": jpg.base64EncodedString()])
                    } catch { say(["held": (error as? Mask.Hold)?.rawValue ?? "failed"]) }
                }
            }
        }
        // macOS only tells a program which app is in front while its main thread runs like this.
        _ = NSWorkspace.shared.frontmostApplication
        Timer.scheduledTimer(withTimeInterval: 3600, repeats: true) { _ in }
        while true { RunLoop.main.run(mode: .default, before: .distantFuture) }
    }
}
