// One voice for calls and for what they type, in the real sidekick.mjs with a temp HOME: a change to the call's voice
// moves both, another voice for typed messages leaves the call's alone, and Classic is never touched. The keys are
// stand-ins and secure connections are off, so nothing leaves this computer. Run: npm test -- voice-sidecar
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SIDEKICK = fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url));
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-voice-')));
const data = path.join(home, 'data'), file = path.join(data, 'Jarvis', 'Data', 'settings.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ onboarded: true, voice: false, sound: false, voiceMode: 'live', liveProvider: 'gemini', tts: 'gemini', replies: 'text', geminiKeySaved: true, openaiKeySaved: true, panelTour: true }));
const preload = path.join(home, 'preload.mjs');
fs.writeFileSync(preload, `import tls from 'node:tls'; import { syncBuiltinESMExports } from 'node:module';
tls.connect = () => { throw new Error('this test has no network'); }; syncBuiltinESMExports();
globalThis.WebSocket = class { constructor() { throw new Error('this test has no network'); } };`);
const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: data };
for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_HANDS$|^JARVIS_AGENT$/.test(k)) delete env[k];
// A hands helper that does nothing and has a stand-in for every key: the real screen and keychain are never used.
env.JARVIS_HANDS = path.join(home, 'hands.mjs');
fs.writeFileSync(env.JARVIS_HANDS, `#!${process.execPath}\nconsole.log(JSON.stringify(process.argv[2]?.startsWith('secret-') ? { ok: true, found: true, value: 'FAKE-0123456789abcdef' } : { ok: false, error: 'nothing here' }));`, { mode: 0o755 });
if (process.platform === 'win32') {
  const { createSecrets } = await import('../../src/safety/secrets.mjs'), keys = createSecrets({ dataDir: path.dirname(file) });
  for (const k of ['gemini-tts', 'openai-voice']) await keys.set(k, 'FAKE-0123456789abcdef');
}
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
const saved = () => JSON.parse(fs.readFileSync(file, 'utf8'));
const pick = async (id, want, what) => { const at = send({ type: 'menu', id }); return state(await next((m) => state(m) && want(state(m)), what, at)); };

try {
  send({ type: 'ui_ready' }); const at = send({ type: 'panel_open' });
  let s = state(await next((m) => state(m)?.geminiKey && state(m)?.openaiKey, 'the keys', at));
  assert.equal(s.voiceSame, true, 'one voice from the start');
  assert.deepEqual(s.liveModels.map((m) => m.name), ['Gemini 3.8 Live', 'Gemini Live 1']);
  s = await pick('output:live:Puck', (x) => x.liveVoice === 'Puck' && x.geminiVoice === 'Puck', 'both voices'); assert.equal(s.voiceSame, true);
  s = await pick('liveprovider:openai', (x) => x.liveProvider === 'openai' && x.tts === 'openai', 'answers moving to the new service'); assert.equal(s.voiceSame, true);
  s = await pick('liveprovider:gemini', (x) => x.liveProvider === 'gemini' && x.tts === 'gemini', 'and back'); assert.equal(s.geminiVoice, 'Puck');
  // Another voice for typed messages: the call keeps its own, also when it only followed the other one until now.
  s = await pick('geminivoice:Kore', (x) => x.geminiVoice === 'Kore', 'another voice'); assert.equal(s.liveVoice, 'Puck'); assert.equal(s.voiceSame, false);
  s = await pick('output:live:Zephyr', (x) => x.liveVoice === 'Zephyr', "the call's voice"); assert.equal(s.geminiVoice, 'Kore', 'two voices stay two');
  s = await pick('liveprovider:openai', (x) => x.liveProvider === 'openai', 'the other service'); assert.equal(s.tts, 'gemini', 'and stay with their service');
  // In Classic, who a call would be with changes nothing they hear.
  await pick('liveprovider:gemini', (x) => x.liveProvider === 'gemini', 'back'); await pick('output:live:Kore', (x) => x.voiceSame, 'the same again');
  await pick('voicemode_classic', (x) => x.voiceMode === 'classic', 'Classic');
  s = await pick('liveprovider:openai', (x) => x.liveProvider === 'openai', 'the other service'); await settle(100);
  assert.equal(saved().tts, 'gemini', 'reading aloud stays where it was');
  console.log('voice sidecar tests: passed');
} finally {
  child.stdin.end(); child.kill();
  await new Promise((r) => (child.exitCode != null || child.signalCode ? r() : child.once('exit', r)));
  fs.rmSync(home, { recursive: true, force: true });
}
