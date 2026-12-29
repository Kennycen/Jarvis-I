# Get started

From the download to your first question. It takes a few minutes, and you don't need the Terminal.

## 1. Download Jarvis

**[Get it from the website](https://jarvis-i-iota.vercel.app/#install)**, or take the file from the [Releases page](https://github.com/Kennycen/Jarvis-I/releases/latest). You need nothing else: no Python, no Node.

| Your computer | File | State |
|---|---|---|
| Mac with Apple silicon (M1 or newer), macOS 13.5 or newer | `Jarvis-macos-arm64.dmg` | Works |
| Windows 10 or 11, 64-bit | `Jarvis-windows-x64-setup.exe` | Early version, not tried much yet. It can't black out password fields or limit itself to one app |
| Linux, Intel Macs | | Not yet |

## 2. Open it the first time

Jarvis isn't registered with Apple or Microsoft, which costs money every year, so your computer warns you the first time:

- **Mac:** drag Jarvis into Applications and open it. Then go to **System Settings > Privacy & Security** and click **Open Anyway**.
- **Windows:** at the blue warning, click **More info**, then **Run anyway**.

## 3. Follow the setup guide

1. Open **Jarvis** from Applications. A setup guide walks you through everything; no Terminal needed from here on.
2. It asks for an AI key. Get a **free Gemini key** at <https://aistudio.google.com/apikey>, paste it into the window, and you are done. The key is kept in your Mac's keychain, not in a file.
3. Hold **⌃ + ⌥** (Control + Option) and talk.
4. Simple commands like "scroll down", "next tab" or "open Notes" happen at once, even without internet.
5. Or click the Jarvis icon in the menu bar: a window opens in the middle of the screen where you can type, and change the AI model, the voice and the microphone. **What I can do** in the list on the left shows everything Jarvis can help with, and the pages below it are the settings.
6. Doing something private? Under **What I can see**, pick one app. Jarvis then sees and uses only that app until you pick **Every app** again.

Weather, your calendar, messages, YouTube, flights and files work without any extra key. macOS asks once before Jarvis may use your calendar.

On a Mac, Jarvis can also tell you before a meeting. Switch on **Meeting alerts** under Abilities, Routines, and pick how long before.

## Starter settings

You can change every setting in the Jarvis window. If you'd rather start from a ready-made file, copy one into `~/Jarvis/Data/settings.json` (keys stay in the keychain): [Classic](examples/settings.classic.example.json) or [Live](examples/settings.live.example.json).

## Build it yourself on a Mac

Only if you want to change Jarvis, or not use the download. You need a Mac with Apple silicon and [Node.js](https://nodejs.org) 22 or newer. You do this once. Open the **Terminal** app, then:

```bash
git clone https://github.com/Kennycen/Jarvis-I.git
cd Jarvis-I
./scripts/setup.sh
```

It prints one plain line for each step, installs what is missing (Rust and other tools), builds the app and puts **Jarvis** in your Applications folder. The first build takes a while. If a step fails it tells you what to do.

The first build makes a signing certificate for this Mac, kept in its own keychain. Because of it, **macOS asks for permissions (screen, microphone, accessibility) once**, not after every rebuild. If you had an older build installed, it asks one more time.

## Next

[Use it from your phone](phone.md) · [What goes where](privacy.md) · [All guides](README.md)
