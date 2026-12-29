// Calls and the chat know about each other, from end to end in the real sidekick.mjs with a temp HOME: a typed message
// reaches the next call, the call's summary reaches the next typed message and the panel, and the switch and New
// conversation stop both. The chat AI is a stand-in served by this test, the call's socket a fake one loaded into the
// app, and secure connections are off, so nothing leaves this computer. Run: npm test -- talk-sidecar
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SIDEKICK = fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url));
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-talk-')));
const data = path.join(home, 'data'), file = path.join(data, 'Jarvis', 'Data', 'settings.json'), told = path.join(home, 'told.jsonl');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ onboarded: true, voice: false, sound: false, voiceMode: 'live', liveProvider: 'openai', panelTour: true }));
fs.writeFileSync(told, '');
const asked = []; // what the chat AI was sent
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; });
  req.on('end', async () => {
    if (!req.url.startsWith('/v1/messages')) { res.statusCode = 404; return res.end('{}'); }
    asked.push(body);
    if (/pick out what to remember/.test(body)) await new Promise((ok) => { setTimeout(ok, 400); });
    const text = /pick out what to remember/.test(body) ? JSON.stringify({ summary: 'The user asked for a table at Luigi for tonight. Still open: how many people.', facts: [] }) : 'Hotel Artemide looks good.';
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const e of [{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }, { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } }, { type: 'message_stop' }]) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    res.end();
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// In the app under test: no secure connection is made, and a call's socket answers by itself and says one sentence.
const preload = path.join(home, 'preload.mjs');
fs.writeFileSync(preload, `import tls from 'node:tls'; import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
tls.connect = () => { throw new Error('this test has no network'); }; syncBuiltinESMExports();
globalThis.WebSocket = class {
  constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 1; this.onopen?.({}); this.say({ type: 'session.created' }); }, 5); }
  say(m) { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(m) }); }
  send(s) {
    const m = JSON.parse(s);
    if (m.type !== 'session.update') return;
    fs.appendFileSync(${JSON.stringify(told)}, JSON.stringify(m.session.instructions) + '\\n');
    setTimeout(() => {
      this.say({ type: 'session.updated' });
      this.say({ type: 'input_audio_buffer.committed', item_id: 'i1' });
      this.say({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'i1', transcript: 'Please book a table at Luigi for tonight.' });
    }, 5);
  }
  close() { this.readyState = 3; }
};`);

const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: data, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}` };
for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_HANDS$|^JARVIS_AGENT$/.test(k)) delete env[k];
// A hands helper that sees nothing, does nothing and has no saved keys: the real screen and keychain are never used.
env.JARVIS_HANDS = path.join(home, 'hands.mjs');
fs.writeFileSync(env.JARVIS_HANDS, `#!${process.execPath}\nconsole.log(JSON.stringify(process.argv[2]?.startsWith('secret-') ? { ok: true, value: null } : { ok: false, error: 'nothing here' }));`, { mode: 0o755 });
const child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, SIDEKICK], { env, stdio: ['pipe', 'pipe', 'pipe'] });
const out = []; let buf = '', err = '';
child.stderr.on('data', (d) => { err += d; });
child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { out.push(JSON.parse(buf.slice(0, i))); } catch {} buf = buf.slice(i + 1); } });
const settle = (ms) => new Promise((r) => setTimeout(r, ms));
async function next(pred, what, from = 0) {
  for (let i = 0; i < 200; i++) { const m = out.slice(from).find(pred); if (m) return m; await settle(50); }
  assert.fail(`timed out waiting for ${what}\n${JSON.stringify(out.slice(from)).slice(-1500)}\n${err.slice(-1500)}`);
}
const send = (m) => { const from = out.length; child.stdin.write(`${JSON.stringify(m)}\n`); return from; };
const state = (m) => (m.type === 'panel' && m.msg?.kind === 'state' ? m.msg.state ?? m.msg : null);
const type = async (text) => { const at = send({ type: 'panel_ask', text }); await next((m) => m.type === 'ui' && m.msg?.e?.type === 'done', `the reply to "${text}"`, at); };
const calls = () => fs.readFileSync(told, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
async function call() {
  const n = calls().length, at = send({ type: 'live_toggle' });
  await next((m) => m.type === 'ui' && m.msg?.kind === 'live' && /Luigi/.test(m.msg.heard ?? ''), 'the call hearing them', at);
  assert.equal(calls().length, n + 1);
  await settle(100);
  assert.ok(!out.slice(at).some((m) => m.msg?.kind === 'live' && m.msg.state === 'closed'), 'still in the call');
  send({ type: 'live_toggle' });
  await next((m) => m.type === 'ui' && m.msg?.kind === 'live' && m.msg.state === 'closed', 'hanging up', at);
  return { at, prompt: calls().at(-1) };
}
const SUMMARY = /table at Luigi for tonight\. Still open/;

try {
  send({ type: 'ui_ready' }); send({ type: 'panel_open' });
  let at = send({ type: 'panel_key', provider: 'anthropic', key: 'sk-ant-FAKE-0123456789abcdef' });
  assert.equal(state(await next((m) => state(m)?.status?.state === 'ready', 'the account', at)).shareTalk, true, 'on by default');
  at = send({ type: 'panel_key', provider: 'openai', key: 'sk-FAKE-openai-0123456789' });
  await next((m) => m.msg?.kind === 'note' && /OpenAI is connected/.test(m.msg.text), 'the key for calls', at);

  await type('Find me a hotel in Rome please');
  const one = await call();
  assert.match(one.prompt, /Find me a hotel in Rome please/, 'the call knows what they typed');
  assert.match(one.prompt, /Hotel Artemide looks good/);
  assert.match(one.prompt, new RegExp(`Now, as this connects: [^\\n]*${new Date().getFullYear()}`), 'the call knows what day it is');
  assert.match(one.prompt, /send_message \(only Messages and WhatsApp/, 'the messaging tool is not the only way to message');
  assert.match(one.prompt, /Never say you can't use a site or an app before you tried/, 'a call tries first');
  await type('How many people did I say?'); // straight after hanging up: it waits for the summary being made
  assert.match(asked.at(-1), SUMMARY, 'the chat knows about the call');
  const shown = state(await next((m) => state(m)?.callNotes?.length === 1, 'the summary in the panel', one.at));
  assert.match(shown.callNotes[0].text, SUMMARY);
  assert.match((await call()).prompt, SUMMARY, 'and so does the next call');
  await next((m) => state(m)?.callNotes?.length === 2, 'the second summary');

  // New conversation: a clean start on both sides.
  at = send({ type: 'menu', id: 'new' });
  await next((m) => state(m)?.callNotes?.length === 0, 'a clean start', at);
  const two = await call();
  assert.doesNotMatch(two.prompt, /hotel in Rome|table at Luigi/);
  await next((m) => state(m)?.callNotes?.length === 1, 'its summary', two.at);

  // Switched off: what was kept goes, nothing crosses over, and the pass after a call asks for no summary.
  at = send({ type: 'menu', id: 'sharetalk' });
  const off = state(await next((m) => state(m)?.shareTalk === false, 'the switch', at));
  assert.deepEqual(off.callNotes, []);
  await type('What is the capital of France?');
  assert.doesNotMatch(asked.at(-1), SUMMARY);
  const n = asked.length, three = await call();
  assert.doesNotMatch(three.prompt, /capital of France/);
  for (let i = 0; i < 100 && asked.length === n; i++) await settle(50);
  assert.match(asked.at(-1), /pick out what to remember/); assert.doesNotMatch(asked.at(-1), /summary: /);
  console.log('talk sidecar tests: passed');
} finally {
  child.stdin.end(); child.kill(); server.close();
  await new Promise((r) => (child.exitCode != null || child.signalCode ? r() : child.once('exit', r)));
  fs.rmSync(home, { recursive: true, force: true });
}
