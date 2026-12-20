<div align="center">

<img src="docs/art/jarvis-orb.gif" width="180" alt="JARVIS, a glowing orb of light that ripples as it speaks">

<h1>JARVIS</h1>

<p><strong>Talk to your Mac like Jarvis from Iron Man.</strong></p>

</div>

This is a **private, personal** project. It runs on one Mac, uses a free Gemini key, and is never put on the internet.

## What it does

- **Talks with you.** Hold a key and speak; JARVIS answers out loud in a calm, dry, British-butler manner and calls you "sir" (you can change that).
- **Sees your screen.** It looks at what you are doing, points at the right button, draws on the screen, and can click for you when you allow it.
- **Shows you things.** Ask for a diagram, mind map, timeline, chart, map or table and a card appears on your screen.
- **Does everyday jobs.** Weather, web and news search, YouTube summaries, volume and brightness, system health, messages, flights, reading PDFs and Office files, your Google Calendar, and your own notes as memory.
- **Works from your phone.** Open a page on your phone, talk or type, and your Mac does it.

## Install

You do this once. You need a Mac with Apple silicon (M1 or newer). Open the **Terminal** app, then:

```bash
cd ~/Desktop/JARVIS
./scripts/setup.sh
```

It prints one plain line for each step, installs what is missing (Rust, tools, the skills), builds the app and puts **Jarvis** in your Applications folder. The first build takes a while. If a step fails it tells you what to do.

One thing to know: the app is signed with a basic signature, so **macOS will ask for permissions again (screen, microphone, accessibility) each time you rebuild**. Just click Allow.

## First run

1. Open **Jarvis** from Applications. A setup guide walks you through everything; no Terminal needed from here on.
2. It asks for an AI key. Get a **free Gemini key** at <https://aistudio.google.com/apikey>, paste it into the window, and you are done. The key is kept in your Mac's keychain, never in this folder.
3. Hold **⌃ + ⌥** (Control + Option) and talk.

Other keys (for example for weather or calendar skills) are added the same way: Settings → Connections.

## Use from your phone

It is off until you turn it on, either in the setup guide (step "Use me from your phone?") or later:

1. On the Mac, open the Jarvis panel → **Phone** and switch on **Phone remote**.
2. With the phone on the same Wi-Fi, scan the QR code with its camera and open the link.
3. **The first time, the phone warns that the connection isn't private.** That's expected: your Mac made its own certificate, so nothing goes through anyone else's server. On iPhone tap **Show Details → Visit this website**; on Android **Advanced → Proceed**.
4. Tap **Link this phone**. To keep it, use Share → **Add to Home Screen**.

Then hold the orb to talk or type a message. Replies show (and can be read aloud), yes/no questions from JARVIS pop up as buttons, the screen view shows your Mac live, and the quick buttons do play/pause, volume, mute, lock and stop talking.

- No camera? The panel shows the address and an 8-letter code to type instead. A code works for 5 minutes; **New code** makes another.
- Tapping the screen view only clicks on the Mac when **Let phone taps click** (Phone page) and **Allow file edits and commands** (General page) are both on. Apps on the hands-off list (password managers, Terminal and the like) are never clicked.
- Each linked phone is listed with **Remove**, which stops it at once. Up to 10 phones.
- It only answers on your home network (port 8443), never the internet. If the live connection is blocked, the page quietly switches to a slower polling mode and keeps working.

## Starter settings

Ready-made settings you can copy into `~/Jarvis/Data/settings.json` (keys stay in the keychain): [Classic](docs/settings.classic.example.json) or [Live](docs/settings.live.example.json).

## Privacy

- Everything stays on your Mac. Only what you say and what JARVIS needs to see goes to Gemini (the AI you chose).
- Keys live in the macOS keychain. Your notes and memory live in `~/Jarvis/Data`. Nothing secret is stored in this folder.
- **Never publish or share this folder.** It mixes two licences (AGPL and a non-commercial one) and is meant for private use only.

## For developers

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the parts fit together and where to add a skill, and [AGENTS.md](AGENTS.md) for the working rules. The design notes are in `docs/design/`.

## Credits

- **Eric Tech**: [EricTechPro/jarvis](https://github.com/EricTechPro/jarvis), the app this is built on (voice, screen pointing, drawing, setup guide, settings).
- **Ken Kai**: [Roamies](https://github.com/KenKaiii/Roamies), which Eric's Jarvis is based on, and the [gg-framework](https://github.com/KenKaiii/gg-framework) agent; art by Ken Kai.
- **FatihMakes**: [Mark LV](https://github.com/FatihMakes/Mark-LIV), the source of the extra skills.
- Licences are in [LICENSES/](LICENSES/). Not affiliated with Marvel or Disney.
