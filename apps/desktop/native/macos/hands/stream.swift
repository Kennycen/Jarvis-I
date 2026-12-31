// jarvis-hands stream: the main screen as live video, for a phone (agent/src/phone/film.mjs). The pictures come from
// Shot.Live, which blacks out what has to be; the Mac's video chip turns them into H.264, and they go out on stdout as
//   [length, 4 bytes, big-endian] [kind, 1 byte] [the rest]
//   kind 0: JSON. {"codec", "desc" (base64, avcC), "w", "h", "at": [x, y, width, height] in points} before the first picture
//           and when it changes; {"held": why, "text": words for the user} while there is no picture; {"unsupported": true}
//   kind 1: a picture that builds on the one before; kind 2: one that stands by itself. Both: [number, 4 bytes]
//           [when it was on screen, 8 bytes: milliseconds since 1970 as a double] [the H.264]
// One line each on stdin: "got <number>" (the phones have shown that one) and "key" (a phone needs one that stands by itself).
// At most `ahead` pictures are under way: when the Wi-Fi is slow, pictures are skipped here instead of queueing up, and that
// is what keeps the delay short. It ends when stdin closes, or when the screen is another one; the agent then starts it again.
import AppKit
import VideoToolbox

enum Stream {
    static let maxPx = 2048, ahead = 3, bitRate = 12_000_000
    static let settleCount = 3; private static let settleAfter = 0.2 // once it is still, the picture is sent again until it is sharp

    private static let outLock = NSLock()
    private static func say(_ kind: UInt8, _ body: Data) {
        var size = UInt32(body.count + 1).bigEndian
        outLock.lock(); defer { outLock.unlock() }
        FileHandle.standardOutput.write(Data(bytes: &size, count: 4) + [kind] + body)
    }
    private static func say(_ o: [String: Any]) { if let d = try? JSONSerialization.data(withJSONObject: o) { say(0, d) } }

    /// What goes before a picture: its number, and when it was on screen.
    static func head(_ n: UInt32, _ at: Double) -> Data {
        var n = n.bigEndian, at = (at * 1000).bitPattern.bigEndian
        return Data(bytes: &n, count: 4) + Data(bytes: &at, count: 8)
    }

    /// What is to be done, told by the three threads that know.
    struct Work {
        var fresh = false, key = true, sent: UInt32 = 0, got: UInt32 = 0
        var settle = 0, due = Double.infinity // when to look again without being told
        var rest = 0.0 // not before this: there was no picture just now
        func ready(_ now: Double) -> Bool { now >= rest && (fresh || key || now >= due) && sent &- got < UInt32(ahead) }
        /// How long to sleep unless something is told: a second at most, as another display can become the main one silently.
        func nap(_ now: Double) -> Double { min(1, max(0.005, (sent &- got >= UInt32(ahead) ? .infinity : fresh || key ? rest : max(due, rest)) - now)) }
        mutating func told(_ line: String) {
            let w = line.split(separator: " ")
            if w.first == "key" { key = true } else if w.first == "got", w.count > 1, let n = UInt32(w[1]), n <= sent, n > got { got = n }
        }
        /// A picture went out. new: with something new in it; else it was only made sharper.
        mutating func out(new: Bool, _ now: Double) {
            sent += 1
            settle = new ? settleCount : settle - 1
            due = settle > 0 ? now + settleAfter : .infinity
        }
    }

    static func screen() -> Never {
        guard #available(macOS 14.0, *) else { say(["unsupported": true]); exit(0) }
        let cond = NSCondition()
        var work = Work()
        func tell(_ f: (inout Work) -> Void) { cond.lock(); f(&work); cond.signal(); cond.unlock() }
        let now = { ProcessInfo.processInfo.systemUptime }
        Thread.detachNewThread {
            while let line = readLine() { tell { $0.told(line) } }
            exit(0) // Jarvis closed it, or is gone
        }
        Thread.detachNewThread {
            guard CGPreflightScreenCaptureAccess() else { say(["held": "permission"]); exit(0) }
            var live: Shot.Live
            do { live = try Shot.Live { tell { $0.fresh = true } } } catch { hold(error); Thread.sleep(forTimeInterval: 1); exit(0) }
            guard let size = live.start(maxPx: maxPx), let film = Film(w: size.w, h: size.h) else { say(["held": "failed"]); exit(0) }
            let b = live.area
            var told = Data(), held = ""
            while true {
                cond.lock()
                while !work.ready(now()), !live.ended { cond.wait(until: Date().addingTimeInterval(work.nap(now()))) }
                let fresh = work.fresh, key = work.key, n = work.sent + 1
                work.fresh = false; work.due = .infinity
                cond.unlock()
                if live.ended { exit(0) }
                autoreleasepool {
                    do {
                        guard let shot = try live.take() else { return tell { if live.again { $0.fresh = true } else { $0.rest = now() + 0.02 } } }
                        held = ""
                        guard let made = film.make(shot.px, key: key) else { return tell { $0.fresh = $0.fresh || fresh; $0.rest = now() + 0.01; $0.due = $0.rest } } // the chip skipped it
                        if made.desc != told {
                            told = made.desc
                            say(["codec": codec(told), "desc": told.base64EncodedString(), "w": size.w, "h": size.h, "at": [Int(b.minX), Int(b.minY), Int(b.width), Int(b.height)]])
                        }
                        tell { if key { $0.key = false }; $0.out(new: fresh || key, now()) }
                        say(made.key ? 2 : 1, head(n, shot.at) + made.data)
                    } catch {
                        let why = (error as? Mask.Hold)?.rawValue ?? "failed"
                        if why != held { held = why; hold(error) }
                        tell { $0.rest = now() + 0.3; $0.settle = 0; $0.key = true }
                    }
                }
            }
        }
        Watch.stay()
    }
    private static func hold(_ e: Error) { let h = e as? Mask.Hold; say(["held": h?.rawValue ?? "failed", "text": h?.text ?? ""]) }
    /// The name a browser knows this H.264 by, from its description (avcC).
    static func codec(_ avcC: Data) -> String { "avc1." + avcC.dropFirst().prefix(3).map { String(format: "%02x", $0) }.joined() }

    /// The video chip. Its low-latency way matters twice: it keeps no pictures back itself, and what it writes tells the phone
    /// that it needn't either. Without that, a browser showed each picture 10 pictures late (tried 30 December 2026).
    final class Film {
        private var session: VTCompressionSession?
        private var time: Int64 = 0
        init?(w: Int, h: Int) {
            guard #available(macOS 11.3, *) else { return nil }
            let spec = [kVTVideoEncoderSpecification_EnableLowLatencyRateControl: true] as CFDictionary
            guard VTCompressionSessionCreate(allocator: nil, width: Int32(w), height: Int32(h), codecType: kCMVideoCodecType_H264, encoderSpecification: spec, imageBufferAttributes: nil,
                                             compressedDataAllocator: nil, outputCallback: nil, refcon: nil, compressionSessionOut: &session) == noErr, let s = session else { return nil }
            for (k, v) in [(kVTCompressionPropertyKey_RealTime, true as CFTypeRef), (kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_High_AutoLevel),
                           (kVTCompressionPropertyKey_AllowFrameReordering, false as CFTypeRef), (kVTCompressionPropertyKey_AverageBitRate, bitRate as CFTypeRef),
                           (kVTCompressionPropertyKey_ExpectedFrameRate, 30 as CFTypeRef), (kVTCompressionPropertyKey_MaxKeyFrameInterval, 1_000_000 as CFTypeRef)] { VTSessionSetProperty(s, key: k, value: v) }
        }
        /// One picture. nil: the chip skipped it, to stay within the bit rate.
        func make(_ px: CVPixelBuffer, key: Bool) -> (data: Data, key: Bool, desc: Data)? {
            guard let s = session else { return nil }
            let done = DispatchSemaphore(value: 0), box = Made()
            time += 1
            let r = VTCompressionSessionEncodeFrame(s, imageBuffer: px, presentationTimeStamp: CMTime(value: time, timescale: 30), duration: .invalid,
                                                    frameProperties: key ? [kVTEncodeFrameOptionKey_ForceKeyFrame: true] as CFDictionary : nil, infoFlagsOut: nil) { _, _, sample in
                box.sample = sample
                _ = done.signal()
            }
            guard r == noErr, done.wait(timeout: .now() + 1) == .success, let sample = box.sample, let block = CMSampleBufferGetDataBuffer(sample), let format = CMSampleBufferGetFormatDescription(sample),
                  let desc = (CMFormatDescriptionGetExtension(format, extensionKey: kCMFormatDescriptionExtension_SampleDescriptionExtensionAtoms) as? [String: Any])?["avcC"] as? Data else { return nil }
            let n = CMBlockBufferGetDataLength(block)
            var data = Data(count: n)
            guard n > 0, data.withUnsafeMutableBytes({ CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: n, destination: $0.baseAddress!) }) == noErr else { return nil }
            let depends = (CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: false) as? [[CFString: Any]])?.first?[kCMSampleAttachmentKey_NotSync] as? Bool ?? false
            return (data, !depends, desc)
        }
        private final class Made: @unchecked Sendable { var sample: CMSampleBuffer? }
    }
}
