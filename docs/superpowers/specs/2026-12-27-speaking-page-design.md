# The Speaking page, made clear

**Agreed with the owner on 27 December 2026.**

**Why.** The owner couldn't tell what the page's choices mean: "Usual", "Live 1", "Steadier voice", "Read out by", "Flash Lite", two voices, and who speaks when. The explanations only showed on hover. Someone who isn't a developer must get it from the page alone.

**The page** follows situations, not services:

1. **How we talk:** Classic or Live call, as the two cards Home has.
2. **In a call** (Live only): who you talk with, the voice, and under "More call options" which Gemini model, by its real name.
3. **When you type to me** (in Classic: **When I answer**): as text, or read aloud too. Then one list with every voice. While they use calls it starts with "Same as in calls". Under "More voice options": quality and price, and keys for voice services.

**Changed the same day.** The owner tried it and asked why there were still two voices to choose. In Live there is now one: the call's. "When you type to me" became one switch under it, "Also read aloud when you type", always in the call's voice. "Same as in calls" and "More voice options" are gone from Live; quality and the other services' voices are in Classic. Somebody with two voices from before keeps them, sees a line that says so, and joins them with one press. Without a key for calls only Classic's voice shows. Where the text below differs, this counts.

**Rules**

- What a choice means is always in sight, never only on hover.
- One voice by default: while the two are the same, changing the call's voice changes both. Picking another one for typed messages leaves the call's alone.
- Nobody's saved choices change. Reading aloud never moves to a billed service by itself, except as "Same as in calls".
- Gemini 2.5 for calls only shows to those who use it. Google ends it on 31 March 2027.
- Home, AI models, setup and `about_jarvis` use the same words.
- The blue look stays.

**Approaches.** (1) By situation, with one voice: picked. (2) Only new labels: still two voices and no reason why. (3) A tab for calls and one for typing: hides half of the settings.

**How.** `callVoicePicker`, `answerPicker`, `aloudPick` and `callModels` in `panel/command.js` (pure, tested), the page in `panel.js`, `output:same` in `voice/output.mjs`, and `sameVoice` and `liveModelsFor` in `voice/voicemode.mjs`, and `keepSame` in `sidekick.mjs`. Google's prices of 1 January 2027 show ahead of the day.
