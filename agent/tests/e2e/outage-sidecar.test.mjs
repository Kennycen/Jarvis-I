// Out of credit, from end to end in the real sidekick.mjs, spawned with a temp HOME and no backup models: the bubble
// says which service it is and what to do, the panel keeps saying so, and it goes away once a reply works. The AI
// service is a stand-in served by this test, and secure connections are off, so nothing leaves this computer. Run: npm test
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SIDEKICK = fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url));
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-outage-')));
const data = path.join(home, 'data'), file = path.join(data, 'Jarvis', 'Data', 'settings.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ onboarded: true, voice: false, sound: false }));
let how = 'broke';
const server = http.createServer((req, res) => {
  req.resume();
  req.on('end', () => {
    if (!req.url.startsWith('/v1/messages')) { res.statusCode = 404; return res.end('{}'); }
    if (how === 'broke') {
      res.writeHead(400, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing.' } }));
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const e of [{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hello.' } }, { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } }, { type: 'message_stop' }]) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    res.end();
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// No way out of this computer from the app under test: every secure connection fails before it is made.
const offline = path.join(home, 'offline.mjs');
fs.writeFileSync(offline, `import tls from 'node:tls'; import { syncBuiltinESMExports } from 'node:module';
tls.connect = () => { throw new Error('this test has no network'); }; syncBuiltinESMExports();`);

const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: data, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}` };
for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_HANDS$|^JARVIS_AGENT$/.test(k)) delete env[k];
const child = spawn(process.execPath, ['--import', pathToFileURL(offline).href, SIDEKICK], { env, stdio: ['pipe', 'pipe', 'pipe'] });
const out = []; let buf = '', err = '';
child.stderr.on('data', (d) => { err += d; });
child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { out.push(JSON.parse(buf.slice(0, i))); } catch {} buf = buf.slice(i + 1); } });
const settle = (ms) => new Promise((r) => setTimeout(r, ms));
async function next(pred, what, from = 0) {
  for (let i = 0; i < 300; i++) { const m = out.slice(from).find(pred); if (m) return m; await settle(50); }
  assert.fail(`timed out waiting for ${what}\n${JSON.stringify(out.slice(from)).slice(-1200)}\n${err.slice(-1500)}`);
}
const send = (m) => { const from = out.length; child.stdin.write(`${JSON.stringify(m)}\n`); return from; };
const state = (m) => (m.type === 'panel' && m.msg?.kind === 'state' ? m.msg.state ?? m.msg : null);

try {
  send({ type: 'ui_ready' }); send({ type: 'panel_open' });
  let at = send({ type: 'panel_key', provider: 'anthropic', key: 'sk-ant-FAKE-0123456789abcdef' });
  await next((m) => state(m)?.status?.state === 'ready', 'the account', at);

  at = send({ type: 'panel_ask', text: 'Say hello to me please' });
  const bubble = (await next((m) => m.type === 'ui' && m.msg?.e?.type === 'error', 'the bubble', at)).msg.e.message;
  assert.match(bubble, /^Claude is out of credit\. Add credit to that account, or pick another model on the AI models page/);
  const stuck = state(await next((m) => state(m)?.status?.state === 'stuck', 'the panel saying so', at));
  assert.equal(stuck.status.text, 'Claude is out of credit');
  assert.deepEqual(stuck.outages.map((o) => [o.id, o.use, o.kind, o.title]), [['anthropic', 'answers', 'credit', 'Claude is out of credit.']]);
  assert.equal(stuck.model.provider, 'anthropic', 'the model they picked is still the one picked');

  // Topped up: the next reply works, and the notice goes.
  how = 'works';
  at = send({ type: 'panel_ask', text: 'Say hello to me again' });
  const fine = state(await next((m) => state(m)?.outages?.length === 0, 'the notice going away', at));
  assert.deepEqual(fine.outages, []);
  await next((m) => state(m)?.status?.state === 'ready', 'Ready again', at);

  // A second AI connected: a card asks which one answers. Keeping the first, or answering nothing, changes nothing.
  const asked = (from) => next((m) => m.type === 'ui' && m.msg?.kind === 'ask' && /still answers/.test(m.msg.placeholder), 'the question', from);
  at = send({ type: 'panel_key', provider: 'openai', key: 'sk-FAKE-openai-0123456789' });
  let card = (await asked(at)).msg;
  assert.match(card.placeholder, /^OpenAI is connected, but Claude still answers you\. Use OpenAI from now on\?$/);
  assert.deepEqual(card.choices, ['Use OpenAI', 'Keep Claude']);
  at = send({ type: 'answer', id: card.id, text: null });
  send({ type: 'panel_open' });
  assert.equal(state(await next((m) => state(m), 'the panel', at)).model.provider, 'anthropic', 'kept');
  // The same key again isn't a new AI: nothing is asked.
  at = send({ type: 'panel_key', provider: 'openai', key: 'sk-FAKE-openai-9876543210' });
  await next((m) => m.type === 'panel' && m.msg?.kind === 'note' && /OpenAI is connected/.test(m.msg.text), 'the key saved', at);
  await settle(200);
  assert.ok(!out.slice(at).some((m) => m.msg?.kind === 'ask'), 'not asked twice');
  // Another one, and yes this time (what a click on the first button sends).
  at = send({ type: 'panel_key', provider: 'gemini', key: 'AIza-FAKE-gemini-0123456789' });
  card = (await asked(at)).msg;
  assert.deepEqual(card.choices, ['Use Gemini', 'Keep Claude']);
  at = send({ type: 'answer', id: card.id, text: 'yes' });
  await next((m) => state(m)?.model?.provider === 'gemini', 'the switch', at);

  const log = fs.readdirSync(path.join(data, 'Jarvis', 'Data', 'logs')).map((f) => fs.readFileSync(path.join(data, 'Jarvis', 'Data', 'logs', f), 'utf8')).join('');
  assert.match(log, / outage \{"service":"anthropic","use":"answers","kind":"credit","resets":null\}/);
  console.log('outage sidecar tests: passed');
} finally {
  child.stdin.end(); child.kill(); server.close();
  await new Promise((r) => (child.exitCode != null || child.signalCode ? r() : child.once('exit', r)));
  fs.rmSync(home, { recursive: true, force: true });
}
