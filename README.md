<div align="center">

<img src="docs/art/jarvis-hero.png" width="100%" alt="Jarvis: its orb of glowing blue pixels inside gold and blue rings. Somebody said: Reply to Sam that Friday works. Jarvis has written the mail and asks: Shall I send it, sir?">

<h1>Jarvis</h1>

<p><strong>A free, open-source voice assistant that sees your screen and works your computer.</strong></p>

<p>
<a href="https://youtu.be/QQE-lGPz8Xs?si=3gAIJSAUzePTIGkw">Video</a> &nbsp;
<a href="#what-it-does">Features</a> &nbsp;
<a href="#how-it-works">How it works</a> &nbsp;
<a href="#install">Install</a> &nbsp;
<a href="docs/README.md">Guides</a> &nbsp;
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

The details are in [docs/architecture.md](docs/architecture.md).

## Install

**[Get Jarvis from the website](https://jarvis-i-iota.vercel.app/#install)**, or take the file from the [Releases page](https://github.com/Kennycen/Jarvis-I/releases/latest). You need nothing else: no Python, no Node, no Terminal.

| Your computer | File | State |
|---|---|---|
| Mac with Apple silicon (M1 or newer), macOS 13.5 or newer | `Jarvis-macos-arm64.dmg` | Works |
| Windows 10 or 11, 64-bit | `Jarvis-windows-x64-setup.exe` | Early version, not tried much yet. It can't black out password fields or limit itself to one app |
| Linux, Intel Macs | | Not yet |

Jarvis isn't registered with Apple or Microsoft, which costs money every year, so your computer warns you the first time:

- **Mac:** drag Jarvis into Applications and open it. Then go to **System Settings > Privacy & Security** and click **Open Anyway**.
- **Windows:** at the blue warning, click **More info**, then **Run anyway**.

The setup guide in the app does the rest. **[Get started](docs/getting-started.md)** has every step, and how to build Jarvis yourself.

## Guides

| Guide | What it helps with |
|---|---|
| **[Get started](docs/getting-started.md)** | Download it, open it the first time, and ask your first question |
| [Use it from your phone](docs/phone.md) | Link your phone and talk to your Mac from the sofa |
| [What goes where](docs/privacy.md) | What leaves your computer, and what stays |
| [All guides](docs/README.md) | These, and the pages for developers |

## Privacy

Your questions and the screen pictures they need go to the AI you chose. Your notes, memory and keys stay on your computer. On a Mac, password fields are blacked out before a picture is used. [What goes where](docs/privacy.md) has the details, and [SECURITY.md](SECURITY.md) says how to report a security problem privately.

## For developers

See [CONTRIBUTING.md](CONTRIBUTING.md) to set up and make a change, [docs/architecture.md](docs/architecture.md) for how the parts fit together, and [docs/handoff.md](docs/handoff.md) for what is being worked on. AI assistants start with [CLAUDE.md](CLAUDE.md). The website is in [apps/website](apps/website).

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
