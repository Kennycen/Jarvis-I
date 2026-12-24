// Password managers, macOS' own password windows and the apps the user hid (the panel, under General): which windows are theirs, and which parts of them can be seen.
// shot.swift blacks those out of every picture, and gives no picture of such a window by itself.
//
// Adapted from Freefall's PasswordManagers.swift (https://github.com/walidboulanouar/freefall), under this licence:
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
import CoreGraphics

enum Vaults {
    private static let ids: Set<String> = [
        "com.1password.1password", "com.agilebits.onepassword7", "com.agilebits.onepassword-osx", "com.bitwarden.desktop", "org.keepassxc.keepassxc",
        "com.dashlane.dashlanephonefinal", "com.dashlane.Dashlane", "com.lastpass.LastPass", "me.proton.pass.electron", "ch.protonmail.pass",
        "com.apple.keychainaccess", "com.apple.Passwords", "com.apple.SecurityAgent",
    ]
    /// The start of an app's name, in small letters and digits only: a renamed or unlisted build still counts.
    private static let names = ["1password", "bitwarden", "keepass", "dashlane", "lastpass", "protonpass", "keychainaccess", "securityagent",
        // From Freefall's pull request #2999. Keeper by its whole name: other apps are called Keeper too.
        "keeperpasswordmanager", "enpass", "nordpass", "pwsafe", "passwordsafe"]
    private static func bare(_ s: String?) -> String { String((s ?? "").lowercased().filter { $0.isLetter || $0.isNumber }) }

    /// The apps the user hid, by id in small letters. The agent gives them to jarvis-hands in the environment and to
    /// jarvis-voice as a command, before the one that lets it take pictures at all (Shot.only).
    static var hidden: Set<String> {
        get { hiddenLock.lock(); defer { hiddenLock.unlock() }; return hiddenNow }
        set { hiddenLock.lock(); hiddenNow = newValue; hiddenLock.unlock() }
    }
    private static let hiddenLock = NSLock()
    private static var hiddenNow = parse(ProcessInfo.processInfo.environment["JARVIS_HIDE_APPS"])
    static func parse(_ list: String?) -> Set<String> {
        Set((list ?? "").split(separator: ",").map { $0.lowercased() }.filter { !$0.isEmpty && $0.allSatisfy { c in c.isASCII && (c.isLetter || c.isNumber || "._-".contains(c)) } })
    }
    static func isHidden(_ bundle: String?) -> Bool { bundle.map { hidden.contains($0.lowercased()) } ?? false }

    static func matches(bundle: String?, app: String?, title: String?) -> Bool {
        if let bundle, ids.contains(bundle) || isHidden(bundle) { return true }
        // System Settings shows passwords in a pane of that name.
        if bundle == "com.apple.systempreferences", bare(title) == "passwords" { return true }
        let name = bare(app)
        return name == "passwords" || names.contains { name.hasPrefix($0) }
    }

    struct Seen { let pid: pid_t; let vault: Bool; let covers: Bool; let bounds: CGRect }
    /// The windows on screen, front to back. covers: whether it hides what is behind it in a picture: a normal, fully
    /// opaque window that isn't Jarvis' own (those are left out, so what is behind them shows).
    static func onScreen() -> [Seen] {
        let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        var bundles: [pid_t: String?] = [:]
        return list.compactMap { w in
            guard let pid = w[kCGWindowOwnerPID as String] as? Int32, let b = w[kCGWindowBounds as String] as? NSDictionary,
                  let r = CGRect(dictionaryRepresentation: b as CFDictionary), r.width > 0, r.height > 0 else { return nil }
            if bundles[pid] == nil { bundles[pid] = .some(NSRunningApplication(processIdentifier: pid)?.bundleIdentifier) }
            let covers = (w[kCGWindowLayer as String] as? Int ?? -1) == 0 && (w[kCGWindowAlpha as String] as? Double ?? 0) >= 1
                && (w[kCGWindowSharingState as String] as? Int ?? 0) != 0 && !Shot.isOurs(pid)
            return Seen(pid: pid, vault: matches(bundle: bundles[pid] ?? nil, app: w[kCGWindowOwnerName as String] as? String, title: w[kCGWindowName as String] as? String), covers: covers, bounds: r)
        }
    }

    /// The parts of password managers' windows that show.
    static func rects(_ list: [Seen]) -> [CGRect] {
        var out: [CGRect] = [], above: [CGRect] = []
        for w in list {
            if w.vault { out += visible(w.bounds, above) }
            if w.covers { above.append(w.bounds) }
        }
        return out
    }
    /// Whether this app is a password manager, or shows a window with passwords.
    static func isVault(_ pid: pid_t, _ list: [Seen]) -> Bool {
        let app = NSRunningApplication(processIdentifier: pid)
        return matches(bundle: app?.bundleIdentifier, app: app?.localizedName, title: nil) || list.contains { $0.pid == pid && $0.vault }
    }

    /// Why there is no picture of this app and nothing is read in it; nil when it may be looked at.
    static func hold(_ pid: pid_t, _ list: [Seen]) -> Mask.Hold? {
        isHidden(NSRunningApplication(processIdentifier: pid)?.bundleIdentifier) ? .hiddenApp : isVault(pid, list) ? .vault : nil
    }

    /// `rect` without what lies under the windows above it.
    static func visible(_ rect: CGRect, _ above: [CGRect]) -> [CGRect] {
        above.reduce([rect]) { parts, hole in
            parts.flatMap { p -> [CGRect] in
                let h = p.intersection(hole)
                guard !h.isNull, !h.isEmpty else { return [p] }
                return [CGRect(x: p.minX, y: p.minY, width: p.width, height: h.minY - p.minY), CGRect(x: p.minX, y: h.maxY, width: p.width, height: p.maxY - h.maxY),
                        CGRect(x: p.minX, y: h.minY, width: h.minX - p.minX, height: h.height), CGRect(x: h.maxX, y: h.minY, width: p.maxX - h.maxX, height: h.height)]
                    .filter { $0.width > 0 && $0.height > 0 }
            }
        }
    }
}
