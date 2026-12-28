// The phone remote's server, for real over HTTPS on a local port with fake hooks: the page, pairing, the WebSocket and
// the long-poll fallback, history, screen frames, taps, the quota message; plus the feed, the quick buttons and the
// certificate. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { ensureCert } from '../../src/phone/cert.mjs';
import { createFeed } from '../../src/phone/feed.mjs';
import { createPairing } from '../../src/phone/pairing.mjs';
import { quickCommand } from '../../src/phone/quick.mjs';
import { startPhone } from '../../src/phone/server.mjs';
import { QUOTA_MSG, transcribe } from '../../src/phone/transcribe.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-phone-test-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const end = Date.now() + ms; while (Date.now() < end) { if (fn()) return true; await sleep(20); } return false; };

// ---------- the certificate: made once, private, made again for a new address ----------
const certDir = path.join(TMP, 'phone');
const tls = ensureCert(certDir, { address: '127.0.0.1' });
assert.match(tls.cert, /BEGIN CERTIFICATE/);
assert.match(tls.key, /PRIVATE KEY/);
if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(certDir, 'key.pem')).mode & 0o777, 0o600, 'the key is private');
assert.equal(ensureCert(certDir, { address: '127.0.0.1' }).cert, tls.cert, 'reused');
assert.notEqual(ensureCert(certDir, { address: '192.168.1.20' }).cert, tls.cert, 'a new address gets a new certificate');

// ---------- the server ----------
const page = path.join(TMP, 'page'), fonts = path.join(TMP, 'fonts');
fs.mkdirSync(page); fs.mkdirSync(fonts);
fs.writeFileSync(path.join(page, 'index.html'), '<!doctype html><title>JARVIS</title>');
fs.writeFileSync(path.join(fonts, 'saira.woff2'), 'font');
fs.writeFileSync(path.join(TMP, 'secret.json'), '{"no":1}');

const memStore = () => { let data = null; return { read: async () => (data ? JSON.parse(data) : null), write: async (o) => { data = JSON.stringify(o); } }; };
const store = memStore();
const calls = { ask: [], answer: [], tap: [], quick: [], capture: 0 };
let held = '', tapsOn = false, audioImpl = async () => 'open youtube';
const hooks = {
  ask: async (text, via) => { calls.ask.push([text, via]); },
  audio: (buf, mime) => audioImpl(buf, mime),
  answer: (id, yes, text) => { calls.answer.push([id, yes, text]); },
  quick: (name) => { calls.quick.push(name); },
  tap: (x, y) => { calls.tap.push([x, y]); },
  capture: async () => { calls.capture++; if (held) throw Object.assign(new Error('No picture was taken: a password.'), { held }); return Buffer.from('jpegbytes'); },
};
const phone = await startPhone({ port: 0, host: '127.0.0.1', staticDir: page, fontsDir: fonts, store, tls, hooks, taps: () => tapsOn, frameMs: 50 });
const base = `https://127.0.0.1:${phone.port}`;

function request(method, p, { body, token } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const req = https.request(`${base}${p}`, { method, rejectUnauthorized: false, headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } }, (res) => {
      const parts = []; res.on('data', (b) => parts.push(b));
      res.on('end', () => { const text = Buffer.concat(parts).toString('utf8'); let j = null; try { j = JSON.parse(text); } catch {} resolve({ status: res.statusCode, headers: res.headers, text, json: j }); });
    });
    req.on('error', reject);
    req.end(data ?? undefined);
  });
}
function socket(token) {
  const ws = new WebSocket(`wss://127.0.0.1:${phone.port}/ws${token ? `?t=${encodeURIComponent(token)}` : ''}`, { rejectUnauthorized: false });
  const got = [];
  ws.on('message', (d) => got.push(JSON.parse(String(d))));
  const open = new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('unexpected-response', (_req, res) => reject(Object.assign(new Error('refused'), { status: res.statusCode }))); ws.once('error', reject); });
  return { ws, got, open, send: (m) => ws.send(JSON.stringify(m)), close: () => new Promise((r) => { if (ws.readyState === WebSocket.CLOSED) return r(); ws.once('close', r); ws.close(); }) };
}
async function pair(name = 'Test phone') {
  const { code } = await createPairing(store);
  const r = await request('POST', '/pair', { body: { code, name } });
  assert.equal(r.status, 200, r.text);
  return r.json;
}

// The page is served to anyone, with a strict content policy; nothing outside its folder is.
{
  const r = await request('GET', '/');
  assert.equal(r.status, 200);
  assert.match(r.text, /JARVIS/);
  assert.match(r.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  assert.equal((await request('GET', '/fonts/saira.woff2')).headers['content-type'], 'font/woff2');
  assert.equal((await request('GET', '/../secret.json')).status, 404);
  assert.equal((await request('GET', '/%2e%2e/secret.json')).status, 404);
  assert.equal((await request('GET', '/fonts/../../secret.json')).status, 404);
  assert.equal((await request('GET', '/api/hello')).status, 401, 'the API needs a token');
}

// ws_rejects_without_token
{
  const s = socket(null);
  await assert.rejects(s.open, (e) => e.status === 401);
  const bad = socket('not-a-real-token');
  await assert.rejects(bad.open, (e) => e.status === 401);
}

// A wrong pairing code → 401; too many tries from one address → 429.
{
  await createPairing(store);
  assert.equal((await request('POST', '/pair', { body: { code: 'WRONGCOD', name: 'x' } })).status, 401);
}

// pair_then_ask: a fresh code → token; the first message is the history; ask reaches the agent once, as from the phone.
const dev = await pair();
assert.ok(dev.token && dev.id);
assert.deepEqual((await request('GET', '/api/hello', { token: dev.token })).json, { ok: true, name: 'Test phone', taps: false });
const a = socket(dev.token);
await a.open;
await until(() => a.got.length);
assert.equal(a.got[0].kind, 'history');
assert.equal(a.got[0].name, 'Test phone');
a.send({ type: 'ask', text: '  hello  ' });
await until(() => calls.ask.length);
assert.deepEqual(calls.ask, [['hello', 'phone']]);
a.send({ type: 'ask', text: '   ' });
await sleep(100);
assert.equal(calls.ask.length, 1, 'an empty ask is dropped');

// broadcast_to_all_authed: two phones both get one reply; what isn't for phones isn't sent.
const b = socket(dev.token);
await b.open;
await until(() => b.got.length);
phone.broadcast({ kind: 'agent', id: 'r-one', text: 'Hello, sir.', final: true });
phone.broadcast({ kind: 'menu', items: [] });
await until(() => a.got.some((m) => m.id === 'r-one') && b.got.some((m) => m.id === 'r-one'));
assert.equal(a.got.filter((m) => m.id === 'r-one').length, 1);
assert.equal(b.got.filter((m) => m.id === 'r-one').length, 1);
assert.ok(!a.got.some((m) => m.kind === 'menu'));

// history_on_reconnect: after 60 replies (one sent twice), a new phone gets the last 50, each id once.
for (let i = 0; i < 60; i++) phone.broadcast({ kind: 'agent', id: `r${i}`, text: `reply ${i}`, final: true });
phone.broadcast({ kind: 'agent', id: 'r59', text: 'reply 59 again', final: true });
phone.broadcast({ kind: 'agent', id: 'r60', delta: 'streaming' });
{
  const c = socket(dev.token);
  await c.open;
  await until(() => c.got.length);
  const h = c.got[0];
  assert.equal(h.kind, 'history');
  assert.equal(h.items.length, 50);
  assert.equal(new Set(h.items.map((m) => m.id)).size, 50, 'no duplicate ids');
  assert.equal(h.items.at(-1).text, 'reply 59 again', 'the latest version, last');
  assert.ok(!h.items.some((m) => m.id === 'r60'), 'a streaming chunk is not history');
  await c.close();
}

// answer_from_phone_resolves_ask
a.send({ type: 'answer', id: 'a1', yes: true });
await until(() => calls.answer.length);
assert.deepEqual(calls.answer[0], ['a1', true, undefined]);

// tap_dropped_when_off: off → no click, and the phone is told; on → the click goes through.
a.send({ type: 'tap', x: 0.5, y: 0.5 });
await until(() => a.got.some((m) => m.kind === 'notice' && /taps are off/.test(m.text)));
assert.equal(calls.tap.length, 0);
tapsOn = true;
a.send({ type: 'tap', x: 0.25, y: 0.75 });
await until(() => calls.tap.length);
assert.deepEqual(calls.tap, [[0.25, 0.75]]);
tapsOn = false;

// Quick buttons reach the hook (sidekick.mjs checks them with safety.mjs).
a.send({ type: 'quick', name: 'vol_up' });
await until(() => calls.quick.length);
assert.deepEqual(calls.quick, ['vol_up']);

// capture_held: a password field that can't be hidden. The phone is told once, gets no frame, and the view goes on by itself.
{
  const v = socket(dev.token);
  await v.open;
  held = 'unknown';
  v.send({ type: 'view', on: true });
  const before = calls.capture;
  await until(() => calls.capture > before + 2);
  assert.equal(v.got.filter((m) => m.kind === 'frame').length, 0, 'no picture while it is held');
  assert.deepEqual(v.got.filter((m) => m.kind === 'notice').map((m) => m.text), ['No picture was taken: a password.'], 'said once');
  assert.ok(!v.got.some((m) => m.view === false), 'the view stays on');
  // Someone who starts watching meanwhile is told as well, and so is one who looks again.
  const w = socket(dev.token);
  await w.open;
  w.send({ type: 'view', on: true });
  assert.ok(await until(() => w.got.some((m) => m.kind === 'notice')), 'the second viewer is told why too');
  await w.close();
  v.send({ type: 'view', on: false }); v.send({ type: 'view', on: true });
  assert.ok(await until(() => v.got.filter((m) => m.kind === 'notice').length === 2), 'told again after looking again');
  held = '';
  assert.ok(await until(() => v.got.some((m) => m.kind === 'frame')), 'and comes back');
  await v.close();
}

// capture_stops_without_viewers: frames flow while the view is on, and stop once that phone is gone.
{
  const v = socket(dev.token);
  await v.open;
  v.send({ type: 'view', on: true });
  await until(() => v.got.some((m) => m.kind === 'frame'));
  assert.equal(v.got.find((m) => m.kind === 'frame').jpeg, Buffer.from('jpegbytes').toString('base64'));
  assert.equal(phone.viewers(), 1);
  assert.ok(!a.got.some((m) => m.kind === 'frame'), 'only to phones viewing');
  await v.close();
  await sleep(300);
  const n = calls.capture;
  await sleep(1200);
  assert.equal(calls.capture, n, 'no captures without viewers');
  assert.equal(phone.viewers(), 0);
}

// transcribe_quota_message: Gemini says 429 → the phone hears the fixed quota sentence; a good recording is asked.
audioImpl = (buf, mime) => transcribe(buf, mime, 'key', { genai: async () => ({ models: { generateContent: async () => { throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 }); } } }) });
a.send({ type: 'audio', data: Buffer.from('wav').toString('base64'), mime: 'audio/wav' });
await until(() => a.got.some((m) => m.kind === 'say' && m.text === QUOTA_MSG));
const seen = [];
audioImpl = (buf, mime) => transcribe(buf, mime, 'key', { genai: async (k) => ({ models: { generateContent: async (req) => { seen.push([k, req.contents[0].parts[0].inlineData.mimeType]); return { text: ' open YouTube \n' }; } } }) });
a.send({ type: 'audio', data: Buffer.from('wav').toString('base64'), mime: 'audio/webm;codecs=opus' });
await until(() => calls.ask.length === 2);
assert.deepEqual(calls.ask[1], ['open YouTube', 'phone']);
assert.deepEqual(seen, [['key', 'audio/webm']]);
assert.ok(a.got.some((m) => m.kind === 'heard' && m.text === 'open YouTube'), 'the phone sees what was heard');
await assert.rejects(transcribe(Buffer.from('x'), 'audio/wav', null), (e) => e.code === 'NO_KEY');

// The long-poll fallback: a session gets the history, sends an ask, and receives a broadcast.
{
  assert.equal((await request('POST', '/api/session')).status, 401);
  const { sid } = (await request('POST', '/api/session', { token: dev.token })).json;
  const first = await request('GET', `/api/poll?sid=${sid}`, { token: dev.token });
  assert.equal(first.json.msgs[0].kind, 'history');
  assert.equal((await request('POST', `/api/send?sid=${sid}`, { token: dev.token, body: { type: 'ask', text: 'from poll' } })).status, 204);
  await until(() => calls.ask.length === 3);
  assert.deepEqual(calls.ask[2], ['from poll', 'phone']);
  const waiting = request('GET', `/api/poll?sid=${sid}`, { token: dev.token });
  await sleep(100);
  phone.broadcast({ kind: 'say', id: 's-poll', text: 'Polling works.' });
  assert.deepEqual((await waiting).json.msgs.map((m) => m.id), ['s-poll']);
  assert.equal((await request('GET', '/api/poll?sid=nope', { token: dev.token })).status, 410);
  const other = await pair('Other phone');
  assert.equal((await request('GET', `/api/poll?sid=${sid}`, { token: other.token })).status, 410, "another phone can't read this one's session");
  await request('POST', `/api/bye?sid=${sid}`, { token: dev.token });
}

// A removed phone is cut off at once.
{
  const closed = Promise.all([a, b].map((s) => new Promise((r) => s.ws.once('close', r))));
  phone.drop(dev.id);
  await closed;
  assert.ok(a.got.some((m) => m.unpaired), 'told why');
  assert.equal(phone.connected(), 0);
}

// Pairing attempts are limited per address.
{
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await request('POST', '/pair', { body: { code: 'NOPENOPE', name: 'x' } })).status;
  assert.equal(last, 429);
}
await b.close();
await phone.close();

// ---------- the feed: what the overlay is told, as the phone shows it ----------
{
  const f = createFeed({ now: () => 5 });
  const start = f.from({ kind: 'agent', e: { type: 'start' } })[0];
  assert.equal(start.state, 'start');
  assert.deepEqual(f.from({ kind: 'agent', e: { type: 'text', text: 'Hello, ' } }), [{ kind: 'agent', id: start.id, delta: 'Hello, ' }]);
  f.from({ kind: 'agent', e: { type: 'text', text: 'sir.' } });
  assert.deepEqual(f.from({ kind: 'agent', e: { type: 'tool', id: 't', anim: { label: 'looking at', detail: 'your screen' } } }), [{ kind: 'agent', id: start.id, tool: 'looking at your screen' }]);
  assert.deepEqual(f.from({ kind: 'agent', e: { type: 'done' } }), [{ kind: 'agent', id: start.id, text: 'Hello, sir.', final: true, at: 5 }]);
  assert.deepEqual(f.from({ kind: 'agent', e: { type: 'done' } }), [], 'one final per reply');
  const err = f.from({ kind: 'agent', e: { type: 'error', message: 'No key' } })[0];
  assert.equal(err.error, 'No key');
  assert.deepEqual(f.from({ kind: 'ask', id: 'a2', placeholder: 'Delete it?', choices: ['Allow', "Don't allow"] }), [{ kind: 'ask', id: 'a2', prompt: null, placeholder: 'Delete it?', choices: ['Allow', "Don't allow"] }]);
  assert.deepEqual(f.from({ kind: 'ask', id: 'a3', prompt: 'Paste your key', mask: true }), [], 'a key is never asked on the phone');
  assert.deepEqual(f.from({ kind: 'ask', id: 'a4', placeholder: 'Ask me anything…', bar: true }), [], "the desktop's ask bar stays there");
  assert.deepEqual(f.from({ kind: 'cancel_ask', id: 'a2' }), [{ kind: 'ask_done', id: 'a2' }]);
  assert.equal(f.from({ kind: 'say', text: 'Done.' })[0].text, 'Done.');
  assert.deepEqual(f.from({ kind: 'speech', id: 1 }), []);
  assert.equal(f.you('open youtube', 'phone').via, 'phone');
}

// ---------- quick buttons: fixed commands, macOS only ----------
{
  assert.deepEqual(quickCommand('lock', 'darwin'), ['pmset', ['displaysleepnow']]);
  assert.equal(quickCommand('vol_up', 'darwin')[0], 'osascript');
  assert.match(quickCommand('vol_down', 'darwin')[1][1], /- 10/);
  assert.equal(quickCommand('play_pause', 'darwin')[1][1], 'JavaScript');
  assert.equal(quickCommand('mic_off', 'darwin'), null, 'handled by the agent');
  assert.equal(quickCommand('rm', 'darwin'), null);
  assert.equal(quickCommand('lock', 'win32'), null);
}
console.log('phone server ok');
