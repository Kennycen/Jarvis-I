# Credits and licences

This project, Jarvis-I, is licensed under the [GNU AGPL, version 3](../LICENSE). Most of it is other people's work,
changed and added to by Kenny Cen since 20 December 2026. Thank you to everyone below.

## Where Jarvis-I comes from

| Project | By | What we use | Licence |
|---|---|---|---|
| [Roamies](https://github.com/KenKaiii/Roamies) | Ken Kai | The desktop companion that Eric Tech's Jarvis is based on, and its art | AGPL-3.0 |
| [Jarvis](https://github.com/EricTechPro/jarvis) | Eric Tech | The app this one started from: the shell, the agent, the orb, the panel and the Windows and Linux code | AGPL-3.0 |
| [Freefall](https://github.com/walidboulanouar/freefall) | Freefall contributors | Ported and adapted code, listed below, and many ideas | [MIT](MIT-Freefall.txt) |

### Code from Freefall

Each of these files names Freefall and its licence at the top.

| Our file | What came from Freefall |
|---|---|
| `agent/src/core/instant.mjs` | Instant commands |
| `agent/src/core/macros.mjs` | Rules for macros |
| `agent/src/core/firstlook.mjs` | The first look (the idea) |
| `agent/src/memory/appnotes.mjs` | Rules for app notes |
| `agent/src/safety/riskwords.mjs`, and the two lists made from it, `riskwords.swift` and `riskwords.rs` | Risky words, and reading disguised spellings |
| `agent/src/safety/whogets.mjs` | The lists of companies that get data |
| `agent/src/voice/geminiduplex.mjs`, `livewatch.mjs`, `stopwords.mjs` | Full-duplex Gemini calls, the pace of screen pictures, stop words |
| `apps/desktop/native/macos/shared/mask.swift`, `vaults.swift` | Blacking out password fields and password managers |
| `scripts/local-identity.sh` | This Mac's own signing certificate |

Smaller ideas and numbers from Freefall are named in the comments where they are used.

## Inside the app

| Component | What it does | Licence |
|---|---|---|
| [Tauri](https://tauri.app) 2 and its plugins | The desktop shell | MIT or Apache-2.0 |
| [Node.js](https://nodejs.org) 24 | Runs the agent | MIT |
| [gg-agent, gg-ai, gg-core, ggcoder](https://github.com/KenKaiii/gg-framework) by Ken Kai | The agent framework | AGPL-3.0 |
| [Claude Agent SDK](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk) | Sign in with Claude | **Not open source.** © Anthropic PBC, all rights reserved, under [Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance) |
| [@google/genai](https://github.com/googleapis/js-genai) | Gemini chat, voice and calls | Apache-2.0 |
| [zod](https://zod.dev), [ws](https://github.com/websockets/ws), [qrcode](https://github.com/soldair/node-qrcode) | Checking data, the phone's live connection, the QR code | MIT |
| [linkedom](https://github.com/WebReflection/linkedom), [Readability](https://github.com/mozilla/readability), [Turndown](https://github.com/mixmark-io/turndown), [unpdf](https://github.com/unjs/unpdf) | Reading web pages and PDFs | ISC, Apache-2.0, MIT, MIT |
| [parakeet-rs](https://github.com/altunenes/parakeet-rs) | Runs the speech model on Windows | MIT or Apache-2.0 |
| [windows-rs](https://github.com/microsoft/windows-rs) by Microsoft | Windows' own voices, clicking and reading apps on Windows | MIT or Apache-2.0 |
| Microsoft Visual C++ runtime (4 `.dll` files) | Needed by the Windows helpers | Microsoft's redistributable code terms |
| [Saira](https://github.com/Omnibus-Type/Saira), [Martian Mono](https://github.com/evilmartians/mono), [Readex Pro](https://github.com/ThomasJockin/readexpro) (Arabic letters) | Fonts, in the app and on the website | SIL Open Font License 1.1, texts in `apps/desktop/ui/shared/fonts/` |
| [Natural Earth](https://www.naturalearthdata.com) | Country outlines and names on maps | Public domain |

## Used by the app, but not inside it

| What | Used for | Terms |
|---|---|---|
| [Open-Meteo.com](https://open-meteo.com/) | Weather | Data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The free service is for non-commercial use |
| [GeoNames](https://www.geonames.org/) | Place names for the weather | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [NVIDIA Parakeet TDT 0.6B v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3), [ONNX version by istupakov](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx) | Speech to text on Windows, downloaded during setup | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Claude Code | Downloaded when someone signs in with Claude | Anthropic's terms |

## The website

[Next.js](https://nextjs.org), [React](https://react.dev) and [Motion](https://motion.dev), all MIT. The Apple and GitHub logos are drawn with the paths from [Simple Icons](https://simpleicons.org) (CC0), and the
AI companies' logos come from [Lobe Icons](https://github.com/lobehub/lobe-icons) (MIT). The logos themselves are trademarks of their owners.

## In this repo's history only

Commits from `7f74b39` until `4afb52d`, which removed the Python `skills/` folder, hold code adapted from **Mark LV** by FatihMakes, under
[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) (non-commercial use only). None of it is in the app today.
Don't bring it back.

## Every package

These lists name the main parts. For all of them, with the versions in use:

```sh
cd agent && npm ls --all
cd apps/desktop/src-tauri && cargo tree
cd apps/desktop/native/windows/voice && cargo tree
cd apps/website && npm ls --all
```

"Jarvis" and Iron Man belong to Marvel and Disney. This project isn't connected with them, or with any company named here.
