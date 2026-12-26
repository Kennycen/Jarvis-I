<div align="center">

<img src="docs/art/jarvis-orb.gif" width="180" alt="JARVIS, a glowing orb of light that ripples as it speaks">

<h1>JARVIS</h1>

<p><strong>Talk to your Mac like Jarvis from Iron Man.</strong></p>

<p>
<a href="#install">Install</a> ·
<a href="#privacy">Privacy</a> ·
<a href="CONTRIBUTING.md">Contribute</a> ·
<a href="#credits">Credits</a> ·
<a href="LICENSE">AGPL-3.0</a>
</p>

</div>

## What it does

- **Talks with you.** Hold a key and speak; JARVIS answers out loud in a calm, dry, British-butler manner and calls you "sir" (you can change that).
- **Sees your screen.** It looks at what you are doing, points at the right button, draws on the screen, and can click for you when you allow it.
- **Looks at what you hold up.** Ask "what am I holding?" or "where can I buy this?" and it looks through the camera, only when you ask.
- **Shows you things.** Ask for a diagram, mind map, timeline, chart, map or table and a card appears on your screen. Ask how something works, and Jarvis makes a moving picture for that one question, with steps or a slider to play with.
- **Does everyday jobs.** Weather, web and news search, YouTube summaries, volume and brightness, system health, messages, flights, reading PDFs and Office files, your Google Calendar, and your own notes as memory.
- **Works from your phone.** Open a page on your phone, talk or type, and your Mac does it.

## Install

| Your computer | State |
|---|---|
| Mac with Apple silicon (M1 or newer), macOS 13.5 or newer | Works. No download yet: build it as below |
| Windows 10 or 11, 64-bit | Early and not tested yet. It can't black out password fields or limit itself to one app |
| Linux, Intel Macs | Not yet |

Downloads will be on the [Releases page](https://github.com/Kennycen/Jarvis-I/releases) and will need nothing else: no Python, no Node, no Terminal.

### Build it yourself on a Mac

You do this once. Open the **Terminal** app, then:

```bash
git clone https://github.com/Kennycen/Jarvis-I.git
cd Jarvis-I
./scripts/setup.sh
```

It prints one plain line for each step, installs what is missing (Rust and other tools), builds the app and puts **Jarvis** in your Applications folder. The first build takes a while. If a step fails it tells you what to do.

The first build makes a signing certificate for this Mac, kept in its own keychain. Because of it, **macOS asks for permissions (screen, microphone, accessibility) once**, not after every rebuild. If you had an older build installed, it asks one more time.

## First run

1. Open **Jarvis** from Applications. A setup guide walks you through everything; no Terminal needed from here on.
2. It asks for an AI key. Get a **free Gemini key** at <https://aistudio.google.com/apikey>, paste it into the window, and you are done. The key is kept in your Mac's keychain, never in this folder.
3. Hold **⌃ + ⌥** (Control + Option) and talk.
4. Simple commands like "scroll down", "next tab" or "open Notes" happen at once, even without internet.
5. Or click the Jarvis icon in the menu bar: a window opens in the middle of the screen where you can type, and change the AI model, the voice and the microphone. **What I can do** in the list on the left shows everything JARVIS can help with, and the pages below it are the settings.
6. Doing something private? Under **What I can see**, pick one app. JARVIS then sees and uses only that app until you pick **Every app** again.

Weather, your calendar, messages, YouTube, flights and files work without any extra key. macOS asks once before JARVIS may use your calendar.

## Use from your phone

It is off until you turn it on, either in the setup guide (step "Use me from your phone?") or later:

1. On the Mac, click the Jarvis icon → **Phone**, and switch on **Phone remote**.
2. With the phone on the same Wi-Fi, scan the QR code with its camera and open the link.
3. **The first time, the phone warns that the connection isn't private.** That's expected: your Mac made its own certificate, so nothing goes through anyone else's server. On iPhone tap **Show Details → Visit this website**; on Android **Advanced → Proceed**.
4. Tap **Link this phone**. To keep it, use Share → **Add to Home Screen**.

Then hold the orb to talk or type a message. Replies show (and can be read aloud), yes/no questions from JARVIS pop up as buttons, the screen view shows your Mac live, and the quick buttons do play/pause, volume, mute, lock and stop talking.

- No camera? The panel shows the address and an 8-letter code to type instead. A code works for 5 minutes; **New code** makes another.
- Tapping the screen view only clicks on the Mac when **Let phone taps click** (Phone page) is on and the mode is Background or Drive. Apps on the hands-off list (password managers, Terminal and the like) are never clicked.
- Each linked phone is listed with **Remove**, which stops it at once. Up to 10 phones.
- It only answers on your home network (port 8443), never the internet. If the live connection is blocked, the page quietly switches to a slower polling mode and keeps working.

## Starter settings

Ready-made settings you can copy into `~/Jarvis/Data/settings.json` (keys stay in the keychain): [Classic](docs/settings.classic.example.json) or [Live](docs/settings.live.example.json).

## Privacy

- Your questions and the screen pictures they need go to the AI you chose (Gemini, if you follow the guide). The panel shows who gets what: your voice, spoken replies, phone recordings and the services you connected too. Web searches go to the search engine. Your notes, memory and keys stay on your Mac.
- Password fields are blacked out before a picture is used. If JARVIS can't tell whether you are typing a password, it takes no picture and says why. A password you made visible ("show password") is not hidden, and on a very large page a password field you aren't using can be missed.
- Other AI apps on your Mac (Claude Code, Codex, Cursor) can use JARVIS only after you switch that on (Abilities > Connections) and allow each one. They can then see your screen and give JARVIS a task. They can't change the mode or answer a question for you.
- Keys live in the macOS keychain. Your notes and memory live in `~/Jarvis/Data`. Nothing secret is stored in this folder.
- Found a security problem? [SECURITY.md](SECURITY.md) says how to report it privately.

## For developers

See [CONTRIBUTING.md](CONTRIBUTING.md) to set up and make a change, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the parts fit together, and [docs/HANDOFF.md](docs/HANDOFF.md) for what is being worked on. AI assistants start with [CLAUDE.md](CLAUDE.md). The website is in [apps/website](apps/website).

## Credits

Jarvis-I stands on other people's work:

- **[Jarvis](https://github.com/EricTechPro/jarvis) by Eric Tech** (AGPL-3.0): the app this one started from and still mostly is.
- **[Roamies](https://github.com/KenKaiii/Roamies) by Ken Kai** (AGPL-3.0): what Eric Tech's Jarvis is based on. His [gg-framework](https://github.com/KenKaiii/gg-framework) runs the agent.
- **[Freefall](https://github.com/walidboulanouar/freefall) and its contributors** (MIT): instant commands, risky words, password masking, full-duplex calls and more, ported or adapted.
- **[Open-Meteo.com](https://open-meteo.com/)** for the weather ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) and **[GeoNames](https://www.geonames.org/)** for place names.

Every part, file and licence is listed in [LICENSES/THIRD_PARTY_NOTICES.md](LICENSES/THIRD_PARTY_NOTICES.md).

## Licence

[AGPL-3.0](LICENSE). You may use, change and share it; if you share a changed version, share its source under the same licence.
One part is not open source: the Claude sign-in uses Anthropic's own library, under Anthropic's terms.

Not connected with Marvel or Disney, who own the names Jarvis and Iron Man.
