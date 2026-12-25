// "What am I holding?", from end to end in the real sidekick.mjs with a temp HOME: one look, the picture to the AI and on a
// card, nothing of it on disk, off with the switch, and in a Live call the camera instead of the screen until they say stop.
// The camera, the AI and the call are stand-ins, and secure connections are off. Run: npm test -- camera-sidecar
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (process.platform !== 'darwin') { console.log('camera sidecar tests: skipped (Mac only)'); process.exit(0); }
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-camera-')));
const settle = (ms) => new Promise((r) => { setTimeout(r, ms); });
const PIC = Buffer.from('CAMERA-PICTURE-4711').toString('base64'), FRAME = Buffer.from('CAMERA-FRAME-4712').toString('base64');

// The AI: says or calls what `chat` holds next.
const asked = []; let chat = [];
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; });
  req.on('end', () => {
    if (!req.url.startsWith('/v1/messages')) { res.statusCode = 404; return res.end('{}'); }
    const m = JSON.parse(body); asked.push(m);
    const say = m.tools?.length ? chat.shift() ?? 'All right.' : 'none', tool = typeof say !== 'string';
    const block = tool ? { type: 'tool_use', id: `t${asked.length}`, name: 'look_through_camera', input: {} } : { type: 'text', text: '' };
    const delta = tool ? { type: 'input_json_delta', partial_json: JSON.stringify(say) } : { type: 'text_delta', text: say };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const e of [{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: block }, { type: 'content_block_delta', index: 0, delta }, { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: tool ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 2 } }, { type: 'message_stop' }]) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    res.end();
  });
});
await new Promise((r) => { server.listen(0, '127.0.0.1', r); });

function start(name, settings, calls = []) {
  const dir = path.join(home, name), data = path.join(dir, 'data'), store = path.join(data, 'Jarvis', 'Data'), told = path.join(dir, 'told.jsonl'), ran = path.join(dir, 'ran.txt'), preload = path.join(dir, 'preload.mjs');
  fs.mkdirSync(store, { recursive: true });
  fs.writeFileSync(path.join(store, 'settings.json'), JSON.stringify({ onboarded: true, setupVersion: 2, voice: false, sound: false, panelTour: true, ...settings }));
  fs.writeFileSync(told, ''); fs.writeFileSync(ran, '');
  fs.writeFileSync(preload, `import tls from 'node:tls'; import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
tls.connect = () => { throw new Error('this test has no network'); }; syncBuiltinESMExports();
globalThis.WebSocket = class {
  constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 1; this.onopen?.({}); this.say({ type: 'session.created' }); }, 5); }
  say(m) { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(m) }); }
  send(t) {
    const m = JSON.parse(t);
    if (m.type === 'input_audio_buffer.append') return;
    fs.appendFileSync(${JSON.stringify(told)}, t + '\\n');
    if (m.type === 'response.create') setTimeout(() => { const id = 'a' + Math.random(); this.say({ type: 'response.created', response: { id } }); this.say({ type: 'response.done', response: { id, status: 'completed', output: [] } }); }, 5);
    if (m.type !== 'session.update' || this.began) return;
    this.began = true;
    setTimeout(() => {
      this.say({ type: 'session.updated' }); this.say({ type: 'input_audio_buffer.committed', item_id: 'i1' });
      this.say({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'i1', transcript: 'Look through my camera.' });
      ${JSON.stringify(calls)}.forEach(([args, at], i) => setTimeout(() => {
        this.say({ type: 'response.created', response: { id: 'r' + i } });
        this.say({ type: 'response.done', response: { id: 'r' + i, status: 'completed', output: [{ type: 'function_call', call_id: 'c' + i, name: 'look_through_camera', arguments: JSON.stringify(args) }] } });
      }, at));
    }, 5);
  }
  close() { this.readyState = 3; }
};`);
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, JARVIS_DATA_DIR: data, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}` };
  for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_(HANDS|AGENT|ONLY_APP)$/.test(k)) delete env[k];
  env.JARVIS_HANDS = path.join(dir, 'hands.cjs');
  fs.writeFileSync(env.JARVIS_HANDS, `#!${process.execPath}
const fs = require('node:fs'), a = process.argv.slice(2), note = (t) => fs.appendFileSync(${JSON.stringify(ran)}, t + '\\n');
note(a[0]);
if (a[0] === 'watch' || a[0] === 'camera-watch') {
  process.stdin.on('data', () => console.log(JSON.stringify(a[0] === 'watch' ? { same: true } : { jpg: '${FRAME}' }))); process.stdin.on('end', () => { note(a[0] + ' off'); process.exit(0); });
} else if (a[0] === 'camera') console.log(JSON.stringify({ ok: true, jpg: '${PIC}', pixels: [1568, 882], codes: ['5012345678900'] }));
else console.log(JSON.stringify({ ok: true, value: null, window: { id: 7, app: 'Notes', title: '', bounds: [0, 0, 800, 600] }, app: 'Notes', windows: [], apps: [], controls: [] }));
`, { mode: 0o755 });
  const child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url))], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  const out = []; let buf = '', err = '';
  const send = (m) => { const from = out.length; child.stdin.write(`${JSON.stringify(m)}\n`); return from; };
  child.stderr.on('data', (d) => { err += d; });
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { out.push(JSON.parse(buf.slice(0, i))); } catch { /* not a message */ } buf = buf.slice(i + 1); } });
  const until = async (ok, what) => { for (let i = 0; i < 200; i++) { const v = ok(); if (v) return v; await settle(50); } assert.fail(`timed out waiting for ${what}\n${JSON.stringify(out.slice(-8)).slice(-2000)}\n${err.slice(-1500)}`); };
  return {
    dir, out, send, until, next: (pred, what, from = 0) => until(() => out.slice(from).find(pred), what),
    ran: () => fs.readFileSync(ran, 'utf8').split('\n').filter((l) => /camera|watch/.test(l)), told: () => fs.readFileSync(told, 'utf8'),
    async stop() { child.stdin.end(); child.kill(); await new Promise((r) => { if (child.exitCode != null || child.signalCode) r(); else child.once('exit', r); }); },
  };
}
const state = (m) => (m.type === 'panel' && m.msg?.kind === 'state' ? m.msg.state ?? m.msg : null);
const said = (text) => (m) => m.type === 'ui' && JSON.stringify(m.msg).includes(text);
const connect = async (app) => { app.send({ type: 'ui_ready' }); app.send({ type: 'panel_open' }); const from = app.send({ type: 'panel_key', provider: 'anthropic', key: 'sk-ant-FAKE-0123456789abcdef' }); await app.next((m) => state(m)?.status?.state === 'ready', 'the AI', from); };
const everyFile = (d) => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name !== 'hands.cjs').map((e) => path.join(e.parentPath, e.name));

const apps = [];
try {
  {
    const app = start('chat', {}); apps.push(app); await connect(app);
    assert.equal(app.out.map(state).filter(Boolean).at(-1).camera, true);
    chat = [{ why: 'shop' }, 'That is a mug, sir.'];
    let from = app.send({ type: 'panel_ask', text: 'Where can I buy this?' });
    await app.next(said('That is a mug, sir.'), 'the answer', from);
    const result = JSON.stringify(asked.filter((m) => m.tools?.length).at(-1).messages.at(-1));
    assert.ok(result.includes(PIC), 'the AI sees it'); assert.match(result, /5012345678900/); assert.match(result, /web_search/);
    const card = await app.next(said(PIC), 'the card', from); assert.match(JSON.stringify(card), /Through your camera/);
    assert.deepEqual(app.ran(), ['camera'], 'one look');
    await settle(300);
    for (const f of everyFile(app.dir)) assert.ok(!fs.readFileSync(f).includes(PIC), `the picture is not kept: ${path.relative(app.dir, f)}`);

    // Switched off: no look, and the AI is told where the switch is.
    from = app.send({ type: 'menu', id: 'camera' }); await app.next((m) => state(m)?.camera === false, 'the switch', from);
    chat = [{}, 'It is off, sir.'];
    from = app.send({ type: 'panel_ask', text: 'What am I holding?' }); await app.next(said('It is off, sir.'), 'the refusal', from);
    assert.match(JSON.stringify(asked.filter((m) => m.tools?.length).at(-1).messages.at(-1)), /General page/); assert.deepEqual(app.ran(), ['camera']);
  }
  {
    const app = start('call', { voiceMode: 'live', liveProvider: 'openai' }, [[{ live: 'start' }, 300], [{ live: 'stop' }, 4500]]); apps.push(app); await connect(app);
    const from = app.send({ type: 'panel_key', provider: 'openai', key: 'sk-FAKE-openai-0123456789' });
    await app.next((m) => m.msg?.kind === 'note' && /OpenAI is connected/.test(m.msg.text), 'the key for calls', from);
    app.send({ type: 'live_toggle' });
    await app.until(() => app.ran().includes('camera-watch'), 'the camera staying on');
    await app.next(said('looking through your camera'), 'the bubble saying so');
    await app.until(() => app.told().includes(FRAME), 'its pictures in the call'); assert.ok(app.told().includes(PIC));
    await app.until(() => app.ran().includes('camera-watch off'), 'the camera going off on stop');
    await app.until(() => app.ran().at(-1) === 'watch', 'the screen again');
    app.send({ type: 'live_toggle' }); await app.until(() => app.ran().at(-1) === 'watch off', 'the end of the call');
  }
  console.log('camera sidecar tests: passed');
} finally {
  await Promise.all(apps.map((a) => a.stop())); server.close(); server.closeAllConnections?.();
  fs.rmSync(home, { recursive: true, force: true });
}
