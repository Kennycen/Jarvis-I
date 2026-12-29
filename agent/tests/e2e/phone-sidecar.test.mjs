// The phone against the real sidekick.mjs, spawned with a temp HOME, over its own HTTPS on this computer only: the live
// screen, working the Mac by hand, the mode, and the chats, also after a restart. The model, the hands helper and the
// phone are fakes made by this test. Run: npm test
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { createPairing, fileStore, redeem } from '../../src/phone/pairing.mjs';

if (process.platform !== 'darwin') { console.log('phone sidecar skipped: the phone works the Mac by hand only on a Mac'); process.exit(0); }
const SIDEKICK = fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url));
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-phone-e2e-')));
const root = path.join(home, 'data'), data = path.join(root, 'Jarvis', 'Data');
fs.mkdirSync(path.join(data, 'phone'), { recursive: true });
const settle = (ms) => new Promise((r) => { setTimeout(r, ms); });

// A model that answers "You said: …", or never ends when asked to wait.
const asked = [], pictures = [];
const model = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; });
  req.on('end', () => {
    if (req.method === 'GET') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ object: 'list', data: [{ id: 'fake-vl', object: 'model', context_length: 131072, max_model_len: 131072 }] })); }
    if (!req.url.endsWith('/chat/completions')) { res.statusCode = 404; return res.end('{}'); }
    const users = JSON.parse(body).messages.filter((m) => m.role === 'user').map((m) => (typeof m.content === 'string' ? m.content : m.content.map((p) => p.text ?? '').join(' ')));
    asked.push(users); pictures.push((body.match(/image_url/g) ?? []).length);
    const word = /\] ([^\n(]+)/.exec(users.at(-1))?.[1]?.trim() ?? '';
    const chunk = (delta, end = null) => res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'fake-vl', choices: [{ index: 0, delta, finish_reason: end }] })}\n\n`);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    chunk({ role: 'assistant', content: `You said: ${word}.` });
    if (/wait for me/.test(word)) return;
    chunk({}, 'stop'); res.end('data: [DONE]\n\n');
  });
});
await new Promise((r) => { model.listen(0, '127.0.0.1', r); });
const free = net.createServer(); await new Promise((r) => { free.listen(0, '127.0.0.1', r); });
const port = free.address().port; await new Promise((r) => { free.close(r); });

// The hands helper: its watch mode shows a screen of 1000 by 500, and it writes down what it was asked to do.
const hands = path.join(home, 'hands.mjs'), handsLog = path.join(home, 'hands.log');
fs.writeFileSync(handsLog, '');
fs.writeFileSync(hands, `import fs from 'node:fs'; const a = process.argv.slice(2);
if (a[0] === 'watch') { process.stdin.setEncoding('utf8'); process.stdin.on('data', (d) => { for (const l of d.trim().split('\\n')) console.log(JSON.stringify(l.startsWith('fresh') ? { jpg: Buffer.from('screen ' + l).toString('base64'), at: [0, 0, 1000, 500] } : { same: true })); }); process.stdin.on('end', () => process.exit(0)); }
else if (a[0] === 'act') { fs.appendFileSync(${JSON.stringify(handsLog)}, a[1] + '\\n'); console.log(JSON.stringify({ ok: true, window: { id: 1, app: 'Notes', title: '' }, done: ['did it'] })); }
else console.log(JSON.stringify({ ok: true, app: 'Notes', title: 'x' }));`);
const acted = () => fs.readFileSync(handsLog, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));

fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ mode: 'guide', voice: false, sound: false, onboarded: true, phoneEnabled: true, phoneTapClicks: true, replies: 'text' }));
const store = fileStore(path.join(data, 'phone', 'devices.json'), { readJson: (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }, writeJson: async (f, o) => fs.writeFileSync(f, JSON.stringify(o)) });
const { token } = await redeem(store, (await createPairing(store)).code, 'Test phone');

const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: root, JARVIS_HANDS: hands, JARVIS_PHONE_AT: `127.0.0.1:${port}` };
for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_AGENT$/.test(k)) delete env[k];
let err = '';
async function until(fn, what) { for (let i = 0; i < 400; i++) { const v = fn(); if (v) return v; await settle(40); } assert.fail(`timed out waiting for ${what}\n${err.slice(-1500)}`); }
/** Jarvis on the Mac: out is what it tells the shell. */
function start() {
  const child = spawn(process.execPath, [SIDEKICK], { env, stdio: ['pipe', 'pipe', 'pipe'] }), out = [];
  let buf = '';
  child.stderr.on('data', (d) => { err += d; });
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { out.push(JSON.parse(buf.slice(0, i))); } catch {} buf = buf.slice(i + 1); } });
  const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  return { child, out, send, end: async () => { child.stdin.end(); await Promise.race([new Promise((r) => { child.once('exit', r); }), settle(4000)]); child.kill('SIGKILL'); } };
}
async function phone() {
  for (let i = 0; i < 100; i++) {
    const ws = new WebSocket(`wss://127.0.0.1:${port}/ws?t=${encodeURIComponent(token)}`, { rejectUnauthorized: false }), got = [];
    ws.on('message', (d) => got.push(JSON.parse(String(d))));
    if (await new Promise((r) => { ws.once('open', () => r(true)); ws.once('error', () => r(false)); })) {
      await until(() => got.length, 'the first message');
      /** What came since the last call of this. */
      let from = 0;
      return { got, send: (m) => ws.send(JSON.stringify(m)), next: async (fn, what) => { const m = await until(() => got.slice(from).find(fn), what); from = got.indexOf(m) + 1; return m; }, close: () => ws.terminate() };
    }
    await settle(100);
  }
  return assert.fail(`the phone never got through\n${err.slice(-1500)}`);
}
const final = (text) => (m) => m.kind === 'agent' && m.final && m.text === text;
const words = (m) => m.items.map((i) => i.text);

let mac = start();
try {
  mac.send({ type: 'ui_ready' });
  mac.send({ type: 'panel_local_add', label: 'Fake', baseUrl: `http://127.0.0.1:${model.address().port}/v1`, images: true });
  await until(() => /fake-vl/.test(JSON.stringify(mac.out)), 'the fake model');
  let p = await phone();
  assert.equal(p.got[0].kind, 'history'); assert.equal(p.got[0].state.mode, 'guide'); assert.deepEqual(p.got[0].state.can.filter((c) => c !== 'hands'), ['chats', 'mode', 'voice', 'files', 'control']);

  // By hand: not in Guide; a stronger mode asks first, and that is answered on the phone.
  p.send({ type: 'view', on: true });
  assert.equal(Buffer.from((await p.next((m) => m.kind === 'frame', 'the screen')).jpeg, 'base64').toString(), 'screen fresh 1280');
  p.send({ type: 'tap', x: 0.5, y: 0.5 });
  await p.next((m) => m.kind === 'notice' && /Background or Drive/.test(m.text), 'being told about the mode');
  p.send({ type: 'mode', mode: 'background' });
  let q = await p.next((m) => m.kind === 'ask', 'the question');
  p.send({ type: 'answer', id: q.id, yes: false });
  assert.equal((await p.next((m) => m.kind === 'state', 'the mode staying')).state.mode, 'guide');
  p.send({ type: 'mode', mode: 'background' });
  q = await p.next((m) => m.kind === 'ask', 'the question again');
  p.send({ type: 'answer', id: q.id, yes: true });
  await p.next((m) => m.kind === 'state' && m.state.mode === 'background', 'the new mode');
  assert.equal(acted().length, 0);
  p.send({ type: 'tap', x: 0.5, y: 0.5 }); p.send({ type: 'type', text: 'my secret words' });
  await until(() => acted().length === 2, 'the click and the typing');
  assert.deepEqual(acted(), [
    { mode: 'background', hand: true, at: [500, 250], steps: [{ do: 'click_at', x: 500, y: 250, global: true, confirmed: true }] },
    { mode: 'background', hand: true, steps: [{ do: 'type', text: 'my secret words', confirmed: true }] },
  ]);
  p.send({ type: 'view', on: false });

  // A chat, a new one, and going on in the first: the model gets that one's history, and nothing of the other.
  p.send({ type: 'ask', text: 'first thing\n(in brackets)' });
  await p.next(final('You said: first thing.'), 'the first answer');
  p.send({ type: 'new' });
  assert.deepEqual((await p.next((m) => m.kind === 'chat' && m.now, 'an empty chat')).items, []);
  p.send({ type: 'ask', text: 'second thing' });
  await p.next(final('You said: second thing.'), 'the second answer');
  await settle(200);
  p.send({ type: 'chats' });
  const { items } = await p.next((m) => m.kind === 'chats', 'the list');
  assert.deepEqual(items.map((c) => [c.title, !!c.now]), [['second thing', true], ['first thing (in brackets)', false]]);
  p.send({ type: 'chat', id: items[1].id });
  assert.deepEqual(words(await p.next((m) => m.kind === 'chat', 'the first chat')), ['first thing\n(in brackets)', 'You said: first thing.']);
  p.send({ type: 'ask', text: 'and more', chat: items[1].id });
  assert.deepEqual(words(await p.next((m) => m.kind === 'chat' && m.now, 'the first chat being on')), ['first thing\n(in brackets)', 'You said: first thing.']);
  await p.next(final('You said: and more.'), 'the answer there');
  assert.ok(asked.at(-1).some((t) => t.includes('first thing')) && !asked.at(-1).some((t) => t.includes('second thing')), 'the model goes on in that chat');

  // While something is under way, going on in another chat waits; Stop ends it and what waits.
  p.send({ type: 'ask', text: 'wait for me' });
  await p.next((m) => m.kind === 'agent' && /You said: wait/.test(m.delta ?? ''), 'a long answer');
  const n = asked.length;
  p.send({ type: 'ask', text: 'never asked', chat: items[0].id });
  await p.next((m) => m.kind === 'notice' && /as soon as/.test(m.text), 'being told it waits');
  p.send({ type: 'quick', name: 'stop_talking' });
  await p.next((m) => m.kind === 'agent' && m.final, 'the end of it');
  await settle(400); assert.equal(asked.length, n, 'what waited is dropped');
  p.close();

  // After a restart the phone finds the chat it went on in.
  await mac.end(); mac = start(); mac.send({ type: 'ui_ready' });
  p = await phone();
  assert.deepEqual(words(p.got[0]).slice(0, 4), ['first thing\n(in brackets)', 'You said: first thing.', 'and more', 'You said: and more.']);

  // A file is kept in its own folder and the AI is told where; a photo goes to the AI itself. The chat shows only the user's words.
  const attach = (name, photo, body) => new Promise((resolve, reject) => { const r = https.request({ host: '127.0.0.1', port, path: `/api/attach?name=${encodeURIComponent(name)}&photo=${photo ? 1 : 0}`, method: 'POST', rejectUnauthorized: false, headers: { 'content-length': body.length, authorization: `Bearer ${token}` } }, (res) => { let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => resolve(JSON.parse(t).id)); }); r.on('error', reject); r.end(body); });
  p.send({ type: 'ask', text: 'keep this', attach: await attach('../notes.txt', false, Buffer.from('my notes')) });
  assert.equal((await p.next((m) => m.kind === 'you' && m.text === 'keep this', 'the question being shown')).file, '../notes.txt');
  await p.next(final('You said: keep this.'), 'the answer about the file');
  const kept = path.join(root, 'Jarvis', 'Files', 'From phone', 'notes.txt');
  assert.equal(fs.readFileSync(kept, 'utf8'), 'my notes'); assert.ok(asked.at(-1).at(-1).includes(kept), 'the AI knows where it is');
  const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
  p.send({ type: 'ask', text: 'what is it', attach: await attach('IMG.jpg', true, jpeg) });
  await p.next(final('You said: what is it.'), 'the answer about the photo');
  assert.match(asked.at(-1).at(-1), /a photo I sent from my phone/); assert.ok(pictures.at(-1) > 0, 'the AI gets the picture'); assert.deepEqual(fs.readdirSync(path.dirname(kept)), ['notes.txt'], 'and it is not kept');
  p.send({ type: 'chat', id: null });
  assert.deepEqual(words(await p.next((m) => m.kind === 'chat', 'the chat')).slice(-4), ['keep this', 'You said: keep this.', 'what is it', 'You said: what is it.']);

  // The voice: this phone reads it out itself while the Mac has none; then the Mac's voice comes here, and nothing of it to the Mac.
  assert.ok(p.got.some((m) => m.kind === 'speech' && m.own), 'told to use its own voice');
  mac.send({ type: 'ob_tts', provider: 'mac' }); mac.send({ type: 'ob_replies', mode: 'text' });
  await settle(600);
  p.send({ type: 'ask', text: 'say it aloud' });
  const sound = await p.next((m) => m.kind === 'speech' && m.pcm, 'the voice'); assert.ok(sound.rate > 8000);
  await p.next((m) => m.kind === 'speech' && m.id === sound.id && m.end, 'its end');
  assert.ok(!mac.out.some((m) => m.msg?.kind === 'speech' && m.msg.pcm), 'the Mac stays quiet');
  p.send({ type: 'voice', on: 'off' }); const before = p.got.length;
  p.send({ type: 'ask', text: 'quietly now' }); await p.next(final('You said: quietly now.'), 'a silent answer'); await settle(300);
  assert.ok(!p.got.slice(before).some((m) => m.kind === 'speech' && !m.stop) && !mac.out.some((m) => m.msg?.kind === 'speech' && m.msg.pcm));

  // Found by what was said, and deleted: an old one, the one of now while it is being answered, and all of them.
  const files = () => fs.readdirSync(path.join(data, 'sessions')).join(' ');
  p.send({ type: 'chats', q: 'SECOND thing' });
  assert.deepEqual((await p.next((m) => m.kind === 'chats', 'what was found')).items.map((c) => c.hit?.text), ['second thing']);
  assert.ok(files().includes(items[0].id) && files().includes(items[1].id));
  p.send({ type: 'forget', id: '../settings' }); await p.next((m) => m.kind === 'notice' && /isn't one of your chats/.test(m.text), 'a no');
  p.send({ type: 'forget', id: items[0].id });
  assert.deepEqual((await p.next((m) => m.kind === 'chats' && !m.items.some((c) => c.id === items[0].id), 'the list without it')).items.map((c) => c.id), [items[1].id]);
  assert.ok(!files().includes(items[0].id)); assert.ok(files().includes(items[1].id), 'the other one stays');
  p.send({ type: 'ask', text: 'wait for me' }); await p.next((m) => m.kind === 'agent' && /You said: wait/.test(m.delta ?? ''), 'a long answer');
  p.send({ type: 'forget', id: items[1].id });
  assert.deepEqual((await p.next((m) => m.kind === 'chat' && m.now, 'an empty chat')).items, []);
  await settle(500); assert.ok(!files().includes(items[1].id), 'the answer that was under way does not bring it back');
  p.send({ type: 'ask', text: 'a fresh start' }); await p.next(final('You said: a fresh start.'), 'going on after that');
  assert.ok(!asked.at(-1).some((t) => /first thing|wait for me/.test(t)), 'the AI has nothing of it either');
  p.send({ type: 'forget', all: true });
  assert.deepEqual((await p.next((m) => m.kind === 'chats' && !m.items.length, 'an empty list')).items, []);
  assert.ok(fs.existsSync(path.join(data, 'settings.json')) && fs.existsSync(kept), 'nothing else is touched');

  // Turned off from the phone only while macOS has the starter ready to undo that.
  assert.ok(mac.out.some((m) => m.type === 'phone_starter' && m.on === true), 'the shell is asked for the starter');
  p.send({ type: 'power', on: false });
  await p.next((m) => m.kind === 'notice' && /turn me off on your Mac/.test(m.text), 'being told why not');
  assert.ok(!mac.out.some((m) => m.type === 'quit'));
  mac.send({ type: 'phone_starter_status', supported: true, on: true, approval: false });
  await p.next((m) => m.kind === 'state' && m.state.can.includes('power'), 'the page being allowed to');
  p.send({ type: 'power', on: true }); p.send({ type: 'power', on: false });
  await until(() => mac.out.some((m) => m.type === 'quit'), 'Jarvis quitting');
  p.close();
  const logs = fs.readdirSync(path.join(data, 'logs')).map((f) => fs.readFileSync(path.join(data, 'logs', f), 'utf8')).join('');
  assert.ok(!logs.includes('my secret words') && !err.includes('my secret words'), 'what is typed from the phone is never written down');
} finally {
  await mac.end();
  model.closeAllConnections(); model.close();
  fs.rmSync(home, { recursive: true, force: true });
}
console.log('phone sidecar ok');
process.exit(0);
