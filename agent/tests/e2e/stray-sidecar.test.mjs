// The mic that opens by itself after a reply can catch talk that isn't for Jarvis: then nothing is shown and the mic stays
// shut. Through the real sidekick.mjs with a temp HOME; the AI is a stand-in served by this test, so nothing leaves this
// computer. Also: the AI is told which browser and apps this person has. Run: npm test -- stray-sidecar
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (process.platform !== 'darwin') { console.log('stray sidecar: macOS only'); process.exit(0); }
const SIDEKICK = fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url));
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-stray-')));
const data = path.join(home, 'data'), file = path.join(data, 'Jarvis', 'Data', 'settings.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ onboarded: true, setupVersion: 99, voice: true, autoListen: true, listenEvery: true, replies: 'text', sound: false, tapSends: true, panelTour: true, introDone: true }));
const asked = [];
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; });
  req.on('end', () => {
    if (!req.url.startsWith('/v1/messages')) { res.statusCode = 404; return res.end('{}'); }
    const msgs = JSON.parse(body).messages ?? [], last = JSON.stringify(msgs.at(-1) ?? '');
    asked.push(last);
    if (/Take your time/.test(last)) return; // an answer that never comes: something to stop
    const text = /mic opened by itself/.test(last) && /she said no/.test(last) ? ['[not for', ' me]'] : ['Good ', 'morning.'];
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const e of [{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, ...text.map((t) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } })), { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } }, { type: 'message_stop' }]) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    res.end();
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const preload = path.join(home, 'preload.mjs');
fs.writeFileSync(preload, `import tls from 'node:tls'; import { syncBuiltinESMExports } from 'node:module';
tls.connect = () => { throw new Error('this test has no network'); }; syncBuiltinESMExports();`);
const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: data, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, JARVIS_HANDS: path.join(home, 'hands.mjs') };
for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_AGENT$/.test(k)) delete env[k];
fs.writeFileSync(env.JARVIS_HANDS, `#!${process.execPath}\nconst c = process.argv[2]; console.log(JSON.stringify(c?.startsWith('secret-') ? { ok: true, value: null } : c === 'usual' ? { ok: true, browser: 'Firefox', mail: 'Thunderbird' } : c === 'front' ? { ok: true, app: 'Pages', title: 'Trip to Rome', idle: 1 } : { ok: false, error: 'nothing here' }));`, { mode: 0o755 });
const child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, SIDEKICK], { env, stdio: ['pipe', 'pipe', 'pipe'] });
const out = []; let buf = '', err = '';
child.stderr.on('data', (d) => { err += d; });
child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { out.push(JSON.parse(buf.slice(0, i))); } catch {} buf = buf.slice(i + 1); } });
async function next(pred, what, from = 0) {
  for (let i = 0; i < 200; i++) { const m = out.slice(from).find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 50)); }
  assert.fail(`timed out waiting for ${what}\n${JSON.stringify(out.slice(from)).slice(-1500)}\n${err.slice(-1500)}`);
}
const send = (m) => { const from = out.length; child.stdin.write(`${JSON.stringify(m)}\n`); return from; };
const ev = (type) => (m) => m.type === 'ui' && m.msg?.kind === 'agent' && m.msg.e?.type === type;
async function speak(text) {
  const at = send({ type: 'voice_state', state: 'listening' });
  send({ type: 'voice_state', state: 'processing' }); send({ type: 'voice', text, ms: 100 }); send({ type: 'voice_state', state: 'idle' });
  const done = (await next(ev('done'), `the reply to "${text}"`, at)).msg.e;
  return { done, shown: out.slice(at).filter(ev('text')).map((m) => m.msg.e.text).join('') };
}
const micOpens = async (turn) => { const at = send({ type: 'auto_listen', turn }); await next((m) => m.type === 'listen', 'the mic opening', at); };

try {
  assert.equal((await next((m) => m.type === 'voice_config', 'the settings')).tapSends, true, 'the voice helper is told about the tap setting');
  send({ type: 'ui_ready' }); send({ type: 'panel_open' });
  const at = send({ type: 'panel_key', provider: 'anthropic', key: 'sk-ant-FAKE-0123456789abcdef' });
  await next((m) => m.type === 'panel' && (m.msg?.state ?? m.msg)?.status?.state === 'ready', 'the account', at);

  const one = await speak('Good morning Jarvis');
  assert.equal(one.shown, 'Good morning.'); assert.ok(one.done.listen, 'the mic opens after the reply');
  assert.doesNotMatch(asked.at(-1), /mic opened by itself/); assert.match(asked.at(-1), /default browser Firefox; email app Thunderbird/);

  await micOpens(one.done.listen.turn);
  const two = await speak('no no she said no');
  assert.match(asked.at(-1), /mic opened by itself/);
  assert.equal(two.shown, '', 'nothing is shown'); assert.equal(two.done.listen, undefined, 'and the mic stays shut');

  const three = await speak('she said no'); // they pressed the keys: always meant for Jarvis
  assert.doesNotMatch(asked.at(-1).split('she said no').at(-1), /mic opened/); assert.equal(three.shown, 'Good morning.');

  await micOpens(three.done.listen.turn);
  assert.equal((await speak('what about tomorrow')).shown, 'Good morning.', 'for Jarvis after all: answered');

  // Hands-free: closing words end it, the next thing they say by the keys starts it again.
  assert.equal((await speak("that's all, thanks")).done.listen, undefined, 'closing words: the mic stays shut');
  assert.ok((await speak('good morning again')).done.listen);
  // The one switch: on is all three settings, off keeps "after every reply" as it was for next time.
  const voiceNow = async (want, from) => { await next((m) => m.type === 'panel' && (m.msg?.state ?? m.msg)?.voice?.handsFree === want, `hands-free ${want}`, from); return JSON.parse(fs.readFileSync(file, 'utf8')); };
  let s = await voiceNow(true, send({ type: 'menu', id: 'handsfree:on' }));
  assert.deepEqual([s.wakeWord, s.autoListen, s.listenEvery], [true, true, true]);
  s = await voiceNow(false, send({ type: 'menu', id: 'handsfree:off' }));
  assert.deepEqual([s.wakeWord, s.autoListen], [false, false]);
  // What was in front lately goes along with a question, until they switch it off.
  assert.match(asked.at(-1), /last 10 minutes[^]*Pages, [^]{0,4}Trip to Rome[^]*min, just now/);
  s = JSON.parse(fs.readFileSync(file, 'utf8')); assert.notEqual(s.lately, false);
  const off = send({ type: 'menu', id: 'lately' });
  await next((m) => m.type === 'panel' && (m.msg?.state ?? m.msg)?.lately === false, 'the switch', off);
  await speak('and now'); const last = asked.at(-1); assert.doesNotMatch(last.slice(last.lastIndexOf('<live-state>')), /last 10 minutes/);
  // "Wait", "no, stop" while something runs: it stops, and the AI isn't asked about it. With nothing running it is a request.
  const stopped = (m) => m.msg?.kind === 'say' && m.msg.text === 'Stopped.';
  for (const how of ['typed', 'spoken']) {
    let n = asked.length;
    send({ type: 'panel_ask', text: 'Take your time with this' });
    for (let i = 0; i < 100 && asked.length === n; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(asked.length, ++n, 'the request is under way');
    const from = how === 'typed' ? send({ type: 'panel_ask', text: 'Wait.' }) : send({ type: 'voice_state', state: 'listening' });
    if (how === 'spoken') { await next(ev('done'), 'talking over it', from); send({ type: 'voice', text: 'No, stop.', ms: 100 }); send({ type: 'voice_state', state: 'idle' }); }
    await next(stopped, `the stop, ${how}`, from); await next(ev('done'), `the end, ${how}`, from);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(asked.length, n, `${how}: the AI is not asked`);
  }
  const idle = asked.length, quiet = send({ type: 'panel_ask', text: 'Wait.' });
  await next(ev('done'), 'an ordinary answer', quiet); assert.equal(asked.length, idle + 1); assert.ok(!out.slice(quiet).some(stopped));
  for (const f of fs.readdirSync(data, { recursive: true })) { const p = path.join(data, String(f)); if (fs.statSync(p, { throwIfNoEntry: false })?.isFile() && !p.endsWith('.tmp')) assert.ok(!fs.readFileSync(p, 'latin1').includes('Trip to Rome'), `not kept in ${f}`); }
  console.log('stray sidecar tests: passed');
} finally {
  child.stdin.end(); child.kill(); server.close();
  await new Promise((r) => (child.exitCode != null || child.signalCode ? r() : child.once('exit', r)));
  fs.rmSync(home, { recursive: true, force: true });
}
