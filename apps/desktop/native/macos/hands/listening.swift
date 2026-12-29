// Whether another app is using the microphone: most likely a call or a recording, so Jarvis shows a meeting alert without
// saying it (agent/src/planner/meetings.mjs). macOS names the apps; nothing is heard or recorded, and it needs no permission.
import CoreAudio
import Foundation

/// Apple's own listeners (Siri, dictation) and Jarvis's are on nearly all the time and say nothing about a call. Everything
/// else counts, also com.apple.WebKit.GPU (a call in Safari) and avconferenced (FaceTime).
func isCall(bundle: String, name: String) -> Bool {
    if name.lowercased().hasPrefix("jarvis") || bundle == secretService || bundle == oldSecretService { return false }
    let b = bundle.lowercased(), n = name.lowercased()
    return !["corespeech", "siri", "assistant", "speechrecognition", "speech.", "dictation", "voicetrigger", "voiceover"].contains { b.hasPrefix("com.apple.") && b.contains($0) || n.hasPrefix($0) }
}

private func value<T>(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector, _ start: T) -> T? {
    var at = AudioObjectPropertyAddress(mSelector: selector, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0)
    var v = start, size = UInt32(MemoryLayout<T>.size)
    return withUnsafeMutablePointer(to: &v) { AudioObjectGetPropertyData(object, &at, 0, nil, &size, $0) } == noErr ? v : nil
}

/// nil: this macOS can't say (before 14.2).
func otherAppListening() -> Bool? {
    guard #available(macOS 14.2, *) else { return nil }
    let system = AudioObjectID(kAudioObjectSystemObject)
    var at = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyProcessObjectList, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0), size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(system, &at, 0, nil, &size) == noErr else { return nil }
    var ids = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
    guard AudioObjectGetPropertyData(system, &at, 0, nil, &size, &ids) == noErr else { return nil }
    return ids.prefix(Int(size) / MemoryLayout<AudioObjectID>.size).contains { id in
        guard value(id, kAudioProcessPropertyIsRunningInput, UInt32(0)) == 1, let pid = value(id, kAudioProcessPropertyPID, pid_t(0)) else { return false }
        let bundle = value(id, kAudioProcessPropertyBundleID, "" as CFString) as String? ?? ""
        var path = [CChar](repeating: 0, count: 4096)
        let name = proc_pidpath(pid, &path, UInt32(path.count)) > 0 ? (String(cString: path) as NSString).lastPathComponent : ""
        return isCall(bundle: bundle, name: name)
    }
}

func listeningChecks(_ check: (String, Bool) -> Void) {
    check("a call in Chrome, Zoom, Safari or FaceTime uses the microphone", isCall(bundle: "com.google.Chrome.helper", name: "Google Chrome Helper") && isCall(bundle: "us.zoom.xos", name: "zoom.us")
        && isCall(bundle: "com.apple.WebKit.GPU", name: "com.apple.WebKit.GPU") && isCall(bundle: "", name: "avconferenced"))
    check("Jarvis itself doesn't count", !isCall(bundle: "", name: "jarvis-voice") && !isCall(bundle: secretService, name: "jarvis"))
    check("neither do Siri and dictation", !isCall(bundle: "com.apple.CoreSpeech", name: "corespeechd") && !isCall(bundle: "com.apple.siri", name: "Siri") && !isCall(bundle: "", name: "corespeechd"))
}
