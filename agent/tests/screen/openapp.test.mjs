// Opening an app by the name people use, and what a click on words that aren't there says. The real tools with a fake
// `open` and a fake hands helper, so nothing on this computer opens. Run: npm test -- openapp
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (process.platform !== 'darwin') { console.log('open by name: macOS only'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openapp-')), log = path.join(dir, 'log'), state = path.join(dir, 'state.json'), hands = path.join(dir, 'hands.mjs'), bin = path.join(dir, 'bin');
fs.mkdirSync(path.join(os.homedir(), 'Applications', 'Zorblat Mailroom.app'), { recursive: true }); // npm test gives each file its own home
fs.mkdirSync(bin); fs.writeFileSync(log, '');
fs.writeFileSync(path.join(bin, 'open'), `#!/bin/sh\necho "open $*" >> '${log}'\na=''; while [ $# -gt 0 ]; do [ "$1" = -a ] && a="$2"; shift; done\ncase "$a" in ''|'Zorblat Mailroom'|'Firefox'|'Google Chrome') exit 0;; esac\necho "Unable to find application named '$a'" >&2; exit 1\n`, { mode: 0o755 });
fs.writeFileSync(hands, `import fs from 'node:fs'; const a = process.argv.slice(2), s = JSON.parse(fs.readFileSync(${JSON.stringify(state)}, 'utf8'));
fs.appendFileSync(${JSON.stringify(log)}, a.slice(0, 3).join(' ') + '\\n');
const win = { id: 7, app: 'Zorblat Mailroom', title: 'Inbox', bounds: [0, 0, 800, 600] };
let o = { ok: true, window: win };
if (a[0] === 'locate') { s.wait = (s.wait ?? 0) - 1; fs.writeFileSync(${JSON.stringify(state)}, JSON.stringify(s)); if (s.wait >= 0) o = { ok: false, error: 'No matching window is open for x.' }; }
if (a[0] === 'act') o = { ok: false, error: 'Step 1: no visible text "Not Now" in Zorblat Mailroom. Check the exact words with a screenshot or read_window.', done: [] };
if (a[0] === 'ocr-find') o = { ok: true, matches: [] };
if (a[0] === 'find-text') { if (s.slow) await new Promise((r) => setTimeout(r, 20000)); o = { ok: true, matches: s.found ?? [] }; }
if (a[0] === 'front') o = s.front ? { ok: true, ...s.front } : { ok: true };
if (a[0] === 'why-missing') o = s.miss ? { ok: true, window: win, miss: s.miss } : { ok: false, error: 'unknown command' };
if (a[0] === 'page-ready') { const q = JSON.parse(a[1]); if (!s.ready) o = { ok: false, error: 'unknown command' }; else o = q.url ? { ok: true, state: s.ready } : { ok: true, pages: ['https://old.example/'] }; if (q.url) fs.appendFileSync(${JSON.stringify(log)}, 'ready-asked ' + a[1] + '\\n'); }
if (a[0] === 'ui') o = { ok: true, window: win, controls: s.controls ?? [], texts: [] };
console.log(JSON.stringify(o));
`);
const lines = () => fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean), asked = new Set();
const set = (s) => { note(); fs.writeFileSync(state, JSON.stringify(s)); fs.writeFileSync(log, ''); }, note = () => { for (const l of lines()) if (!/^(open|ready-asked) /.test(l)) asked.add(l.split(' ')[0]); };
set({});
process.env.PATH = `${bin}:${process.env.PATH}`; process.env.JARVIS_HANDS = hands;
const { createTools } = await import('../../src/core/tools.mjs');
const { createDoubts } = await import('../../src/core/donecheck.mjs');
const noop = async () => {}, did = [], doubts = createDoubts();
const { tools } = createTools({ allowActions: () => true, mode: () => 'drive', ui: () => {}, ask: noop, openUrl: noop, onCommitments: noop, showList: noop, fmtWhen: String, commitmentsText: () => '', userName: 'Test', onDid: (d) => did.push(d), doubts });
const call = (n, a, c = {}) => tools.find((t) => t.name === n).execute(a, { toolCallId: 'x', ...c });

{ // Part of its name opens it, under its real name, and the answer waits for the window.
  set({ wait: 2 });
  assert.equal(await call('open', { target: 'Zorblat' }), 'Opened Zorblat Mailroom. Its window "Inbox" is on screen.');
  assert.deepEqual(lines().filter((l) => l.startsWith('open')), ['open -a Zorblat', 'open -a Zorblat Mailroom']);
}
{ // An app that takes long to start: said, so nobody clicks in a window that isn't there.
  set({ wait: 999 });
  const t0 = Date.now();
  assert.match(await call('open', { target: 'Zorblat Mailroom' }), /^Opened Zorblat Mailroom\. No window yet/);
  assert.ok(Date.now() - t0 < 6000);
}
{ // An instant command ("open notes") has nobody waiting to click: it doesn't wait for the window.
  set({ wait: 999 });
  assert.equal(await call('open', { target: 'Zorblat Mailroom' }, { quick: true }), 'Opened Zorblat Mailroom.');
  assert.ok(!lines().some((l) => l.startsWith('locate')));
}
{ // A link in an app by part of its name; no such app at all is still said plainly.
  set({});
  assert.equal(await call('open', { target: 'https://example.com', app: 'zorblat' }), 'Opened https://example.com in Zorblat Mailroom.');
  await assert.rejects(call('open', { target: 'Qwertyuiop' }), /There's no app called "Qwertyuiop"/);
}
{ // Something opened after a step that seemed to do nothing: that is the last step now, and it worked.
  const doubt = () => doubts.acted({ steps: [{ do: 'click_text', text: 'Next' }], changed: false });
  set({}); doubt();
  await assert.rejects(call('open', { target: 'Qwertyuiop' })); assert.equal(doubts.open(), 'still', 'nothing opened, so the doubt stays');
  await call('open', { target: 'https://example.com' }); assert.equal(doubts.open(), null);
  doubt(); await call('open', { target: 'YouTube' }); assert.equal(doubts.open(), null, 'also when the website opens instead');
}
{ // "Open YouTube" with no such app: the website, in the browser they're using now, else their own default one.
  set({});
  assert.match(await call('open', { target: 'YouTube' }), /^Opened https:\/\/www\.youtube\.com\. .*no YouTube app/);
  assert.deepEqual(lines().filter((l) => l.startsWith('open')), ['open -a YouTube', 'open https://www.youtube.com']);
  set({ front: { app: 'Firefox', title: 'News' } });
  assert.match(await call('open', { target: 'YouTube' }, { quick: true }), /in Firefox/);
  assert.equal(lines().filter((l) => l.startsWith('open')).at(-1), 'open -a Firefox https://www.youtube.com');
  set({ front: { app: 'Firefox' } });
  assert.equal(await call('open', { target: 'https://example.com' }), 'Opened https://example.com in Firefox.');
  assert.deepEqual(did.at(-1), { do: 'open', target: 'https://example.com' }, 'a macro keeps only a browser they named');
  assert.equal(await call('open', { target: 'https://example.com', app: 'Google Chrome' }), 'Opened https://example.com in Google Chrome.', 'the one they named wins');
  for (const front of [{ app: 'Notes' }, { app: 'Firefox', hidden: true }]) { set({ front }); assert.equal(await call('open', { target: 'https://example.com' }), 'Opened https://example.com.'); }
}
{ // A web page: the answer waits until it is there, and says so. It never holds the page's title or words.
  const readyAsked = () => JSON.parse(lines().find((l) => l.startsWith('ready-asked')).slice(12));
  set({ ready: 'loaded' });
  assert.equal(await call('open', { target: 'https://example.com', app: 'zorblat' }), 'Opened https://example.com in Zorblat Mailroom. The page has loaded.');
  assert.deepEqual(readyAsked(), { url: 'https://example.com', app: 'Zorblat Mailroom', before: ['https://old.example/'], seconds: 8 });
  assert.ok(lines().findIndex((l) => l.startsWith('page-ready')) < lines().findIndex((l) => l.startsWith('open')), 'what was open is asked before the page opens');
  set({ ready: 'loading' });
  assert.match(await call('open', { target: 'https://example.com' }), /still loading: use wait_for with words you expect/);
  set({ ready: 'none' });
  assert.match(await call('open', { target: 'https://example.com' }), /no window of it yet: take_screenshot before you act/);
  for (const ready of ['unknown', undefined]) { set({ ready }); assert.equal(await call('open', { target: 'https://example.com' }), 'Opened https://example.com.', 'nothing known: as before'); }
  set({ ready: 'loaded' });
  assert.equal(await call('open', { target: 'https://example.com' }, { quick: true }), 'Opened https://example.com.');
  assert.ok(!lines().some((l) => l.startsWith('page-ready')), 'an instant command never waits');
  set({ ready: 'loaded' });
  await call('open', { target: 'mailto:someone@example.com' });
  assert.ok(!lines().some((l) => l.startsWith('page-ready')), 'mail has no page');
}
{ // An app that only shares the name isn't it: "YouTube" doesn't start YouTube Music.
  fs.mkdirSync(path.join(os.homedir(), 'Applications', 'YouTube Music.app'), { recursive: true }); set({});
  assert.match(await call('open', { target: 'YouTube' }), /^Opened https:\/\/www\.youtube\.com/);
}
{ // Neither an app nor a site known by name: the model is told to try it as a website, not to give up.
  set({});
  await assert.rejects(call('open', { target: 'Qwertyuiop' }), /If it's a website or online service, open its web address/);
}
{ // Words that aren't in the window: the error says which other window has them.
  set({ found: [{ text: 'Not Now', match: 'exact', window: { id: 9, app: 'Zorblat Updater', title: 'Update' } }, { text: 'Not Nowhere', match: 'partial', window: { id: 11, app: 'Other', title: '' } }] });
  await assert.rejects(call('act_in_app', { target: 'Zorblat Mailroom', steps: [{ do: 'click_text', text: 'Not Now' }] }), (e) => {
    assert.match(e.message, /^Step 1: no visible text "Not Now"/); assert.match(e.message, /window:9 \("Zorblat Updater", "Update"\)/); assert.doesNotMatch(e.message, /window:11/); return true;
  });
}
{ // Nowhere: the buttons that are there, not what's scrolled away or has no words; none at all, to look at a picture.
  set({ controls: [{ id: 1, role: 'button', label: 'Maybe Later' }, { id: 2, role: 'button', label: 'Hidden', offscreen: true }, { id: 3, role: 'button' }, { id: 4, role: 'button', label: 'Maybe Later' }, { id: 5, role: 'field', label: 'Search' }] });
  await assert.rejects(call('act_in_app', { target: 'Zorblat Mailroom', steps: [{ do: 'click_text', text: 'Not Now' }] }), (e) => { assert.match(e.message, /What is there now: "Maybe Later", "Search"\./); assert.doesNotMatch(e.message, /Hidden/); return true; });
  set({});
  await assert.rejects(call('act_in_app', { target: 'Zorblat Mailroom', steps: [{ do: 'click_text', text: 'Not Now' }] }), /lists no buttons: take_screenshot/);
}
{ // The helper knows why: said, and passed on for the log. The page's own things are listed, not the browser's.
  const miss = { page: true, words: 12, covered: false, popup: null, longer: [], cut: false }, controls = [{ id: 1, role: 'button', label: 'Reload' }, { id: 2, role: 'link', label: 'Apply now', web: true }];
  const click = () => call('act_in_app', { target: 'Zorblat Mailroom', steps: [{ do: 'click_text', text: 'Not Now' }] });
  set({ miss, controls });
  await assert.rejects(click(), (e) => { assert.match(e.message, /What is there now: "Apply now"\.$/); assert.equal(e.why, 'not_there'); return true; });
  set({ miss: { ...miss, longer: ['Not Nowhere'] }, controls });
  await assert.rejects(click(), (e) => { assert.match(e.message, /part of longer words here: "Not Nowhere"/); assert.equal(e.why, 'longer'); return true; });
}
{ // Many big windows to look through: it says what it knows after a few seconds instead of keeping them waiting.
  set({ slow: true, controls: [{ id: 1, role: 'button', label: 'Maybe Later' }] });
  const t0 = Date.now();
  await assert.rejects(call('act_in_app', { target: 'Zorblat Mailroom', steps: [{ do: 'click_text', text: 'Not Now' }] }), /What is there now: "Maybe Later"/);
  assert.ok(Date.now() - t0 < 8000, `${Date.now() - t0} ms`);
}
{ // Every command sent to the helper is one the real helper knows (the fake above would take any).
  const swift = fs.readFileSync(new URL('../../../apps/desktop/native/macos/hands/main.swift', import.meta.url), 'utf8');
  note(); assert.ok(asked.size >= 4);
  for (const c of asked) assert.ok(swift.includes(`\ncase "${c}":`), `the helper has no command "${c}"`);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log('open by name: ok');
process.exit(0);
