// A Live call hands a longer task to its worker, from end to end in the real sidekick.mjs with a temp HOME: two clicks
// are the call's own, the third is stopped, the worker starts on the chat's model with their words from the call, what
// was done and what a form needs, and its news comes back into the call. The call's socket, the chat AI's model
// (fakeagent.mjs) and the hands helper are stand-ins, and secure connections are off, so nothing leaves this computer.
// Run: npm test -- handover-sidecar
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-handover-')));
const data = path.join(home, 'data'), store = path.join(data, 'Jarvis', 'Data'), told = path.join(home, 'told.jsonl'), hands = path.join(home, 'hands.jsonl'), worker = path.join(home, 'worker.jsonl');
fs.mkdirSync(store, { recursive: true });
fs.writeFileSync(path.join(store, 'settings.json'), JSON.stringify({ onboarded: true, setupVersion: 2, voice: false, sound: false, voiceMode: 'live', liveProvider: 'openai', panelTour: true, mode: 'background' }));
for (const f of [told, hands, worker]) fs.writeFileSync(f, '');
const lines = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

// The call: it hears one request, then asks for what `script` says, one tool at a time, each after the answer to the last,
// and then its turn is over.
const click = (text) => ['act_in_app', { target: 'Outlook', steps: [{ do: 'click_text', text }] }];
const script = [click('New mail'), click('To'), click('Subject'), ['send_agent', { type: 'operator', title: 'Mail Anna', brief: 'In Outlook, finish the mail to Anna and leave it as a draft.' }]];
const preload = path.join(home, 'preload.mjs');
fs.writeFileSync(preload, `import tls from 'node:tls'; import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
tls.connect = () => { throw new Error('this test has no network'); }; syncBuiltinESMExports();
const script = ${JSON.stringify(script)};
globalThis.WebSocket = class {
  constructor() { this.readyState = 0; this.n = 0; setTimeout(() => { this.readyState = 1; this.onopen?.({}); this.say({ type: 'session.created' }); }, 5); }
  say(m) { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(m) }); }
  tool() {
    const s = script[this.n], id = 'r' + this.n++;
    this.say({ type: 'response.created', response: { id } });
    if (!s) return this.say({ type: 'response.done', response: { id, status: 'completed', output: [] } }); // its turn is over
    this.say({ type: 'response.done', response: { id, status: 'completed', output: [{ type: 'function_call', call_id: 'c' + id, name: s[0], arguments: JSON.stringify(s[1]) }] } });
  }
  send(t) {
    const m = JSON.parse(t);
    if (m.type === 'input_audio_buffer.append') return;
    fs.appendFileSync(${JSON.stringify(told)}, t + '\\n');
    if (m.type === 'session.update') setTimeout(() => {
      this.say({ type: 'session.updated' });
      this.say({ type: 'input_audio_buffer.committed', item_id: 'i1' });
      this.say({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'i1', transcript: 'Mail Anna that Friday works for me.' });
      this.tool();
    }, 5);
    if (m.type === 'conversation.item.create' && m.item?.type === 'function_call_output') setTimeout(() => this.tool(), 5);
  }
  close() { this.readyState = 3; }
};`);
const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: data, ANTHROPIC_BASE_URL: 'http://127.0.0.1:9', JARVIS_FAKE_AGENT: at('../agents/fakeagent.mjs'), FAKE_LOG: worker };
for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_AGENT$/.test(k)) delete env[k];
env.JARVIS_HANDS = path.join(home, 'hands.mjs');
fs.writeFileSync(env.JARVIS_HANDS, `#!${process.execPath}
const fs = require('node:fs'), a = process.argv.slice(2), win = { id: 7, app: 'Outlook', title: 'Mail', bounds: [0, 0, 800, 600] };
fs.appendFileSync(${JSON.stringify(hands)}, JSON.stringify(a) + '\\n');
let o = { ok: true, window: win };
if (a[0]?.startsWith('secret-')) o = { ok: true, value: null };
if (a[0] === 'act') o = { ok: true, done: JSON.parse(a[1]).steps.map((s) => s.do), window: win, controls: [{ role: 'button', label: 'New mail' }], texts: [] };
if (a[0] === 'capture') { fs.writeFileSync(a[1], 'x'); o = { ok: true, file: a[1], window: win, pixels: [800, 600] }; }
console.log(JSON.stringify(o));`, { mode: 0o755 });
fs.renameSync(env.JARVIS_HANDS, env.JARVIS_HANDS = path.join(home, 'hands.cjs'));

const child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, at('../../src/sidekick.mjs')], { env, stdio: ['pipe', 'pipe', 'pipe'] });
const out = []; let buf = '', err = '';
child.stderr.on('data', (d) => { err += d; });
child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { out.push(JSON.parse(buf.slice(0, i))); } catch {} buf = buf.slice(i + 1); } });
const settle = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(ok, what) {
  for (let i = 0; i < 400; i++) { const v = ok(); if (v) return v; await settle(50); }
  assert.fail(`timed out waiting for ${what}\n${JSON.stringify(lines(told).slice(1)).slice(-2500)}\n${err.slice(-1500)}`);
}
const send = (m) => { const from = out.length; child.stdin.write(`${JSON.stringify(m)}\n`); return from; };
const next = (pred, what, from = 0) => until(() => out.slice(from).find(pred), what);
const state = (m) => (m.type === 'panel' && m.msg?.kind === 'state' ? m.msg.state ?? m.msg : null);
const answers = () => lines(told).filter((m) => m.item?.type === 'function_call_output').map((m) => JSON.parse(m.item.output));

try {
  send({ type: 'ui_ready' }); send({ type: 'panel_open' });
  let from = send({ type: 'panel_key', provider: 'anthropic', key: 'sk-ant-FAKE-0123456789abcdef' });
  await next((m) => state(m)?.status?.state === 'ready', 'the account', from);
  from = send({ type: 'panel_key', provider: 'openai', key: 'sk-FAKE-openai-0123456789' });
  await next((m) => m.msg?.kind === 'note' && /OpenAI is connected/.test(m.msg.text), 'the key for calls', from);
  assert.equal(state(await next((m) => /OpenAI/.test(state(m)?.whoDoes?.line), 'who does what', from)).whoDoes.line, 'OpenAI and Claude share the work.');

  send({ type: 'live_toggle' });
  await until(() => answers().length >= 4, 'the four tools');
  const [one, two, three, four] = answers();
  assert.ok(one.output && two.output, JSON.stringify([one, two]));
  assert.match(three.error, /Nothing was done.*Claude does the rest.*send_agent with type operator/);
  const clicked = () => lines(hands).filter((a) => a[0] === 'act').flatMap((a) => JSON.parse(a[1]).steps.map((s) => s.text)).filter(Boolean);
  assert.ok(!clicked().includes('Subject'), 'the third click never reached the screen');
  assert.match(four.output, /^Started a\w+ "Mail Anna" \(operator/);
  assert.match(lines(told)[0].session.instructions, /Anything longer goes to your operator \(Claude\)/);

  const first = await until(() => lines(worker)[0], 'the worker');
  assert.match(first.prompt, /“Mail Anna that Friday works for me\.”/, 'their words in this call');
  assert.match(first.prompt, /leave it as a draft\./); assert.match(first.prompt, /Already done in the call[^\n]*\n- Outlook: clicked "New mail"\n- Outlook: clicked "To"/);
  await until(() => lines(worker).some((l) => l.name === 'finish'), 'the worker finishing');
  await until(() => lines(told).some((m) => /news from your background agents/.test(JSON.stringify(m.item ?? ''))), 'its news in the call');
  // One AI for everything: the same clicks, and the call does them all itself.
  send({ type: 'live_toggle' }); await next((m) => m.msg?.kind === 'live' && m.msg.state === 'closed', 'hanging up');
  from = send({ type: 'menu', id: 'model:openai:gpt-6.1-terra' });
  assert.equal(state(await next((m) => state(m)?.model?.provider === 'openai', 'the other model', from)).whoDoes.line, 'OpenAI does it all.');
  const before = answers().length, sessions = lines(told).filter((m) => m.type === 'session.update').length;
  send({ type: 'live_toggle' });
  await until(() => answers().length >= before + 3, 'the clicks of the second call');
  assert.ok(answers().slice(before, before + 3).every((a) => a.output), JSON.stringify(answers().slice(before)));
  assert.ok(clicked().includes('Subject'), 'the third click too');
  const rules = lines(told).filter((m) => m.type === 'session.update')[sessions].session.instructions;
  assert.match(rules, /Longer tasks are yours too/); assert.doesNotMatch(rules, /goes to your operator/);
  console.log('handover sidecar tests: passed');
} finally {
  child.stdin.end(); child.kill();
  await new Promise((r) => (child.exitCode != null || child.signalCode ? r() : child.once('exit', r)));
  fs.rmSync(home, { recursive: true, force: true });
}
