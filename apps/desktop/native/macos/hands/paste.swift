// Puts text in by pasting: an editor takes that as it is, while typed line breaks get its own indentation on top. What was on
// the clipboard is put back.
import Cocoa

/// Clipboard managers leave out what carries these marks (nspasteboard.org).
let SKIP_MARKS: Set<NSPasteboard.PasteboardType> = [.init("org.nspasteboard.TransientType"), .init("org.nspasteboard.ConcealedType")]
/// Everything on a clipboard, in every form it is there.
struct Clip { let items: [[NSPasteboard.PasteboardType: Data]] }
func clipOf(_ board: NSPasteboard) -> Clip {
    Clip(items: (board.pasteboardItems ?? []).map { item in item.types.reduce(into: [:]) { $0[$1] = item.data(forType: $1) } })
}
/// Puts the text there. The number says whether it is still the last thing copied (restoreClip).
func putOnClip(_ s: String, _ board: NSPasteboard) -> Int {
    let item = NSPasteboardItem()
    item.setString(s, forType: .string)
    for mark in SKIP_MARKS { item.setString("", forType: mark) }
    board.clearContents()
    board.writeObjects([item])
    return board.changeCount
}
/// Puts back what was there, unless something else was copied since: then that stays.
func restoreClip(_ old: Clip, _ board: NSPasteboard, ours: Int) {
    guard board.changeCount == ours else { return }
    board.clearContents()
    board.writeObjects(old.items.filter { !$0.isEmpty }.map { forms in
        let item = NSPasteboardItem()
        for (type, data) in forms { item.setData(data, forType: type) }
        return item
    })
}
/// A box that keeps one line and turns every line break into a space.
func oneLineBox(_ role: String) -> Bool { ["AXTextField", "AXSearchField", "AXComboBox"].contains(role) }

/// Puts back the clipboard a paste is using. The stop signal calls it too, from another thread.
private let clipLock = NSLock()
private var clipBack: (() -> Void)?
func giveClipBack() { clipLock.lock(); let back = clipBack; clipBack = nil; clipLock.unlock(); back?() }
/// How long the app gets to read the clipboard: put back sooner, it would paste what the user had copied.
let PASTE_WAIT = 1.5
enum PutIn { case type, pasteElseType, paste }
/// How text goes into a field. Code: only pasted. More than one line on a web page: pasted too, since editors there lose
/// letters around a typed line break or make a list of it; typed after all when the paste changed nothing. shows: what the
/// field holds now, nil when it doesn't tell: then nobody could see whether the paste took.
func howToPut(_ text: String, web: Bool, shows: String?) -> PutIn {
    if hasLayout(text) { return .paste }
    guard web, let shows, !onlyInvisible(shows), text.trimmingCharacters(in: .whitespacesAndNewlines).contains(where: \.isNewline) else { return .type }
    return .pasteElseType
}
/// Whether a field being filled still has to be typed in; everything in it is selected first, so a paste that shows late is
/// replaced. there: the field shows the text, also when it held the same text before.
func fillAfterPaste(_ way: PutIn, before: String?, now: String?, there: Bool) -> Bool { way == .type || (way == .pasteElseType && now == before && !there) }
/// The same at the cursor, where nothing can be replaced: only when the paste never went out.
func typeAfterPaste(_ way: PutIn, pasted: Bool) -> Bool { way == .type || (way == .pasteElseType && !pasted) }
/// Pastes into the field with the keyboard. borrow: the real keyboard may be asked for if it needs that. landed: the text is there as written. False: the keys couldn't be pressed.
func pasteText(_ s: String, _ app: AXUIElement, borrow: Bool, landed: () -> Bool) -> Bool {
    guard mayPost() else { return false }
    let board = NSPasteboard.general, old = clipOf(board), ours = putOnClip(s, board)
    clipLock.lock(); clipBack = { restoreClip(old, board, ours: ours) }; clipLock.unlock()
    defer { giveClipBack() }
    let item = inBackground ? pressMenuShortcut(app, "cmd+v", press: MENU_WORKS_BEHIND) : .notFound
    switch shortcutRoute(item: item, appInFront: !inBackground, trustMenu: MENU_WORKS_BEHIND) {
    case .menu: break
    case .realKeyboard: guard borrow || mayBorrow, withRealCursor(raise: false, { pressKey("cmd+v") }) == true else { return false }
    case .sendKey: guard pressKey("cmd+v") else { return false }
    }
    let end = Date().addingTimeInterval(PASTE_WAIT)
    while Date() < end { Thread.sleep(forTimeInterval: 0.1); if landed() { Thread.sleep(forTimeInterval: 0.1); break } }
    return true
}

func pasteChecks(_ check: (String, Bool) -> Void) {
    // Clipboards of their own: the user's isn't touched.
    let board = NSPasteboard.withUniqueName()
    defer { board.releaseGlobally() }
    let picture = Data([1, 2, 3, 4]), png = NSPasteboard.PasteboardType.png
    let fill = { board.clearContents(); let a = NSPasteboardItem(), b = NSPasteboardItem(); a.setData(picture, forType: png); a.setString("a cat", forType: .string); b.setString("second", forType: .string); board.writeObjects([a, b]) }
    fill()
    let old = clipOf(board), ours = putOnClip("a:\n\tb", board)
    check("clipboard: the text is on it, marked so clipboard managers skip it", board.string(forType: .string) == "a:\n\tb" && Set(board.types ?? []).isSuperset(of: SKIP_MARKS))
    restoreClip(old, board, ours: ours)
    check("clipboard: what was there is back, pictures and all items", board.pasteboardItems?.count == 2 && board.pasteboardItems?[0].data(forType: png) == picture && board.pasteboardItems?[0].string(forType: .string) == "a cat" && board.pasteboardItems?[1].string(forType: .string) == "second")
    let again = clipOf(board), mine = putOnClip("code", board)
    board.clearContents(); board.setString("copied by the user", forType: .string)
    restoreClip(again, board, ours: mine)
    check("clipboard: something the user copied meanwhile stays", board.string(forType: .string) == "copied by the user")
    board.clearContents()
    let empty = clipOf(board), n = putOnClip("code", board)
    restoreClip(empty, board, ours: n)
    check("clipboard: an empty one is empty again", board.string(forType: .string) == nil)
    let code = "def f(n):\n    return 1", letter = "Hi Sam,\n\nSee you"
    check("code is only ever pasted", howToPut(code, web: true, shows: "") == .paste && howToPut(code, web: false, shows: nil) == .paste)
    check("a letter on a page is pasted, else typed", howToPut(letter, web: true, shows: "") == .pasteElseType && howToPut(letter, web: true, shows: "old words") == .pasteElseType)
    check("typed as before: one line, an app's own field, and a page that shows no text to check", howToPut("Hi Sam", web: true, shows: "") == .type && howToPut("name\n", web: true, shows: "") == .type && howToPut(letter, web: false, shows: "") == .type && howToPut(letter, web: true, shows: nil) == .type && howToPut(letter, web: true, shows: "\u{200B}") == .type)
    check("fill types after a paste only when it changed nothing", fillAfterPaste(.pasteElseType, before: "", now: "", there: false) && !fillAfterPaste(.pasteElseType, before: letter, now: letter, there: true) && !fillAfterPaste(.pasteElseType, before: "", now: "Hi", there: false) && !fillAfterPaste(.paste, before: "", now: "", there: false) && fillAfterPaste(.type, before: nil, now: nil, there: false))
    check("type never adds to a paste that went out: a slow page would have it twice", !typeAfterPaste(.pasteElseType, pasted: true) && typeAfterPaste(.pasteElseType, pasted: false) && typeAfterPaste(.type, pasted: false) && !typeAfterPaste(.paste, pasted: false))
    check("boxes of one line", oneLineBox("AXTextField") && oneLineBox("AXSearchField") && oneLineBox("AXComboBox") && !oneLineBox("AXTextArea") && !oneLineBox("AXWebArea"))
}
