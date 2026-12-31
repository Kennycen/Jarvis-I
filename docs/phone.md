# Use Jarvis from your phone

Hold the orb on your phone and talk; your Mac does the work. It is off until you turn it on, either in the setup guide (step "Use me from your phone?") or later:

1. On the Mac, click the Jarvis icon → **Phone**, and switch on **Phone remote**.
2. With the phone on the same Wi-Fi, scan the QR code with its camera and open the link.
3. **The first time, the phone warns that the connection isn't private.** That's expected: your Mac made its own certificate, so nothing goes through anyone else's server. On iPhone tap **Show Details → Visit this website**; on Android **Advanced → Proceed**.
4. Tap **Link this phone**. To keep it, use Share → **Add to Home Screen**.

Then hold the orb to talk, or type a message. Yes/no questions from Jarvis pop up as buttons. When Jarvis works in an app, your Mac's screen shows above the chat; the screen button at the top opens and closes it. Touch the picture to fill the phone with it, and pinch to zoom in. It is live video, with Jarvis's own cards and the pointer in it. The ⋯ menu has play/pause, volume, mute and lock.

- No camera? The panel shows the address and an 8-letter code to type instead. The address uses your Mac's name, so it stays the same when your network changes; if the page keeps loading on your phone, click **Page keeps loading? Try another code** on the Phone page and scan that one. It uses the Mac's number instead, which can change with your network; then you link again. A code works for 5 minutes; **New code** makes another.
- **Hands-free:** tap the orb and just talk. Jarvis answers when you pause, and then listens again. Your Mac turns the recording into words by itself, in the language Jarvis listens in on your Mac; only when it can't does Gemini or OpenAI do it, if you have a key for one. It ends when you tap the orb, leave the page, or say nothing for three minutes. Questions with buttons are answered by touch, so a misheard word can't say yes.
- **The answers are spoken by your phone** when you asked there, in Jarvis's voice, and the Mac stays quiet. Pick the phone, the Mac or neither in the ⋯ menu.
- **+ sends a photo or a file.** A photo goes to your AI with your question and isn't kept. A file (up to 50 MB) is saved on the Mac in `Jarvis/Files/From phone` in your home folder; Jarvis reads it when you ask about it.
- **Turn Jarvis off** is in the ⋯ menu, and when Jarvis is closed the page has a **Start Jarvis** button. That needs the Mac to be on, awake and signed in, and Jarvis to be in your Applications folder. macOS lists what starts it under System Settings → General → Login Items; the Phone page on the Mac says if it is switched off there.
- **While a phone is connected your Mac doesn't fall asleep by itself**, and its screen stays on while you look at it, until two minutes after you leave the page. A Mac that is asleep or off can't be reached.
- **Past chats** are behind the button at the top left: the last 60 conversations. Search finds any words said in them and takes you to that place. Open one to read it; write in it to carry on with it. The bin beside a chat deletes it for good, on your Mac too, and **Delete all chats** is at the end of the list. What Jarvis remembers about you is separate: that is on the Memory page on your Mac. The chat on the Mac follows, as there is one conversation at a time.
- **The mode** is at the top. A mode that lets Jarvis do more asks first, and you can answer on the phone.
- **In full screen you can work the Mac yourself:** tap to click, tap twice for a double click, hold for the right-click menu, move two fingers to scroll, and use the keyboard button to type and to press Return, Esc, Tab, the arrows, copy and paste. That only works when **Let phone taps click** is on (on the Mac, Phone page) and the mode is Background or Drive. Jarvis's cards work the same way; its own windows, like the settings, only work at the Mac. Some spots, like the Dock, need the real pointer; in Background, Jarvis asks before it uses it.
- Apps on the hands-off list (password managers, Terminal and the like) are never clicked or typed in, not from the phone either. What you type from the phone goes straight to the window in front: no AI sees it and it isn't written down.
- A linked phone can read your past chats, without pictures. Remove a phone you no longer use.
- Each linked phone is listed with **Remove**, which stops it at once. Up to 10 phones.
- It only answers on your home network (port 8443), never the internet. If the live connection is blocked, the page quietly switches to a slower polling mode and keeps working. The screen then comes as separate pictures instead of video, as it does on an iPhone older than iOS 16.4 or a Mac older than macOS 14.
- **Private mode counts on the phone too:** it shows that one app, without Jarvis's cards.

[All guides](README.md)
