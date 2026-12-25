// "Done." isn't left alone when the last click changed nothing: a chat with a stand-in Gemini and a stand-in hands helper, in
// the real sidekick.mjs with a temp HOME. The AI that took a picture in between is believed. Nothing leaves this
// computer. Run: npm test -- doubt-sidecar
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DOUBT_LINE } from '../../src/core/donecheck.mjs';

const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-doubt-')));
const data = path.join(home, 'data'), file = path.join(data, 'Jarvis', 'Data', 'settings.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ onboarded: true, setupVersion: 2, voice: false, sound: false, panelTour: true, mode: 'background' }));
const reply = (parts) => `data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } })}\n\n`;
const call = (name, args) => [{ functionCall: { name, args } }];
const click = call('act_in_app', { target: 'TextEdit', steps: [{ do: 'click_text', text: 'Next' }] }), look = call('take_screenshot', { target: 'front' }), done = [{ text: 'Done.' }];
const PLAYS = { 'Press Next for me': [click, done], 'Press Next and have a look': [click, look, done] };
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; });
  req.on('end', () => {
    if (!/GenerateContent/i.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"models":[]}'); }
    // Which request it is, and how many of its tools have answered.
    const contents = JSON.parse(body).contents ?? (JSON.parse(body).request?.contents ?? []);
    const from = contents.findLastIndex((c) => c.parts?.some((p) => Object.keys(PLAYS).some((k) => p.text?.includes(k))));
    const play = from < 0 ? [done] : PLAYS[Object.keys(PLAYS).find((k) => contents[from].parts.some((p) => p.text?.includes(k)))];
    const answered = contents.slice(from + 1).flatMap((c) => c.parts ?? []).filter((p) => p.functionResponse).length;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(reply(play[Math.min(answered, play.length - 1)]));
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// In the app under test: what goes to Gemini goes to the stand-in, and no secure connection is ever made.
const preload = path.join(home, 'preload.mjs');
fs.writeFileSync(preload, `import tls from 'node:tls'; import { syncBuiltinESMExports } from 'node:module';
tls.connect = () => { throw new Error('this test has no network'); }; syncBuiltinESMExports();
import { providerRegistry } from ${JSON.stringify(import.meta.resolve('@kenkaiiii/gg-ai'))};
const gemini = providerRegistry.get('gemini');
providerRegistry.register('gemini', { ...gemini, stream: (o) => gemini.stream({ ...o, baseUrl: 'http://127.0.0.1:${server.address().port}' }) });`);
const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: data };
for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_HANDS$|^JARVIS_AGENT$/.test(k)) delete env[k];
env.JARVIS_HANDS = path.join(home, 'hands.mjs'); // every click works and changes nothing
fs.writeFileSync(env.JARVIS_HANDS, `#!${process.execPath}
import fs from 'node:fs'; const a = process.argv.slice(2), window = { id: 7, app: 'TextEdit', title: 'x', bounds: [0, 0, 800, 600] };
const say = (o) => { console.log(JSON.stringify(o)); process.exit(0); };
if (a[0]?.startsWith('secret-')) say({ ok: true, value: null });
if (a[0] === 'act') say({ ok: true, done: ['clicked "Next"'], window, controls: [], texts: ['Hello'], changed: false });
if (a[0] === 'capture') { fs.writeFileSync(a[1], 'x'); say({ ok: true, file: a[1], window, pixels: [800, 600] }); }
say({ ok: false, error: 'nothing here' });`, { mode: 0o755 });
const child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url))], { env, stdio: ['pipe', 'pipe', 'pipe'] });
const out = []; let buf = '', err = '';
child.stderr.on('data', (d) => { err += d; });
child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { out.push(JSON.parse(buf.slice(0, i))); } catch {} buf = buf.slice(i + 1); } });
const settle = (ms) => new Promise((r) => { setTimeout(r, ms); });
async function next(pred, what, from = 0) {
  for (let i = 0; i < 300; i++) { const m = out.slice(from).find(pred); if (m) return m; await settle(50); }
  assert.fail(`timed out waiting for ${what}\n${JSON.stringify(out.slice(from)).slice(-1200)}\n${err.slice(-1500)}`);
}
const send = (m) => { const from = out.length; child.stdin.write(`${JSON.stringify(m)}\n`); return from; };
const state = (m) => (m.type === 'panel' && m.msg?.kind === 'state' ? m.msg.state ?? m.msg : null);

try {
  send({ type: 'ui_ready' }); send({ type: 'panel_open' });
  let at = send({ type: 'panel_key', provider: 'gemini', key: 'AIzaFAKE-0123456789abcdefghijklmnopqrstu' });
  await next((m) => state(m)?.status?.state === 'ready' && state(m)?.model?.provider === 'gemini', 'the account', at);
  for (const [text, doubted] of [['Press Next for me', true], ['Press Next and have a look', false]]) {
    at = send({ type: 'panel_ask', text });
    await next((m) => m.msg?.e?.type === 'done' || m.msg?.e?.type === 'error', 'the end', at);
    const events = out.slice(at).filter((m) => m.msg?.kind === 'agent').map((m) => m.msg.e);
    assert.deepEqual(events.filter((e) => e.type === 'error'), []);
    const said = events.filter((e) => e.type === 'text').map((e) => e.text).join('');
    assert.equal(said.trim(), doubted ? `Done. ${DOUBT_LINE}` : 'Done.', text);
  }
  const log = fs.readdirSync(data, { recursive: true }).map(String).filter((f) => /\.(jsonl|log)$/.test(f)).map((f) => fs.readFileSync(path.join(data, f), 'utf8')).join('\n');
  assert.equal(log.match(/ unconfirmed \{"turn":\d+,"why":"still"\}/g)?.length, 1);
  console.log('doubt sidecar tests: passed');
} finally {
  child.stdin.end(); child.kill(); server.close(); server.closeAllConnections?.();
  await new Promise((r) => (child.exitCode != null || child.signalCode ? r() : child.once('exit', r)));
  fs.rmSync(home, { recursive: true, force: true });
}
