# Third-party notices

This private fork of Jarvis is licensed under [AGPL-3.0](AGPL-3.0.txt) (Eric Tech's Jarvis, based on Roamies by Ken Kai).
It builds on the components below, each under its own license.

**Mark LV** by FatihMakes: the Python skills in `skills/` are adapted from it and stay under
[CC BY-NC 4.0](CC-BY-NC-4.0-MarkLV.txt) (non-commercial use only). Because of that licence and the mix with AGPL code,
this folder is for private use and must not be published or sold.

| Component | How it's used | License |
| --------- | ------------- | ------- |
| [Tauri](https://tauri.app) 2 (`tauri`, `tauri-build`) and plugins `tauri-plugin-single-instance`, `tauri-plugin-updater` | desktop shell, see `app/tauri/src-tauri/Cargo.toml` | MIT OR Apache-2.0 |
| [Node.js](https://nodejs.org) v24.22.2 | bundled runtime for the sidecar (version in `app/tauri/sidecar/fetch-node.sh`) | MIT |
| [@kenkaiiii/gg-agent](https://github.com/KenKaiii/gg-framework), gg-ai, gg-core 5.95.0 | agent framework in the sidecar | AGPL-3.0-only |
| [zod](https://zod.dev) 4.6.7 | schema validation in the sidecar | MIT |
| [@anthropic-ai/claude-agent-sdk](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk) 0.3.318 | Claude sign-in support in the sidecar | Proprietary: "© Anthropic PBC. All rights reserved. Use is subject to the Legal Agreements outlined here: https://code.claude.com/docs/en/legal-and-compliance." (not open source) |
| Claude Code | downloaded at sign-in with Claude, not bundled | Anthropic's terms |
| [Doto](https://github.com/oliverlalan/Doto), [Martian Mono](https://github.com/evilmartians/mono) and [Readex Pro](https://github.com/ThomasJockin/readexpro) (its Arabic letters, for replies in Arabic) fonts | text in the app | SIL Open Font License 1.1, texts in `app/onboarding/fonts/` |
| [Natural Earth](https://www.naturalearthdata.com) 1:110m countries | country outlines for map cards (`app/jarvis/world.js`) and their names (`app/tauri/sidecar/countries.mjs`) | Public domain |
| [NVIDIA Parakeet TDT 0.6B v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3), [ONNX export by istupakov](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx) | Windows speech model, downloaded at setup, not bundled | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Microsoft Visual C++ runtime (`msvcp140.dll`, `msvcp140_1.dll`, `vcruntime140.dll`, `vcruntime140_1.dll`) | installed beside the Windows helpers, which need it | Microsoft Visual Studio redistributable code terms |
| [parakeet-rs](https://github.com/altunenes/parakeet-rs) 0.4.3 | runs the speech model in the Windows voice helper | MIT OR Apache-2.0 |
| [@google/genai](https://github.com/googleapis/js-genai) 3.6.1 | Gemini chat, voice and the phone's speech-to-text in the sidecar | Apache-2.0 |
| [qrcode](https://github.com/soldair/node-qrcode) 1.5.4, with `dijkstrajs` and `pngjs` (and `yargs`, only for its command line, not bundled) | the QR code that links a phone (`app/tauri/sidecar/phone/control.mjs`) | MIT |
| [ws](https://github.com/websockets/ws) 8.23.0 | the phone page's live connection (`app/tauri/sidecar/phone/server.mjs`) | MIT |

## Full dependency list

These are the main components. To see every dependency, including indirect ones:

```bash
cd app/tauri/sidecar && npm ls --all
cd app/tauri/src-tauri && cargo tree
cd app/tauri/src-tauri/voice-win && cargo tree
skills/.venv/bin/pip list   # after scripts/setup.sh: the Python packages the skills use (see skills/requirements.txt)
```

The Python packages listed in `skills/requirements.txt` (the `mcp` SDK and others) are installed from PyPI by
`scripts/setup.sh`, not copied into this folder; each keeps its own licence.
