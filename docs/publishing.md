# Publishing

How the Windows test build, the website and a release work. Nothing here happens by itself: each step waits for the owner.

## How a download reaches people

1. GitHub builds the installers on its own Windows and Mac computers ([installers.yml](../.github/workflows/installers.yml)).
2. The files sit on this repo's Releases page.
3. The website (`apps/website`, on Vercel) asks GitHub for the newest release and links to its files.
4. Installed copies look at the newest release 20 seconds after they start and every 6 hours, and offer it ("Updates" below).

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
- [ ] A list of every npm and Rust package with its licence, made by a script, and checked by `scripts/check.sh`.
- [ ] The credits in the app's own About text: Eric Tech, Ken Kai, Freefall, Open-Meteo, GeoNames and the fonts.
- [ ] A test on a clean Mac: a new user account, the file downloaded with Safari, from the download to the first spoken answer without the Terminal.
- [ ] Windows was tried on a real PC. Most of it was, on 27 December 2026; still to try: talking to it with the keys held.

Then:

1. Raise the version in `apps/desktop/src-tauri/tauri.conf.json` and `Cargo.toml`, add what changed to
   `apps/desktop/ui/panel/whatsnew.json`, and commit.
2. Push a tag with the same number, like `v0.3.0`. GitHub makes a **draft** release that only the owner sees.
3. Try both files, then press **Publish release**. The website's buttons download the installers within about 10 minutes.
   From that moment installed copies offer the update too, so don't publish a version you haven't tried.

## Updates

From 0.3.1 on, Jarvis tells people about a new version. They click **Update**, and it downloads, installs and restarts. Nothing
installs without that click. Version 0.3.0 can't do this: people who have it download 0.3.1 from the website once.

**The update key.** Jarvis only installs files signed with the owner's key, so nobody else can send people an update.

- The secret half is `~/.tauri/jarvis-updater.key` on the owner's Mac. It has no password, so treat the file itself as the password: never commit or
  send it. The public half is in `tauri.conf.json`.
- **Keep a backup** (a password manager is fine). If it is lost, installed copies can never update again, and everyone has to download by hand.
- GitHub needs it once: on the repo's page, **Settings**, **Secrets and variables**, **Actions**, **New repository secret**. The name is
  `TAURI_SIGNING_PRIVATE_KEY`; the value is everything in the file. Without it a release build stops at once and says so.

**What a release contains:** the two installers, `Jarvis-macos-arm64.app.tar.gz` (what a Mac downloads to update itself) and `latest.json`, which installed
copies read. `scripts/update-feed.mjs` writes it, and stops the release if a file isn't signed with the right key and version.

**If a release turns out bad:** publish a fixed one with a higher number. Deleting it stops new people from getting it, but Jarvis never goes back to an
older version by itself.

**Mac permissions after an update.** From 0.3.1 on, releases are signed with a fixed certificate, "Jarvis Self-Signed", so macOS keeps people's
permissions. It is free, needs no Apple account and lasts until December 2036. It doesn't remove the warning when a download is first opened: only Apple's paid
account does.

- It is in the GitHub secrets `MACOS_CERT_P12` and `MACOS_CERT_PASSWORD`. The owner's copies are `~/.tauri/jarvis-mac-certificate.p12` and
  `~/.tauri/jarvis-mac-certificate-password.txt`.
- **Keep a backup of both files.** With another certificate, everyone has to allow every permission again.
- It isn't the certificate `scripts/build.sh` uses on this Mac, though the name is the same: macOS doesn't let that one's key be copied. Changing between a copy built
  here and a downloaded one asks for the permissions again.
