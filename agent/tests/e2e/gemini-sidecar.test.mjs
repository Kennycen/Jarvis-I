// Classic with only Gemini, from end to end in the real sidekick.mjs with a temp HOME: its free limit per minute is hit
// in the middle, a tag says it is waiting, and the answer still comes. The Gemini service is a stand-in served by this
// test, and everything else is offline, so nothing leaves this computer. Run: npm test -- gemini-sidecar
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-gemini-')));
const data = path.join(home, 'data'), file = path.join(data, 'Jarvis', 'Data', 'settings.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ onboarded: true, setupVersion: 2, voice: false, sound: false, panelTour: true }));
let refusals = 0;
const asked = [];
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; });
  req.on('end', () => {
    if (!/GenerateContent/i.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"models":[]}'); }
    asked.push(req.url);
    if (/Say hello to me/.test(body) && refusals-- > 0) {
      res.writeHead(429, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details. Please retry in 403.48ms.', status: 'RESOURCE_EXHAUSTED', details: [{ violations: [{ quotaId: 'GenerateContentInputTokensPerModelPerMinute-FreeTier' }] }, { retryDelay: '2s' }] } }));
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(`data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Hello there.' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } })}\n\n`);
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
env.JARVIS_HANDS = path.join(home, 'hands.mjs'); // sees nothing, does nothing, has no saved keys
fs.writeFileSync(env.JARVIS_HANDS, `#!${process.execPath}\nconsole.log(JSON.stringify(process.argv[2]?.startsWith('secret-') ? { ok: true, value: null } : { ok: false, error: 'nothing here' }));`, { mode: 0o755 });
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
  refusals = 1; asked.length = 0;
  at = send({ type: 'panel_ask', text: 'Say hello to me please' });
  await next((m) => m.msg?.e?.type === 'done' || m.msg?.e?.type === 'error', 'the end', at);
  const events = out.slice(at).filter((m) => m.msg?.kind === 'agent').map((m) => m.msg.e);
  assert.deepEqual(events.filter((e) => e.type === 'error'), [], 'no "usage limit"');
  assert.match(events.filter((e) => e.type === 'text').map((e) => e.text).join(''), /Hello there\./);
  const tag = events.find((e) => e.type === 'tool'); assert.equal(tag.anim.label, 'waiting for'); assert.match(tag.anim.detail, /Gemini \(busy\)/);
  assert.ok(events.findIndex((e) => e.type === 'tool_end' && e.id === tag.id) < events.findIndex((e) => e.type === 'text'), 'and it goes away before the answer');
  assert.ok(asked.length >= 2);
  console.log('gemini sidecar tests: passed');
} finally {
  child.stdin.end(); child.kill(); server.close(); server.closeAllConnections?.();
  await new Promise((r) => (child.exitCode != null || child.signalCode ? r() : child.once('exit', r)));
  fs.rmSync(home, { recursive: true, force: true });
}
