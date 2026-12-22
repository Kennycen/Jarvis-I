# Phase 4: speed and voice choice

Part of [the merge plan](2026-12-22-freefall-merge.md). Tests first, one local commit at the end.

## 0. Owner's decision from phase 3

"Skip Allow prompts" never skips the question before sending, deleting, paying or typing a password. Commands that do
one of these (`cantUndo` in `safety.mjs`) count too, for background agents as well.

## 1. Instant commands

- `core/instant.mjs`: what was asked, as a pure function. Ported from Freefall's `instant.py` with its cases. English and
  Spanish: scroll, page, tab, zoom, keys, click where the pointer is, type, open, "again". Anything unclear is `null`.
- `core/instantrun.mjs`: runs it through the same tools (`act_in_app`, `open`), so mode, questions and hands-off apps apply.
- A plan can be `quick`: only keys, scrolling and a click at the pointer. The helper then skips reading the window.

## 2. Early start

- The shell passes `partial` on as `voice_partial`. The first words look up the front window.
- Only scroll, tab and zoom may run before the keys are let go, once the words have held still. If more words follow, the
  model gets them all, with a note of what was already done.
- No screenshot is taken ahead: requests don't carry one, the model asks for it when it needs one.

## 3. Timing

`timing` lines in the local log: words in, first feedback, first action, done. No words are logged.
`node agent/bench/speed.mjs` prints the median and the slow end for instant and model requests.

## 4. Voice without Gemini

| | Gemini | OpenAI | This Mac |
|---|---|---|---|
| Spoken replies | as before | `gpt-realtime-2.1-mini` | the `say` voices, free, no key |
| Live call | as before | `gpt-realtime-2.1` | no |
| Phone voice notes | as before | `gpt-transcribe` | on-device speech recognition |

OpenAI's text-to-speech models (`tts-1`, `gpt-4o-mini-tts`) shut down on 6 January 2027, so they aren't used.
Needs an OpenAI API key; signing in with ChatGPT doesn't cover the voice services, and the panel says so.

## 5. Trial: act while the model writes

First measure how long writing an `act_in_app` call takes (`timing` logs it). Build it only if that is a large part.

## Checked by hand

Instant commands with Wi-Fi off; talk and hear replies with only an OpenAI key, and with only a local model.
