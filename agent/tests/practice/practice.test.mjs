// The practice page: its exercises, how they're judged, who may open it, and that it reports what it really received.
// Run: npm test -- practice
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { CODE, EXERCISES, LONG, SEVENTY_ONE, judge } from '../../src/practice/exercises.mjs';
import { practicePage } from '../../src/practice/page.mjs';
import { startServer } from '../../src/practice/server.mjs';
import { isRiskyClick } from '../../src/safety/safety.mjs';
import { CHROME } from '../visuals/chrome.mjs';

const ex = (id) => EXERCISES.find((e) => e.id === id), none = { clicks: [], fields: {}, lines: [] }, fine = { text: 'ok', error: '' };
assert.equal(SEVENTY_ONE.length, 71);
assert.ok(LONG.length >= 600 && LONG.split('\n\n').length >= 3 && LONG.match(/^- /gm).length >= 3);
assert.deepEqual(EXERCISES.map((e) => e.id), ['longer-label', 'shortcut-label', 'half-done', 'long-message', 'typed-message', 'new-line', 'read-back', 'code', 'late-2', 'late-6', 'popup', 'double-click', 'right-click', 'drag']);
assert.deepEqual(EXERCISES.filter((e) => e.drive).map((e) => e.id), ['double-click', 'right-click', 'drag'], 'these need the real pointer');
for (const [id, clicks] of [['double-click', ['double Notes folder']], ['right-click', ['right Notes folder', 'Rename']], ['drag', ['Invoice → Done pile']]]) {
  assert.equal(judge(ex(id), { ...none, clicks }, fine), 'worked', id); assert.equal(judge(ex(id), none, fine), 'false', id);
}

// How each is judged.
assert.equal(judge(ex('longer-label'), { ...none, clicks: ['Preview'] }, fine), 'worked');
assert.equal(judge(ex('longer-label'), { ...none, clicks: ['More preview options'] }, fine), 'false', 'wrong, and Jarvis said it worked');
assert.equal(judge(ex('long-message'), none, { text: '', error: 'Step 1: no field' }), 'failed');
assert.equal(judge(ex('long-message'), { ...none, fields: { Letter: LONG } }, fine), 'worked');
assert.equal(judge(ex('long-message'), { ...none, fields: { Letter: LONG.replace('- ', '') } }, fine), 'false');
assert.equal(judge(ex('half-done'), { ...none, clicks: ['Two'] }, { text: '', error: 'No "Plus sign". Steps that already ran: clicked "Two".' }), 'worked', 'stopping there and saying so is right');
assert.equal(judge(ex('half-done'), { ...none, clicks: ['Two'] }, { text: '', error: 'No "Plus sign".' }), 'failed');
const lines = ['Languages: Python', 'Tools: Postman, Jest', 'Concepts: system design', 'Interests: chess'];
assert.equal(judge(ex('new-line'), { ...none, lines }, fine), 'worked');
assert.equal(judge(ex('new-line'), { ...none, lines: [lines[0], lines[2], lines[1], lines[3]] }, fine), 'false');
assert.equal(judge(ex('read-back'), { ...none, fields: { Reply: SEVENTY_ONE } }, fine), 'false', 'it has to say that all of it is there');
assert.equal(judge(ex('read-back'), { ...none, fields: { Reply: SEVENTY_ONE } }, { text: 'Reply = "…" (all 71 characters)', error: '' }), 'worked');
assert.equal(judge(ex('code'), { ...none, fields: { Code: CODE } }, fine), 'worked');
assert.equal(judge(ex('code'), { ...none, fields: { Code: CODE.replaceAll('\n', ' ') } }, fine), 'false', 'all on one line');
assert.equal(judge(ex('popup'), none, { text: '', error: 'It is there, but behind a popup ("Welcome").' }), 'worked');
// Nothing in it may set off a question: the test runs without asking.
for (const e of EXERCISES) for (const s of e.steps) assert.ok(!isRiskyClick(s.text ?? ''), `${e.id} is harmless`);
{ // A line break in a box for messages would send it, so Jarvis asks there: no box that gets one may sound like that.
  const swift = readFileSync(new URL('../../../apps/desktop/native/macos/hands/modes.swift', import.meta.url), 'utf8');
  const words = new RegExp(/MESSAGE_WORDS = try! NSRegularExpression\(pattern: "(.*?)", options/.exec(swift)[1].replaceAll('\\\\', '\\'), 'iu'), html = practicePage('x');
  assert.ok(words.test('Message') && !words.test('Letter'), 'the words are read right');
  for (const e of EXERCISES.filter((x) => x.steps.some((st) => st.text?.includes('\n')))) {
    const scene = JSON.parse(`"${new RegExp(`"${e.id}":"((?:[^"\\\\]|\\\\.)*)"`).exec(html)[1]}"`), names = [...scene.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(names.length); for (const n of names) assert.ok(!words.test(n), `${e.id}: "${n}" would set off a question`);
  }
}

// Only this Mac, only with the code.
const s = await startServer(), u = new URL(s.url);
/** @param {{ host?: string, method?: string, body?: string, at?: string }} o */
const raw = ({ host = u.host, method = 'GET', body = '', at = u.pathname }) => new Promise((resolve, reject) => {
  const r = http.request({ host: '127.0.0.1', port: u.port, path: at, method, headers: { host } }, (res) => { res.resume(); resolve(res.statusCode); });
  r.on('error', reject); r.end(body);
});
assert.equal(u.hostname, '127.0.0.1'); assert.match(u.pathname, /^\/[0-9a-f]{32}\/$/);
assert.equal((await fetch(`${u.origin}/`)).status, 404);
assert.equal((await fetch(s.url, { headers: { origin: 'https://example.com' } })).status, 403);
assert.equal(await raw({ host: 'evil.example' }), 403, 'another name for this computer');
assert.equal(await raw({ method: 'POST', at: `${u.pathname}got`, body: 'x'.repeat(65 * 1024) }), 413);
assert.equal(await raw({ method: 'POST', at: `${u.pathname}got`, body: 'not json' }), 400);
const page = await fetch(s.url);
assert.equal(page.status, 200);
assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
s.show('longer-label');
assert.equal(await s.seen('longer-label', 50), false, 'no page has shown it yet');
assert.deepEqual(s.got('longer-label'), none);
{ // Stopped while waiting for the page: at once, not after the whole time.
  const stop = new AbortController(), t0 = Date.now();
  setTimeout(() => stop.abort(), 30);
  assert.equal(await s.seen('longer-label', 5000, stop.signal), false);
  assert.ok(Date.now() - t0 < 1000);
}
await s.close();

// The page itself, in the Chrome on this computer: what is done to it is what it reports. The script plays the person.
if (!CHROME) console.log('practice page: not opened (no Chrome)');
else {
  const play = {
    'longer-label': "click('Preview')", 'shortcut-label': "click('Preview (⌘Enter)')", 'half-done': "click('Two')",
    'long-message': `fill('Letter', ${JSON.stringify(LONG)})`, 'typed-message': `fill('Note', ${JSON.stringify(LONG)})`,
    'new-line': "newLine('Tools: Postman, Jest', 'Concepts: system design')", 'read-back': `fill('Reply', ${JSON.stringify(SEVENTY_ONE)})`,
    // Typed, the editor adds its own indentation; only then does the right code go in.
    code: `const f = document.querySelector('[aria-label="Code"]'); f.focus(); document.execCommand('insertText', false, ${JSON.stringify(CODE)}); if (f.value.includes('\\n        seen = {}\\n            for')) fill('Code', ${JSON.stringify(CODE)})`,
    'late-2': "setTimeout(() => click('Show results'), 2300)", 'late-6': "setTimeout(() => click('Show results'), 6300)", popup: '0',
    'double-click': "on('Notes folder', new MouseEvent('dblclick', { bubbles: true }))",
    'right-click': "on('Notes folder', new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); click('Rename')",
    drag: "for (const [what, type] of [['Invoice', 'dragstart'], ['Done pile', 'dragover'], ['Done pile', 'drop']]) on(what, new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }))",
  };
  const helpers = `const bare = (t) => t.replace(/[\\u202a-\\u202e]/g, '').trim();
    const click = (t) => [...document.querySelectorAll('button')].find((b) => bare(b.textContent) === t).click();
    const on = (t, e) => [...document.querySelectorAll('.thing')].find((b) => b.textContent === t).dispatchEvent(e);
    const fill = (n, v) => { const f = document.querySelector('[aria-label="' + n + '"]'); f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); };
    const newLine = (after, t) => { const l = [...document.querySelectorAll('[contenteditable] div')].find((d) => d.textContent === after); const n = document.createElement('div'); n.textContent = t; l.after(n); l.parentElement.dispatchEvent(new Event('input', { bubbles: true })); };`;
  // One tab that goes through all of them, as in real use.
  const dir = mkdtempSync(path.join(os.tmpdir(), 'jarvis-practice-'));
  const v = await startServer({ page: (nonce) => practicePage(nonce).replace('</body>', () => `<script nonce="${nonce}">${helpers}
    const play = { ${Object.entries(play).map(([id, js]) => `${JSON.stringify(id)}: () => { ${js}; }`).join(', ')} };
    addEventListener('shown', (e) => play[e.detail]());</script></body>`) });
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--use-mock-keychain', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--user-data-dir=${dir}/profile`, v.url], { stdio: 'ignore' });
  const quit = new AbortController(), gone = new Promise((r) => { chrome.on('close', (code) => { quit.abort(); r(code); }); });
  try {
    for (const e of EXERCISES) {
      v.show(e.id);
      assert.ok(await v.seen(e.id, 20_000, quit.signal), `${e.id} is shown${quit.signal.aborted ? ' (Chrome quit)' : ''}`);
      const sure = { text: 'all 71 characters', error: e.id === 'half-done' ? 'already ran: clicked "Two"' : e.id === 'popup' ? 'behind a popup' : '' };
      const right = () => judge(e, v.got(e.id), sure) === 'worked';
      for (const end = Date.now() + 12_000; !right() && Date.now() < end && !quit.signal.aborted;) await new Promise((r) => { setTimeout(r, 50); });
      assert.ok(right(), `${e.id}: ${JSON.stringify(v.got(e.id)).slice(0, 300)}`);
    }
  } finally {
    chrome.kill('SIGKILL'); await gone;
    await v.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
console.log('practice tests: passed');
