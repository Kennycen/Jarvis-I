# Phase 5: privacy

Part of [the merge plan](2026-12-22-freefall-merge.md). Tests first, one local commit at the end.

## 1. Password masking (Mac)

- `native/macos/shared/mask.swift`, adapted from Freefall's `SecureFieldMask.swift`. In `shared/`, not `hands/` as the plan
  said, because the voice helper takes pictures too (circled areas).
- **Only `shared/shot.swift` may take a picture.** Everything goes through it, so nothing can forget the mask. A test looks
  for `screencapture` and ScreenCaptureKit anywhere else.
- The focused field is checked before and after the picture. If it can't be checked, or Accessibility is off, there is no
  picture and the answer says why in plain words (`held`).
- Other password fields on screen are searched for as well as time allows (every app with a window in the picture).
- Window pictures come from `screencapture -l`, so an unmasked file exists for a moment in the user's own temp folder. It
  is masked and rewritten, or deleted, before its name is given to anyone.
- **Area snap (⌃⌥A):** macOS doesn't say which area was picked. The helper follows the mouse and accepts the place only if
  its size fits the picture. If it doesn't fit and a password field is on screen, the picture isn't used.
- Text search inside a window (OCR, `refine`) stays on this Mac, so it is masked where possible but never held.
- `snapshot.rs`, named in the plan, only fades the overlays. It takes no pictures.

## 2. Private mode (Mac)

- `config.privateApp` (`{ id, name }`), picked in the command centre. The model can't change it.
- The agent sets `JARVIS_ONLY_APP` in its own environment, so every hands helper it starts has it. The voice helper gets it
  with `voice_config` and takes no pictures until it has heard which it is.
- In the helper, `windows()` lists only that app, so finding, reading, clicking and "front" can't reach another one.
  Pictures of the screen show only its windows; the rest is black.
- The agent refuses `open` (other apps and links), `run_command` and connections meanwhile (`checkPrivate` in
  `modes.mjs`): each could reach other apps.
- Its window is gone: nothing is captured, read or sent, and the answer says so.

## 3. Who gets what

- `safety/whogets.mjs`: from the model, voice, Live and phone settings to lines like "Screen: Google, when you ask".
  A pure function, used by the command centre and the first-run screen.
- One first-run screen in the setup guide, right after the AI and the voice are picked: only then is it known who gets what.
  Its button is "I agree". Nothing has been asked of the AI by then.

## 4. App notes

- `memory/appnotes.mjs`: `~/Jarvis/Data/app-notes.json`, 10 apps with 5 notes of 200 characters. Rules from Freefall's
  `app_notes.py`.
- Sent only with a look at that app (`noted()` in `core/tools.mjs`), again after another app or a new question. So also when
  a task works in it behind another window. They never change the safety rules.
- Edited on the Memory page, or by voice (`app_note` tool).

## Not covered, and said so

- Apps that don't report their fields, and a password shown in plain text ("show password").
- Windows and Linux: no masking and no Private mode yet. The picker isn't shown there and the first-run screen says that
  password fields aren't hidden.

## Checked by hand

A login page in Safari and Chrome: the saved picture shows a black box. Private mode never shows another app.
