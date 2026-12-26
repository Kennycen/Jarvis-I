<div align="center">

<img src="docs/art/jarvis-hero.png" width="100%" alt="Jarvis: its orb of glowing blue pixels inside gold and blue rings. Somebody said: Reply to Sam that Friday works. Jarvis has written the mail and asks: Shall I send it, sir?">

<h1>Jarvis</h1>

<p><strong>A free, open-source voice assistant that sees your screen and works your computer.</strong></p>

<p>
<a href="https://youtu.be/QQE-lGPz8Xs?si=3gAIJSAUzePTIGkw">Video</a> &nbsp;
<a href="#what-it-does">Features</a> &nbsp;
<a href="#how-it-works">How it works</a> &nbsp;
<a href="#install">Install</a> &nbsp;
<a href="#privacy">Privacy</a> &nbsp;
<a href="CONTRIBUTING.md">Contribute</a> &nbsp;
<a href="#credits">Credits</a>
</p>

</div>

Hold two keys and say what you want. Jarvis looks at your screen, answers out loud like a dry British butler, and clicks and types in your own apps. You choose the AI behind it, and you can start with a free Gemini key.

## Watch it work

<a href="https://youtu.be/QQE-lGPz8Xs?si=3gAIJSAUzePTIGkw"><img src="docs/art/jarvis-video.jpg" width="100%" alt="Watch the Jarvis video on YouTube: it talks, draws and works your Mac."></a>

**[Watch the video on YouTube](https://youtu.be/QQE-lGPz8Xs?si=3gAIJSAUzePTIGkw)**

## Meet the orb

<img src="docs/art/jarvis-orb.gif" width="100%" alt="Four orbs of blue pixels sparkle into view: waiting, listening, thinking and speaking.">

Jarvis lives on your screen as an orb of light. It turns slowly while it waits, ripples while you speak, spins faster while it thinks, and its core swells with every word it says.

## What it does

### It works in your apps

<img src="docs/art/jarvis-asks.png" width="100%" alt="Jarvis has written a reply to Sam in a mail window and asks: Send this reply to Sam?">

Say "reply to Sam that Friday works". Jarvis finds the message, writes the answer and asks before it sends. It presses the real buttons in the apps you already have.

### It draws the answer

<img src="docs/art/jarvis-visual.png" width="100%" alt="A card on the screen shows bubble sort as moving bars, with a slider to go through the steps.">

Ask how something works and Jarvis makes a moving picture for that one question, with steps or a slider to play with. It also points at buttons and draws on your screen.

### It helps all day

<img src="docs/art/jarvis-features.png" width="100%" alt="Four examples: a live call about a budget, the camera looking at a coffee mug, the phone page, and a weather card.">

Talk hands-free in a live call, hold something up to the camera, or use it from your phone.

### And the rest

| | Say or do this | What happens |
|---|---|---|
| **Explain the screen** | "What does this error mean?" | It looks and tells you, and can circle the spot |
| **Show you how** | "Show me where to change my wallpaper" | It points, you click |
| **Quick commands** | "Scroll down", "open Safari" | Done at once, without the AI, even offline |
| **Longer jobs** | "Send an agent to compare three standing desks" | It works in the background while you carry on |
| **Live call** | Turn on Live call | A hands-free conversation, no keys to hold |
| **Your phone** | Scan a code on the same Wi-Fi | Talk to your computer from the sofa |
| **Everyday things** | "What's the weather this weekend?" | Also web search, videos, flights, reminders and files |
| **Memory** | "Remember that I like short answers" | You can see and remove everything it keeps |
| **Repeat a task** | Do it once with Jarvis and save it | Say "run" and its name |
| **Your services** | Connect Linear, Notion, GitHub and others | It can use them for you |
| **Camera** (Mac) | "What am I holding?" | It looks only when you ask |
| **Calendar, messages, settings** (Mac) | "What's on my calendar tomorrow?" | It always asks before a message goes out |

### You decide how much it does

<img src="docs/art/jarvis-control.png" width="100%" alt="The four modes, Esc pressed twice to stop everything, and the things Jarvis always asks about first, such as paying or typing a password.">

| Mode | What Jarvis may do |
|---|---|
| **Guide** | Explains, points and draws. You do the clicking |
| **Dry run** | Marks where it would click, and does nothing |
| **Background** | Works inside the app while your pointer stays where it is. Jarvis starts in this mode |
| **Drive** | Uses your real pointer. Move the mouse and it pauses |

Press **Esc** twice to stop everything, in any app.

## How it works

<img src="docs/art/jarvis-how-it-works.png" width="100%" alt="You talk, your AI plans the steps, a safety check decides on each step, and Jarvis presses the buttons in your apps. After each step a fresh picture goes back to the AI. Simple commands skip the AI.">

1. **You talk or type.** Jarvis turns your voice into text. Simple commands like "scroll down" go straight to step 3.
2. **Your AI plans.** It gets your words and, when needed, a picture of the screen, and suggests one step at a time.
3. **A safety check decides.** Fixed rules on your computer, not the AI, look at every step. A harmless one goes ahead, a risky one like sending or deleting waits for your yes, and a dangerous one is refused.
4. **Jarvis does it.** A small helper checks once more and presses the button. Then it looks again and goes on with the next step.

The details are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Install

**[Get Jarvis from the website](https://jarvis-i-iota.vercel.app)**, or take the file from the [Releases page](https://github.com/Kennycen/Jarvis-I/releases/latest). You need nothing else: no Python, no Node, no Terminal.

| Your computer | File | State |
|---|---|---|
| Mac with Apple silicon (M1 or newer), macOS 13.5 or newer | `Jarvis-macos-arm64.dmg` | Works |
| Windows 10 or 11, 64-bit | `Jarvis-windows-x64-setup.exe` | Early version, not tried much yet. It can't black out password fields or limit itself to one app |
| Linux, Intel Macs | | Not yet |

Jarvis isn't registered with Apple or Microsoft, which costs money every year, so your computer warns you the first time:

- **Mac:** drag Jarvis into Applications and open it. Then go to **System Settings > Privacy & Security** and click **Open Anyway**.
- **Windows:** at the blue warning, click **More info**, then **Run anyway**.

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
5. Or click the Jarvis icon in the menu bar: a window opens in the middle of the screen where you can type, and change the AI model, the voice and the microphone. **What I can do** in the list on the left shows everything Jarvis can help with, and the pages below it are the settings.
6. Doing something private? Under **What I can see**, pick one app. Jarvis then sees and uses only that app until you pick **Every app** again.

Weather, your calendar, messages, YouTube, flights and files work without any extra key. macOS asks once before Jarvis may use your calendar.

## Use from your phone

It is off until you turn it on, either in the setup guide (step "Use me from your phone?") or later:

1. On the Mac, click the Jarvis icon → **Phone**, and switch on **Phone remote**.
2. With the phone on the same Wi-Fi, scan the QR code with its camera and open the link.
3. **The first time, the phone warns that the connection isn't private.** That's expected: your Mac made its own certificate, so nothing goes through anyone else's server. On iPhone tap **Show Details → Visit this website**; on Android **Advanced → Proceed**.
4. Tap **Link this phone**. To keep it, use Share → **Add to Home Screen**.

Then hold the orb to talk or type a message. Replies show (and can be read aloud), yes/no questions from Jarvis pop up as buttons, the screen view shows your Mac live, and the quick buttons do play/pause, volume, mute, lock and stop talking.

- No camera? The panel shows the address and an 8-letter code to type instead. A code works for 5 minutes; **New code** makes another.
- Tapping the screen view only clicks on the Mac when **Let phone taps click** (Phone page) is on and the mode is Background or Drive. Apps on the hands-off list (password managers, Terminal and the like) are never clicked.
- Each linked phone is listed with **Remove**, which stops it at once. Up to 10 phones.
- It only answers on your home network (port 8443), never the internet. If the live connection is blocked, the page quietly switches to a slower polling mode and keeps working.

## Starter settings

Ready-made settings you can copy into `~/Jarvis/Data/settings.json` (keys stay in the keychain): [Classic](docs/settings.classic.example.json) or [Live](docs/settings.live.example.json).

## Privacy

- Your questions and the screen pictures they need go to the AI you chose (Gemini, if you follow the guide). The panel shows who gets what: your voice, spoken replies, phone recordings and the services you connected too. Web searches go to the search engine. Your notes, memory and keys stay on your Mac.
- Password fields are blacked out before a picture is used. If Jarvis can't tell whether you are typing a password, it takes no picture and says why. A password you made visible ("show password") is not hidden, and on a very large page a password field you aren't using can be missed.
- Other AI apps on your Mac (Claude Code, Codex, Cursor) can use Jarvis only after you switch that on (Abilities > Connections) and allow each one. They can then see your screen and give Jarvis a task. They can't change the mode or answer a question for you.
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

Jarvis is a fan's project, inspired by the AI butler in Iron Man. It is not connected with Marvel or Disney, who own the names Jarvis and Iron Man.
