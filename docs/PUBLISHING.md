# Publishing

How the Windows test build, the website and a release work. Nothing here happens by itself: each step waits for the owner.

## How a download reaches people

1. GitHub builds the installers on its own Windows and Mac computers ([installers.yml](../.github/workflows/installers.yml)).
2. The files sit on this repo's Releases page.
3. The website (`apps/website`, on Vercel) asks GitHub for the newest release and links to its files.

People need nothing else: Node, the agent and the helpers are inside the installer. On Windows the speech model is downloaded
during setup.

## Try the Windows version

1. Push a branch called `build/windows-test` to GitHub. This starts the build; it takes a while the first time.
2. On GitHub, open **Actions**, then the newest **Installers** run. At the bottom, under **Artifacts**, download
   `Jarvis-windows-x64-setup.exe`. It comes as a zip and is kept for 3 days.
3. On the Windows PC, unzip it and open it. At the blue warning: **More info**, then **Run anyway**.

The repo is public, so anyone signed in to GitHub can download a test build while it is there. Delete it from the run's page
after you have it if you don't want that.

Try, in this order: it opens and the setup guide works; typing a question; holding the talk keys; "scroll down"; "what's on my
screen?"; a click in Notepad; Esc twice. If something fails: General, Help, Save Diagnostics.

`windows-tests` in the same run shows what the automatic tests think of Windows. It may be red without stopping the installer.

## Put the website online

1. On [vercel.com](https://vercel.com), sign in with GitHub, then **Add New**, **Project**, and import `Jarvis-I`.
2. Set **Root Directory** to `apps/website`. Leave the rest as it is, and press **Deploy**.

Vercel publishes it again after every push to `main`. The page is open to anyone with the address, but until there is a
release its install buttons only show how to build Jarvis.

## Publish a release

The owner chose to publish 0.3.0 on 25 December 2026 to try the download on a Mac, with the open points below still open:

- [ ] **Take out the Claude sign-in**, or get Anthropic's approval. Anthropic doesn't let other apps offer it, and its library
      isn't open source, which doesn't fit the AGPL. An API key for Claude can stay. What to change: `models/claudecode.mjs`, what imports it, and the
      sign-in button.
- [ ] Read OpenAI's terms for "Sign in with ChatGPT".
- [x] The app's own ID, `io.github.kennycen.jarvis`, and help links to this repo (0.3.0). Don't change the ID again: it resets everyone's permissions.
- [ ] The rest of [FIRST-DOWNLOAD.md](FIRST-DOWNLOAD.md), with the test on a clean Mac.
- [ ] Windows was tried on a real PC.

Then:

1. Raise the version in `apps/desktop/src-tauri/tauri.conf.json` and `Cargo.toml`, and commit.
2. Push a tag with the same number, like `v0.3.0`. GitHub makes a **draft** release that only the owner sees.
3. Try both files, then press **Publish release**. The website's buttons download the installers within about 10 minutes.

**Mac permissions after an update.** Without a fixed certificate, macOS asks for every permission again after each update. To avoid
that, save the "Jarvis Self-Signed" certificate as the GitHub secrets `MACOS_CERT_P12` and `MACOS_CERT_PASSWORD`, and keep a backup.
