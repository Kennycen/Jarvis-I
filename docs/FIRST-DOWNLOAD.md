# Phase 8: the first Mac download

**Goal:** someone who isn't technical can download Jarvis for an Apple silicon Mac from this repo's GitHub page, open it
and start talking, and the licences are in order.

**Changed on 25 December 2026:** the Claude sign-in stays until the first release and then comes out, so step 2 below becomes removing it. Windows comes along
with the Mac version, and there is a website. The credits part of step 1 is done. How it all works: [PUBLISHING.md](PUBLISHING.md).

**State:** on hold. The owner wants to test everything first and isn't sharing the app yet, so the licence work waits and
the Claude Agent SDK stays in the app for now. Step 2 below has to happen before anyone else gets a copy.

## What the owner decided (22 December 2026)

| Question | Decision |
|---|---|
| Name | Stays "Jarvis" for now |
| Repo and history | This public repo, history as it is |
| Sign in with Claude | Stays |
| First download | Mac, without a paid Apple account |

## What was found

- **No Mark LV code is left** in the app. Porting its orb was planned but never done: `overlay/jarvis.js` still draws the
  original globe. Old commits do hold the Python code, under CC BY-NC 4.0.
- **Sign in with Claude works** from Jarvis's code through to Claude Code and our tools (one real request). The browser
  step wasn't tried.
- **The Claude Agent SDK is proprietary** and bundled into `sidekick.mjs`. The AGPL asks for the source of everything in
  the program, and its owners include Eric Tech and the makers of gg-agent, so we can't grant an exception for them.
- **Anthropic's [rules](https://code.claude.com/docs/en/legal-and-compliance)** don't permit other apps to offer Claude.ai
  sign-in or to send requests through people's Claude plans without its approval. API keys are fine.
- **Weather:** Open-Meteo's free service is for non-commercial use. Its examples include apps without subscriptions or
  advertising. It needs a credit.
- The app id was Eric Tech's, `com.erictech.jarvis`. Since 0.3.0 it is `io.github.kennycen.jarvis`, and keys saved under the old one are found.
- `npm audit` lists 9 known problems in the agent's packages, one of them critical (Windows only).
- The build is for Apple silicon only. There is no Intel Mac here to test on.

## Part A: put the project in order (nothing is published)

1. **Licences.** `LICENSE` (AGPL-3.0) at the top, `LICENSES/` restored from `7f74b39` with today's paths, Freefall's MIT
   notice, every npm and Rust package, and a note on which old commits hold CC BY-NC code. A script makes the package
   list, and `scripts/check.sh` fails when it is out of date.
2. **Claude without the bundled SDK.** Talk to the Claude Code program directly; it is already downloaded at sign-in,
   not shipped. Same tools, same safety checks. If that doesn't work well, the SDK is downloaded at sign-in too.
   A test fails if the SDK is found in the bundle.
3. **Package fixes.** `npm audit fix`, in a commit of its own, with every check run after it.
4. **Our own identity.** A new app id, moving saved keys across so nobody types them again. macOS asks for the permissions
   once more. Links to `EricTechPro/jarvis` point to this repo; the credit to Eric Tech stays.
5. **Credits in About:** Eric Tech, Freefall, Open-Meteo, GeoNames, fonts, and "not connected with Marvel or Disney".

## Part B: the download

6. **Opening it the first time.** macOS blocks an app without Apple's check. The disk image and the download page show the
   steps with pictures: try to open it, then System Settings > Privacy & Security > Open Anyway.
7. **The signing certificate** gets a backup the owner keeps. If it is lost, an update makes every user grant all
   permissions again.
8. **A clean-Mac test.** A new user account on this Mac, with the file downloaded through Safari, from the download to the
   first spoken answer. No Terminal, no Python, no developer tools.
9. **Download page:** a GitHub Release with a short README for people who aren't technical.
10. **Updates.** Done in 0.3.1: Jarvis tells people about a new version and installs it when they click Update ([how](PUBLISHING.md#updates)).

## Later, each with its own plan

Windows (needs a Windows PC, password hiding and Private mode), Linux, Intel Macs, a website, a new name and icon.

## Still the owner's

- **Before Part B is published:** what to do about Anthropic's rule on sign-in. Asking for approval is the safe way.
- Trying the Phase 7 build, and saying yes to each release.

## Done when

`scripts/check.sh` passes, the bundle holds no proprietary code, a reviewer has gone through the change, and the clean-Mac
test works from download to first answer.
