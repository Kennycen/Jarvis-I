// The user's calendars, through macOS (EventKit): everything the Calendar app shows, Google and iCloud ones included when they
// are added in System Settings. The agent decides what to do and asks first (agent/src/skills/builtin/calendar.mjs); this
// reads and writes. macOS asks the user once whether Jarvis may use the calendar.
//   calendar list '{"from":s,"to":s,"query":""}'   calendar calendars   calendar get|delete '{"id":"","start":s}'
//   calendar soon '{"from":s,"to":s}'   what's coming up, for the alerts before a meeting (agent/src/planner/meetings.mjs)
//   calendar add '{"title":"","start":s,"end":s,"allDay":false,...}'    calendar change '{"id":"","start":s,"set":{...}}'
// Times are seconds since 1970.
import CoreGraphics
import EventKit
import Foundation

private let store = EKEventStore()
private let deniedText = "Jarvis isn't allowed to use the calendar. Tell the user: open System Settings, Privacy & Security, Calendars, and give Jarvis full access. Then ask again."

/// Asks macOS (the user, the first time), and waits for the answer. Stops here without full access.
private func needAccess() {
    let done = DispatchSemaphore(value: 0)
    var ok = false
    let answer: (Bool, Error?) -> Void = { yes, _ in ok = yes; done.signal() }
    if #available(macOS 14.0, *) { store.requestFullAccessToEvents(completion: answer) } else { store.requestAccess(to: .event, completion: answer) }
    if done.wait(timeout: .now() + 110) == .timedOut { fail("macOS asked the user whether Jarvis may use the calendar and got no answer yet. Tell them to press Allow, then ask again.") }
    if !ok { fail(deniedText) }
}

private func facts(_ e: EKEvent) -> [String: Any] {
    var o: [String: Any] = ["id": e.eventIdentifier ?? "", "title": e.title ?? "", "start": e.startDate.timeIntervalSince1970, "end": e.endDate.timeIntervalSince1970,
                            "allDay": e.isAllDay, "calendar": e.calendar?.title ?? "", "repeats": e.hasRecurrenceRules || e.isDetached,
                            // Changing or deleting one with other people in it tells them.
                            "people": (e.attendees ?? []).filter { !$0.isCurrentUser }.count, "editable": e.calendar?.allowsContentModifications ?? false]
    if let p = e.location, !p.isEmpty { o["place"] = p }
    if let n = e.notes, !n.isEmpty { o["notes"] = String(n.prefix(300)) }
    return o
}

/// Only looks: never makes macOS ask.
private func mayRead() -> Bool {
    let s = EKEventStore.authorizationStatus(for: .event)
    if #available(macOS 14.0, *) { return s == .fullAccess }
    return s == .authorized
}

/// The web links in an event: its own address first, then the ones in its place and notes.
func webLinks(in texts: [String?]) -> [String] {
    guard let find = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) else { return [] }
    var seen: [String] = []
    for t in texts.compactMap({ $0 }) {
        let t = String(t.prefix(20_000))
        for m in find.matches(in: t, range: NSRange(t.startIndex..., in: t)) {
            guard let u = m.url, u.scheme?.lowercased() == "https", !seen.contains(u.absoluteString) else { continue }
            seen.append(u.absoluteString)
            if seen.count == 30 { return seen }
        }
    }
    return seen
}

private func soonFacts(_ e: EKEvent) -> [String: Any] {
    var o = facts(e)
    o["notes"] = nil
    o["links"] = webLinks(in: [e.url?.absoluteString, e.location, e.notes])
    o["cancelled"] = e.status == .canceled
    o["declined"] = (e.attendees ?? []).contains { $0.isCurrentUser && $0.participantStatus == .declined }
    o["free"] = e.availability == .free
    return o
}

func calendarChecks(_ check: (String, Bool) -> Void) {
    check("the meeting's link is found in its notes, once", webLinks(in: ["https://zoom.us/j/1?pwd=a", "Room 2", "Join: https://zoom.us/j/1?pwd=a\nor <https://meet.google.com/abc-defg-hij>."]) == ["https://zoom.us/j/1?pwd=a", "https://meet.google.com/abc-defg-hij"])
    check("plain http and other addresses aren't links to a meeting", webLinks(in: ["http://zoom.us/j/1", "file:///etc/hosts", "me@example.com", nil]).isEmpty)
}

/// The one event meant: of a repeating one, the time that starts then.
private func event(_ q: [String: Any]) -> EKEvent {
    guard let id = q["id"] as? String, let at = q["start"] as? Double else { fail("bad event") }
    let day = store.predicateForEvents(withStart: Date(timeIntervalSince1970: at - 60), end: Date(timeIntervalSince1970: at + 60), calendars: nil)
    guard let e = store.events(matching: day).first(where: { $0.eventIdentifier == id && abs($0.startDate.timeIntervalSince1970 - at) < 1 }) else {
        fail("That event isn't there any more, or it was moved. List the events again.")
    }
    return e
}

private func fill(_ e: EKEvent, _ s: [String: Any]) {
    if let t = s["title"] as? String { e.title = t }
    if let d = s["allDay"] as? Bool { e.isAllDay = d }
    if let t = s["start"] as? Double { e.startDate = Date(timeIntervalSince1970: t) }
    if let t = s["end"] as? Double { e.endDate = Date(timeIntervalSince1970: t) }
    if let p = s["place"] as? String { e.location = p }
    if let n = s["notes"] as? String { e.notes = n }
    if let m = s["remind"] as? Double { e.alarms = [EKAlarm(relativeOffset: -m * 60)] }
    if let name = s["calendar"] as? String {
        let can = store.calendars(for: .event).filter { $0.allowsContentModifications }
        guard let c = can.first(where: { $0.title.localizedCaseInsensitiveCompare(name) == .orderedSame }) else {
            fail("There's no calendar called \"\(name)\" that can be changed. There are: \(can.map(\.title).joined(separator: ", ")).")
        }
        e.calendar = c
    }
}
private func written(_ work: () throws -> Void) { do { try work() } catch { fail("The calendar didn't take it: \(error.localizedDescription)") } }

func calendarCommand(_ args: [String]) -> Never {
    guard let what = args.first else { fail("usage: calendar <what> [json]") }
    let q = args.count > 1 ? ((try? JSONSerialization.jsonObject(with: Data(args[1].utf8))) as? [String: Any]) ?? [:] : [:]
    if case .app = Shot.only { out(["ok": false, "held": "private", "error": "Private mode is on, so I don't look at the calendar."]) }
    if what == "soon" {
        guard let from = q["from"] as? Double, let to = q["to"] as? Double, to > from else { fail("bad dates") }
        // How long nobody has touched the mouse or keyboard, and whether they're in a call.
        var o: [String: Any] = ["ok": true, "access": mayRead(), "events": [[String: Any]](), "mic": otherAppListening() ?? NSNull() as Any,
                                "idle": Int(CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!))]
        if mayRead() {
            // Calendars that others publish (sports, holidays) and birthdays aren't the user's own plans.
            let own = store.calendars(for: .event).filter { $0.type != .subscription && $0.type != .birthday }
            let found = own.isEmpty ? [] : store.events(matching: store.predicateForEvents(withStart: Date(timeIntervalSince1970: from), end: Date(timeIntervalSince1970: to), calendars: own))
            o["events"] = found.sorted { $0.startDate < $1.startDate }.prefix(60).map(soonFacts)
        }
        out(o)
    }
    needAccess()
    switch what {
    case "calendars":
        let usual = store.defaultCalendarForNewEvents?.calendarIdentifier
        out(["ok": true, "calendars": store.calendars(for: .event).map { ["name": $0.title, "account": $0.source?.title ?? "", "editable": $0.allowsContentModifications, "usual": $0.calendarIdentifier == usual] }])
    case "list":
        guard let from = q["from"] as? Double, let to = q["to"] as? Double, to > from else { fail("bad dates") }
        let words = (q["query"] as? String ?? "").trimmingCharacters(in: .whitespaces)
        let all = store.events(matching: store.predicateForEvents(withStart: Date(timeIntervalSince1970: from), end: Date(timeIntervalSince1970: to), calendars: nil))
            .filter { e in words.isEmpty || [e.title, e.location, e.notes].contains { $0?.range(of: words, options: [.caseInsensitive, .diacriticInsensitive]) != nil } }
            .sorted { $0.startDate < $1.startDate }
        out(["ok": true, "total": all.count, "events": all.prefix(60).map(facts)])
    case "get":
        out(["ok": true, "event": facts(event(q))])
    case "add":
        guard q["title"] is String, q["start"] is Double, q["end"] is Double else { fail("bad event") }
        let e = EKEvent(eventStore: store)
        e.calendar = store.defaultCalendarForNewEvents
        fill(e, q)
        if e.calendar == nil { fail("There's no calendar to put it in. Tell the user to add an account or a calendar in the Calendar app first.") }
        written { try store.save(e, span: .thisEvent, commit: true) }
        out(["ok": true, "event": facts(e)])
    case "change":
        let e = event(q)
        fill(e, q["set"] as? [String: Any] ?? [:])
        written { try store.save(e, span: .thisEvent, commit: true) }
        out(["ok": true, "event": facts(e)])
    case "delete":
        let e = event(q)
        written { try store.remove(e, span: .thisEvent, commit: true) }
        out(["ok": true])
    default: fail("unknown calendar command")
    }
}
