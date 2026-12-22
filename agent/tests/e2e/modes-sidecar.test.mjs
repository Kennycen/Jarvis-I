// The modes and Esc twice in the real sidekick.mjs, spawned with a temp HOME: what the tray and panel are told, that
// Drive asks once before its first use, and that Esc twice answers an open question with no, ends a reply that is being
// written and drops what waits behind it. The model is a fake one served by this test. Run: npm test
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SIDEKICK = fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url));
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-modes-')));
const data = path.join(home, 'data'), file = path.join(data, 'Jarvis', 'Data', 'settings.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ mode: 'root', voice: false, sound: false })); // damaged: it must become Background

// A model server that starts a reply and never ends it. `asked`: every request, and whether the agent hung up on it.
const asked = [];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    if (req.method === 'GET') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ object: 'list', data: [{ id: 'fake-vl', object: 'model', context_length: 131072, max_model_len: 131072 }] })); }
    if (!req.url.endsWith('/chat/completions')) { res.statusCode = 404; return res.end('{}'); }
    const one = { body, closed: false };
    asked.push(one); res.on('close', () => { one.closed = true; });
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'fake-vl', choices: [{ index: 0, delta: { role: 'assistant', content: 'Working on it' }, finish_reason: null }] })}\n\n`);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

// A hands helper that writes down what it was asked and says it did it.
const hands = path.join(home, 'hands.mjs'), handsLog = path.join(home, 'hands.log');
fs.writeFileSync(handsLog, '');
fs.writeFileSync(hands, `import fs from 'node:fs'; const a = process.argv.slice(2);
if (a[0] === 'act') { fs.appendFileSync(${JSON.stringify(handsLog)}, a[1] + '\\n'); console.log(JSON.stringify({ ok: true, window: { id: 1, app: 'Notes', title: '' }, done: ['did it'] })); }
else console.log(JSON.stringify({ ok: true, app: 'Notes', title: 'x' }));`);
const acted = () => fs.readFileSync(handsLog, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));

const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: data };
for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_HANDS$|^JARVIS_AGENT$/.test(k)) delete env[k];
if (['darwin', 'win32'].includes(process.platform)) env.JARVIS_HANDS = hands;
const child = spawn(process.execPath, [SIDEKICK], { env, stdio: ['pipe', 'pipe', 'pipe'] });
const out = []; let buf = '', err = '';
child.stderr.on('data', (d) => { err += d; });
child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { out.push(JSON.parse(buf.slice(0, i))); } catch {} buf = buf.slice(i + 1); } });
const settle = (ms) => new Promise((r) => setTimeout(r, ms));
/** The first message from `from` on that fits; fails after 15 s. */
async function next(pred, what, from = 0) {
  for (let i = 0; i < 300; i++) { const m = out.slice(from).find(pred); if (m) return m; await settle(50); }
  assert.fail(`timed out waiting for ${what}\n${err.slice(-1500)}`);
}
const send = (m) => { const from = out.length; child.stdin.write(`${JSON.stringify(m)}\n`); return from; };
const flat = (items) => items.flatMap((i) => [i, ...(i.items ?? [])]);
const picked = (m) => flat(m.items).filter((i) => i.id?.startsWith('mode:') && i.checked).map((i) => i.id);
const isMenu = (m) => m.type === 'menu' && Array.isArray(m.items);
const isAsk = (m) => m.type === 'ui' && m.msg?.kind === 'ask', isCancel = (m) => m.type === 'ui' && m.msg?.kind === 'cancel_ask';
const saved = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };

try {
  send({ type: 'ui_ready' });
  assert.deepEqual(picked(await next(isMenu, 'the menu')), ['mode:background'], 'an unknown saved mode is Background');

  // A weaker mode needs no question.
  let at = send({ type: 'menu', id: 'mode:guide' });
  await next((m) => isMenu(m) && picked(m)[0] === 'mode:guide', 'Guide', at);
  assert.ok(!out.slice(at).some(isAsk));

  // Drive asks before its first use, with a countdown. Esc twice answers it with no.
  at = send({ type: 'menu', id: 'mode:drive' });
  let q = (await next(isAsk, "Drive's question", at)).msg;
  assert.match(q.placeholder, /real mouse and keyboard/); assert.equal(q.seconds, 45);
  at = send({ type: 'stop_all' });
  assert.equal((await next(isCancel, 'the question going away', at)).msg.id, q.id);
  assert.deepEqual(picked(await next(isMenu, 'the menu', at)), ['mode:guide'], 'still in Guide');
  assert.notEqual(saved().driveOk, true);

  // Allowed: it's saved, and not asked again.
  at = send({ type: 'menu', id: 'mode:drive' });
  q = (await next(isAsk, 'the question again', at)).msg;
  at = send({ type: 'answer', id: q.id, text: 'yes' });
  await next((m) => isMenu(m) && picked(m)[0] === 'mode:drive', 'Drive', at);
  at = send({ type: 'menu', id: 'mode:background' });
  await next((m) => isMenu(m) && picked(m)[0] === 'mode:background', 'Background', at);
  at = send({ type: 'menu', id: 'mode:drive' });
  await next((m) => isMenu(m) && picked(m)[0] === 'mode:drive', 'Drive again', at);
  assert.ok(!out.slice(at).some(isAsk), 'one yes is enough for Drive');
  for (let i = 0; i < 60 && saved().mode !== 'drive'; i++) await settle(50);
  assert.equal(saved().mode, 'drive'); assert.equal(saved().driveOk, true);

  // A mode that doesn't exist changes nothing, and Esc twice with nothing going on says nothing.
  await settle(200);
  at = send({ type: 'menu', id: 'mode:root' }); send({ type: 'stop_all' });
  await settle(400);
  assert.equal(saved().mode, 'drive');
  assert.ok(!out.slice(at).some((m) => m.type === 'ui' && m.msg?.kind === 'agent' && /Stopped/.test(JSON.stringify(m))), 'quiet when there was nothing to stop');

  // Esc twice in the middle of a reply: the request to the model ends, and the message behind it is never sent.
  at = send({ type: 'panel_local_add', label: 'Fake', baseUrl: `http://127.0.0.1:${server.address().port}/v1`, images: true });
  await next((m) => /fake-vl/.test(JSON.stringify(m)), 'the fake model in the menu', at);
  send({ type: 'panel_ask', text: 'Write something very long' });
  const first = () => asked.find((a) => a.body.includes('Write something very long'));
  for (let i = 0; i < 300 && !first(); i++) await settle(50);
  assert.ok(first(), `the model was asked\n${JSON.stringify(out.slice(at)).slice(-1500)}\n${err.slice(-800)}`);
  assert.equal(first().closed, false);
  at = send({ type: 'panel_ask', text: 'And then the second thing' }); send({ type: 'stop_all' });
  await next((m) => /Stopped everything\./.test(JSON.stringify(m)), 'being told it stopped', at);
  for (let i = 0; i < 60 && !first().closed; i++) await settle(50);
  assert.ok(first().closed, 'the reply is cut off');
  await settle(500);
  assert.ok(!asked.some((a) => a.body.includes('the second thing')), 'what was waiting is dropped');

  // An instant command never reaches the model, follows the mode, and starts before the talk keys are let go.
  if (env.JARVIS_HANDS) {
    const before = asked.length;
    at = send({ type: 'panel_ask', text: 'Scroll down.' });
    await next((m) => /Scrolled down\./.test(JSON.stringify(m)), 'the instant scroll', at);
    assert.deepEqual(acted().at(-1), { steps: [{ do: 'scroll', direction: 'down', amount: 3 }], quick: true, mode: 'drive' });
    at = send({ type: 'voice_state', state: 'listening' }); send({ type: 'voice_partial', text: 'next' }); send({ type: 'voice_partial', text: 'next tab' });
    for (let i = 0; i < 60 && acted().length < 2; i++) await settle(50);
    assert.equal(acted().length, 2, 'done while they still hold the keys');
    send({ type: 'voice', text: 'Next tab.', ms: 120 }); send({ type: 'voice_state', state: 'idle' });
    await next((m) => /Next tab\./.test(JSON.stringify(m)), 'the early tab', at);
    await settle(300);
    assert.equal(acted().length, 2, 'and not again when they let go');
    assert.equal(asked.length, before, 'the model never heard of it');
    const day = fs.readdirSync(path.join(data, 'Jarvis', 'Data', 'logs')).map((f) => fs.readFileSync(path.join(data, 'Jarvis', 'Data', 'logs', f), 'utf8')).join('');
    assert.match(day, / timing \{"kind":"instant"/);
    // The model's next message says what was done, so "do that again" means something to it.
    send({ type: 'panel_ask', text: 'Tell me a story' });
    for (let i = 0; i < 200 && asked.length === before; i++) await settle(50);
    assert.match(asked.at(-1).body, /Already done for them[^)]*Scrolled down\. Next tab\./);
    send({ type: 'stop_all' });
  }
} finally {
  child.stdin.end(); child.kill();
  await new Promise((r) => (child.exitCode != null || child.signalCode ? r() : child.once('exit', r)));
  server.closeAllConnections(); server.close();
  fs.rmSync(home, { recursive: true, force: true });
}
console.log('modes sidecar tests: passed');
