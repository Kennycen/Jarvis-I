# Phone app, part 2: chats, live screen, control and mode

> The owner said "go on and connect it" on 29 December 2026, so this is carried out in the same session, test first. Parts 3 (start and turn off) and 4 (hands-free, voice, photos and files) get their own plans.

**Goal:** the approved page works with the real Mac for past chats, the live screen, working the Mac by hand, and the mode.

**Spec:** [the phone app](../specs/2026-12-29-phone-app-design.md)

**Architecture:** the server (`phone/server.mjs`) only passes messages on; `sidekick.mjs` gives it hooks. New small modules do one job each: `phone/chats.mjs` (saved sessions as a chat), `phone/eye.mjs` (the kept-open picture helper), `phone/hand.mjs` (what a finger or key becomes for `jarvis-hands`). The page shows only what `state.can` lists.

## Rules that hold throughout

- Every action by hand goes through `checkPhoneAction`, with "Let phone taps click" on at the Mac, in Background or Drive, and never in the `HANDS_OFF` apps.
- What is typed is never logged and never shown to an AI. An error about it is told in fixed words, as the helper's own words can quote the field.
- Pictures only from `shared/shot.swift`, only while a phone looks, never on disk.
- Chats go out without hidden notes, tool data, pictures and "Get to know me".
- A stronger mode asks first. Nothing here changes Private mode.

## Messages

| From the phone | Meaning |
|---|---|
| `{type:'ask', text, chat?}` | `chat`: carry on with that saved one |
| `{type:'chats'}`, `{type:'chat', id}`, `{type:'new'}` | the list; one of them (`null`: the one of now); a fresh one |
| `{type:'view', on, big?}` | `big`: full screen, so a sharper picture |
| `{type:'tap', x, y, how?}` | `how`: `double` or `right` |
| `{type:'scroll', x, y, dx, dy}` | all as parts (0 to 1) of the Mac's screen |
| `{type:'type', text}`, `{type:'key', key}` | into the window in front; `key` from a fixed list |
| `{type:'mode', mode}` | asks first when it is stronger |

`state` gains `can`, `mode` and `busy`. The Mac answers with `chats` and `chat` (`{id, title, at, now, items}`).

## Tasks

- [x] **1. Saved chats** (`memory/store.mjs`, `phone/chats.mjs`, `tests/phone/phonechats.test.mjs`): `chatItems(session, folded)`, `listChats()`, `readChat(id)`. The newest chat is the one used last, not the one started last, also after a restart and when old ones are cleared.
- [x] **2. The safety rule** (`safety/safety.mjs`, `tests/safety/safety.test.mjs`): `checkPhoneAction` for `tap` with `how`, `scroll`, `type`, `key`; `PHONE_KEYS`.
- [x] **3. The hand** (`phone/hand.mjs`, `tests/phone/phonehand.test.mjs`): one thing at a time, scrolling joined up while one is under way, asks once before using the real pointer in Background.
- [x] **4. The picture** (`hands/watch.swift`, `voice/livewatch.mjs`, `phone/eye.mjs`, `tests/phone/phoneeye.test.mjs`): size on request, the screen's place in the answer; the old way where the helper can't.
- [x] **5. The helper by hand** (`hands/main.swift`, `hands/modes.swift`): `hand: true` plans reach the app under the finger, scroll by pixels, start at once.
- [x] **6. The server** (`phone/server.mjs`, its test): the messages above; a phone that missed a picture gets the next one whole.
- [x] **7. Wiring** (`sidekick.mjs`, `tests/e2e/phone-sidecar.test.mjs`): the real sidekick over HTTPS with a fake helper and model.
- [x] **8. The page** (`apps/phone/js`, `phonelook.test.mjs`): the real link sends and understands all of it; an old chat being read isn't mixed with the one of now.
- [x] **9. Texts and docs:** panel switch text, `docs/phone.md`, `architecture.md`, `handoff.md`; all checks.

## Most likely to go wrong

- The user's own line that starts with a bracket must not cut their message out of the chat.
- A menu that sticks out of its window: the tap belongs to the menu's app, not to the window behind it.
- A dropped picture followed by "nothing changed" would leave an old picture on the phone.
- Continuing an old chat while Jarvis works must wait, not cut the work off.
- The mode changes while a tap is under way: the helper gets the mode of that moment.

# Part 3: start and turn off

- [x] **10. The starter** (`phone/files.mjs` split out of the server, `phone/starter.mjs`, `phonestarter.mjs`, `tests/phone/phonestarter.test.mjs`): holds the phone's address while Jarvis is closed, serves the same page, and for a linked phone does one thing: opens Jarvis. It reads the list of linked phones and the certificate, and writes nothing.
- [x] **11. Handing over** (`phone/control.mjs`): Jarvis asks it to let go of the address (only from this Mac, with a header a web page can't send), then takes it. When Jarvis quits, the starter takes it back within two seconds.
- [x] **12. Registering** (`main.rs`, `tauri.macos.conf.json`, `launchd/*.plist`): macOS's own login items, only for the copy in Applications, only while the phone remote is on. Switched off in System Settings: it stays off, and the panel says where to switch it on.
- [x] **13. One address** (`phone/cert.mjs`, `lan.mjs`, `control.mjs`): the QR code uses the Mac's `.local` name; the certificate has the name and the address and stays when only the address changes.
- [x] **14. Awake** (`phone/awake.mjs`): no falling asleep by itself while a phone is connected, and for two minutes after.
- [x] **15. The page:** "Turning Jarvis off", "Jarvis is off" with Start, "Starting Jarvis".

# Part 4: hands-free, the voice, photos and files

- [x] **16. The voice** (`phone/voiceroute.mjs`): the answer to something asked on a phone is played by that phone, in Jarvis's voice, and the Mac stays quiet. The phone's pick: this phone, the Mac, not at all. No voice on the Mac, or it fails: the phone is told to use its own.
- [x] **17. Photos and files** (`phone/files-in.mjs`, `server.mjs` `/api/attach`): one at a time, up to 50 MB, held until the question comes. A photo goes along with it, a file is saved in `~/Jarvis/Files/From phone`: new names only, marked as from outside, never opened. `checkPhoneAction` has the rule.
- [x] **18. Who gets what:** photos and files from the phone, and the voice that is played there.
- [x] **19. Hands-free on the page** (`js/pause.js`, `js/talk.js`): talk, pause, hear the answer, talk again. It doesn't listen while Jarvis works or speaks, or while a question waits (those are answered by touch). Off when the page is left, and after three minutes without a word.
- [x] **20. The page** (`js/voice.js`, `js/attach.js`): playing the voice; the picked photo or file waits above the message bar.
