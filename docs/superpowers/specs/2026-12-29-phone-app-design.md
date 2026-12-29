# The phone app

**Approved by the owner on 29 December 2026, with the wider control from the phone.**

**Why.** The owner wants to run the computer from the phone without getting up, for example from bed: ask Jarvis something, watch it work, and step in. The phone page of today can do a little of this, but it is one thread that is forgotten on restart, with a small screen view, and it was never switched on on the owner's Mac.

**Decided by the owner**

- Same Wi-Fi, linked with a QR code, as today. No app to install, no public address, no Telegram.
- A normal chat: type or talk, with the history of past chats.
- The live screen, so they can see what Jarvis is doing.
- The Jarvis orb on the phone.
- Starting and stopping Jarvis from the phone. The Mac itself being asleep or off is fine: then it doesn't work.
- The blue HUD look stays (an earlier decision).

**What same Wi-Fi means:** it doesn't work from the park. If that is wanted later, only the way in changes; the page and everything below stays.

## What the user gets

```
 Chat (the first screen)          Jarvis is working              Phone on its side
┌──────────────────────┐        ┌──────────────────────┐       ┌────────────────────────────┐
│ ≡    Background    ⋯ │        │ ≡    Background    ⋯ │       │                            │
│                      │        │┌────────────────────┐│       │                            │
│        ( orb )       │        ││  the Mac, live     ││       │     the Mac, live          │
│   Good evening, sir  │        │└────────────────────┘│       │     pinch to zoom          │
│                      │        │ You: check my email  │       │                            │
│ [Check my email]     │        │ ✓ Opened Outlook     │       │                            │
│ [What's on my screen]│        │ • Reading 3 emails   │       │                            │
│ [What's next today]  │        │                      │       │ (orb)  ⌨  scroll  ■ Stop   │
│                      │        │                      │       └────────────────────────────┘
│ +  Message…    (orb) │        │ (orb) Working ■ Stop │
└──────────────────────┘        └──────────────────────┘
```

| Part | What it does |
|---|---|
| **Chat** | Opens first. Replies stream in, with the steps Jarvis takes under them, and lists, links and code shown properly. Copy and "ask again" on a message |
| **Past chats** | Behind ≡: the last 60 conversations, by day, with search. Open one to read it, **Continue** to carry on with it, **New chat** to start fresh. The Mac follows, as there is one conversation |
| **Orb** | The same orb as on the Mac, in the look picked there. Hold to talk; tap for hands-free. It shows listening (moves with the voice), thinking, working, speaking, and grey when there is no link |
| **Live screen** | Slides in above the chat when Jarvis works in an app, and away after. Tap for full screen, turn the phone for wide, pinch to zoom. It can be opened or closed by hand at any time, and a choice made by hand wins |
| **Control** | In full screen: tap to click, hold for the right-click menu, two taps for a double click, two fingers to scroll, a keyboard for typing and a row of keys (Return, Esc, Tab, arrows, copy, paste) |
| **Stop** | One big button whenever Jarvis is working. Stops the task, the voice and the hands |
| **Questions** | "Send this email?" with the real answers as buttons, on the phone, whichever screen is open |
| **Hands-free** | Talk, stop talking, hear the answer, talk again, until it is tapped off or the phone's screen goes dark. Works with any AI account |
| **Voice** | The answer to something asked on the phone is spoken by the phone, in Jarvis's own voice, and the Mac stays quiet. A choice: this phone, the Mac, or silent. With no voice set up on the Mac: the phone's own |
| **Photos and files** | + sends a photo to ask about, or a file, which is saved in `~/Jarvis/Files/From phone` |
| **Mode** | At the top: Guide, Dry-run, Background, Drive. A stronger one asks first, as it does by voice today; that question can be answered on the phone |
| **Quick buttons** | Play, volume, mute and lock move into a small tray, so the chat has room |
| **Start and turn off** | "Turn Jarvis off" in the ⋯ menu, with a confirm. When Jarvis is closed the page says so and has one button: **Start Jarvis** |

**When something is wrong, the page says what to do:** Jarvis is off (Start), the Mac can't be found (same Wi-Fi? awake?), the Mac is locked (Jarvis can chat, but not work in apps until it is unlocked), the phone was removed, the microphone isn't allowed, the screen can't be shown in Private mode.

**Not possible this way:** notifications while the page is closed. iPhones only allow them for pages with a certificate that phones trust, and a Mac on home Wi-Fi has none. While the page is open, a sound and a message say that Jarvis is done or has a question.

## Rules

- **Everything still goes through the safety gate.** A request from the phone gets the same questions as one at the desk.
- **More direct control is a change to a safety rule, which the owner agreed to.** `checkPhoneAction` allows only a tap today. New: double click, right-click, scroll, typing and a fixed list of keys. All stay behind "Let phone taps click", off until it is switched on **at the Mac**; the phone can't switch it on. They need Background or Drive, and never reach the apps in `HANDS_OFF`. Each gets a case in `safety.test.mjs`.
- What is typed from the phone goes straight to the window in front. It is never logged and never shown to an AI.
- **Not from the phone:** switching Private mode off, keys and passwords for Jarvis itself, settings, the camera, linking another phone.
- Pictures of the screen come only from `shared/shot.swift`: password fields stay black. They are never saved, and are only made while a phone is looking.
- Past chats leave the Mac only for a linked phone. Pictures and hidden notes in them don't. The phone keeps none of it.
- "Who gets what" gets lines for photos sent from the phone and for the voice that is played there.
- **The starter** (below) can do one thing: open Jarvis, for a linked phone. It reads the list of linked phones and nothing else.

## Approaches

**How the phone reaches the Mac.** Offered: a private link with Tailscale (works anywhere; one more app), a public address through Cloudflare (nothing to install; the login page is on the internet), a bot in a chat app (least to build; no orb or live screen). The owner turned all three down and chose the **same Wi-Fi with a QR code**: nothing to install and nothing outside the home, but not from elsewhere.

**How Jarvis is started when it is closed.**
1. **A small starter that is always there (chosen).** A tiny program macOS keeps running, only while the phone remote is on. It holds the same address while Jarvis is closed, so the phone finds the same page, and opens Jarvis on request.
2. Always keep Jarvis running. Simplest, but then it can't really be turned off.
3. Only open at login, as now. Nothing to build, but after "off" someone has to get up.

**What the first screen is.** The chat (chosen: asking comes first, watching follows from it), or the live screen with the chat below it (better for steering by hand, but empty of use when only the answer matters).

## How

My calls, unless marked as the owner's above.

- **Page (`apps/phone`)**: plain JS without a framework or build step, as now, split into small files by job: link, chat, orb, live screen, control, talk, history. Its `?demo` address shows it with sample data, as the panel does, so the look can be judged before the rest works.
- **The look**: the `frontend-design` and `taste-skill` skills, inside the HUD style: Saira, Martian Mono and the colours of today. The orb is the one bold thing. Large touch targets, one-hand reach, safe areas, light movement, reduced motion, screen-reader labels and right-to-left text.
- **Live screen**: `jarvis-hands watch` stays open while a phone looks and only sends a picture when something changed, instead of starting a helper for every picture. It needs a mode for a phone: more pictures per second, sharper when zoomed in, and the bounds of the screen for taps. Aim: a change shows within half a second on home Wi-Fi. The main screen only, as now.
- **Slow way**: when Safari refuses the fast connection to a home-made certificate, pictures are fetched one after the other over normal requests, so the live screen still works.
- **One address that stays**: the QR code uses the Mac's own name (`….local`), so the link and the Home Screen icon survive a new network address. The certificate covers the name and the address; the address is shown as the second way.
- **Chats**: read from the saved sessions (`memory/store.mjs`), without hidden notes, tool data, pictures or the "Get to know me" chat. Continuing one while Jarvis is busy waits until it is done.
- **Hands-free**: the phone notices the pause and sends what was said through `phone/transcribe.mjs`, as hold-to-talk does. It isn't a Live call; those stay on the Mac.
- **Voice**: the `speech` messages that go to the overlay go to the phone that asked instead.
- **Starter**: a separate small file run by the bundled `jarvis-node`, registered through macOS's own login items, so it can be seen and switched off there. It takes over port 8443 when Jarvis lets go of it, and gives it back before opening Jarvis. Removed when the phone remote is switched off.
- **Awake**: while a phone is connected, Jarvis stops the Mac from falling asleep by itself. It ends when the phone leaves.
- **Panel, Phone page**: the new switch texts, whether the starter is on, and `features.js`, `docs/phone.md`, `docs/architecture.md`, `docs/handoff.md`.

## Not in this version

Use away from home, notifications while closed, a Live call through the phone's microphone, more than one screen, the settings pages, waking a sleeping Mac or unlocking it, and Windows for the starter and the live screen's new pace.

## Order

1. **The look**, with sample data, for the owner to open and judge. Then the real chat, past chats, orb, steps and Stop.
2. **Live screen and control**, and the mode.
3. **Start and turn off.**
4. **Hands-free, Jarvis's voice on the phone, photos and files.**

Each step works by itself, with its tests, before the next one starts.

## Risks to settle first

Only a real iPhone can answer these, so they come before step 1 is built on them:

- Does Safari open the fast connection, and keep the permission for the warning, for a page opened from the Home Screen?
- Does the `.local` name open there?
- Does the microphone stay on between two sentences in hands-free?

If one fails, the slow way, the plain address, or a tap per sentence take its place.

## Done when

From bed, with the phone: Jarvis is started, asked to check the email, seen working, answered when it asks, stopped, and turned off, without touching the Mac.
