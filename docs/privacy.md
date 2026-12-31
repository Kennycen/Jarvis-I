# What goes where

What leaves your computer, what stays on it, and how passwords are kept out of the pictures. On Windows, Jarvis can't black out password fields or keep to one app yet, so close anything private before you ask about your screen.

- Your questions and the screen pictures they need go to the AI you chose (Gemini, if you follow the guide). The panel shows who gets what: your voice, answers read aloud, phone recordings and the services you connected too. Web searches go to the search engines (DuckDuckGo, Brave, Bing) or to your own AI; when neither answers, to Bing News and Wikipedia. When a page won't load, its address goes to Jina Reader, which reads it for Jarvis; an address that looks private, such as a share link, never does. Your notes, memory and keys stay on your Mac.
- Live cameras of the world play from YouTube, which sees that somebody at your internet address is watching. If Jarvis has no camera of the place you name, the name goes to the search engine. Your own camera has nothing to do with it.
- Password fields are blacked out before a picture is used. If Jarvis can't tell whether you are typing a password, it takes no picture and says why. A password you made visible ("show password") is not hidden, and on a very large page a password field you aren't using can be missed.
- The live screen on your phone goes straight to that phone over your own network, never to an AI. The password field you are typing in, password managers and hidden apps are blacked out in every picture of it. Another password field that has just appeared or moved can show for about half a second first.
- Other AI apps on your Mac (Claude Code, Codex, Cursor) can use Jarvis only after you switch that on (Abilities > Connections) and allow each one. They can then see your screen and give Jarvis a task. They can't change the mode or answer a question for you.
- To put code in an editor, or text of more than one line on a web page, Jarvis uses your clipboard for a moment and then puts back what you had copied. What it puts there is marked so that clipboard managers skip it.
- Keys live in the macOS keychain. Your notes and memory live in `~/Jarvis/Data`. Nothing secret is stored in the project's folder.
- Found a security problem? [SECURITY.md](../SECURITY.md) says how to report it privately.

[All guides](README.md)
