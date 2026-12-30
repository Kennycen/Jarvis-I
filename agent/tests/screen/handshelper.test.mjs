// The macOS hands helper, built the way src-tauri/build.rs builds it (hands/main.swift first, then shared/*.swift),
// passes its own --self-test. That self-test holds the helper's pure checks, among them two regressions from the
// v0.2.10 Classic session (2026-11-27): a page's "…" (U+2026) and the three dots a model writes are the same label
// (fill "Add a reply..." failed with no_field), and typing into a field with no value to read back is unconfirmed,
// never plain success (an empty YouTube reply box was submitted and Jarvis said "I replied"). Without a Swift
// toolchain (Linux, Windows CI) the source is checked instead. Run: npm test
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../apps/desktop/native/macos/', import.meta.url));
const main = path.join(root, 'hands', 'main.swift');
const src = fs.readFileSync(main, 'utf8');
for (const name of ["a label's … matches three typed dots", 'a field with no value to read back is unconfirmed, not typed']) {
  assert.ok(src.includes(`check("${name}"`), `the self-test checks: ${name}`);
}
// Pictures of the screen are taken in one file, which hides password fields and keeps to Private mode's app. A picture
// taken anywhere else would have neither.
{
  const root = new URL('../../../apps/desktop/', import.meta.url), walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const files = [...walk(fileURLToPath(new URL('native/macos/', root))), ...walk(fileURLToPath(new URL('src-tauri/src/', root)))].filter((f) => /\.(swift|rs)$/.test(f));
  assert.ok(files.length > 15);
  const takes = /usr\/sbin\/screencapture|SCScreenshotManager|SCStream\(|CGWindowListCreateImage|CGDisplayCreateImage|CGDisplayStream|AVCaptureScreenInput/;
  assert.deepEqual(files.filter((f) => takes.test(fs.readFileSync(f, 'utf8'))).map((f) => path.basename(f)), ['shot.swift']);
  // A window's picture comes straight from macOS. Apple's tool, which can hang for a minute when Spotlight is stuck, is
  // only the way back, and never without a time limit.
  const shot = fs.readFileSync(files.find((f) => f.endsWith('shot.swift')), 'utf8');
  assert.match(shot, /guard let img = direct\(id, maxPx: maxPx\) \?\? viaFile\(/);
  assert.match(shot, /guard tool\(.+limit: TOOL_LIMIT\) else \{ return nil \}/);
}
// Jarvis's own Esc never goes to the whole Mac, where it is the user's Stop: it goes to the app the step is in.
assert.match(src, /if appAlone\(mods, key\), let pid = bgWin\?\.pid \?\? frontPid\(\) \{\s*d\.postToPid\(pid\); u\.postToPid\(pid\)/);
// Right after a page changes, Chrome tells of its new words a moment later: both ends of a drag are looked for again.
assert.match(src, /if hits\.isEmpty, !hid \{\s*_ = changedLater\(within: 1\.5, every: 0\.1\) \{[^}]*find\(\)/);
// Password managers are off limits like the terminal: every click, key and scroll asks handsOff first.
assert.match(src, /return HANDS_OFF\[id\] \?\? \(Vaults\.matches\(bundle: id,/);
if (process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0) {
  assert.match(src, /replacingOccurrences\(of: "\\u\{2026\}", with: "\.\.\."\)/, 'fold maps … to three dots');
  console.log('hands helper: source checked (no Swift toolchain)');
} else {
  const shared = fs.readdirSync(path.join(root, 'shared')).filter((f) => f.endsWith('.swift')).sort().map((f) => path.join(root, 'shared', f));
  const extra = fs.readdirSync(path.join(root, 'hands')).filter((f) => f.endsWith('.swift') && f !== 'main.swift').sort().map((f) => path.join(root, 'hands', f));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-hands-'));
  const bin = path.join(dir, 'jarvis-hands');
  const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64';
  try {
    const c = spawnSync('swiftc', ['-swift-version', '5', '-target', `${arch}-apple-macos11.0`, '-Xlinker', '-weak_framework', '-Xlinker', 'ScreenCaptureKit', '-o', bin, main, ...extra, ...shared], { encoding: 'utf8' });
    assert.equal(c.status, 0, `the helper builds: ${c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 5).join('\n')}`);
    const r = spawnSync(bin, ['--self-test'], { encoding: 'utf8' });
    const failed = r.stdout.split('\n').filter((l) => l.startsWith('FAIL'));
    assert.deepEqual(failed, [], 'every self-test check passes');
    assert.equal(r.status, 0);
console.log(`hands helper: built and ${r.stdout.split('\n').filter((l) => l.startsWith('ok')).length} self-test checks passed`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
