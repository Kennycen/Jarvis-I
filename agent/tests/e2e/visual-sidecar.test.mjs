// "Explain bubble sort", from end to end in the real sidekick.mjs with a temp HOME: the window opens, the program is
// checked and shown, and a sentence comes with it. Then a change, Esc twice, one that freezes, and the same in a Live
// call, which goes on while the picture is made. The AI service is a stand-in served by this test, this test plays the
// window, and secure connections are off, so nothing leaves this computer. Run: npm test -- visual-sidecar
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EXAMPLES } from '../../src/visuals/examples.mjs';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-visual-')));
const settle = (ms) => new Promise((r) => setTimeout(r, ms));

// The AI: a request with tools is the chat's, one without is for a visual. `chat` is what the chat says next.
const asked = { chat: [], visual: [] }; let chat = [], hold = null;
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; });
  req.on('end', async () => {
    if (!req.url.startsWith('/v1/messages')) { res.statusCode = 404; return res.end('{}'); }
    const m = JSON.parse(body), visual = !m.tools?.length;
    (visual ? asked.visual : asked.chat).push(m);
    if (visual) await hold;
    const say = visual ? EXAMPLES[0].answer : chat.shift() ?? 'All right.', tool = typeof say !== 'string';
    const block = tool ? { type: 'tool_use', id: `t${asked.chat.length}`, name: say.use ?? 'show_visual', input: {} } : { type: 'text', text: '' };
    const delta = tool ? { type: 'input_json_delta', partial_json: JSON.stringify({ ...say, use: undefined }) } : { type: 'text_delta', text: say };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const e of [{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: block }, { type: 'content_block_delta', index: 0, delta }, { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: tool ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 2 } }, { type: 'message_stop' }]) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    res.end();
  });
});
await new Promise((r) => { server.listen(0, '127.0.0.1', r); });

/** The app under test, with a window that finds nothing wrong. */
function start(name, settings, calls = []) {
  const dir = path.join(home, name), data = path.join(dir, 'data'), store = path.join(data, 'Jarvis', 'Data'), told = path.join(dir, 'told.jsonl'), preload = path.join(dir, 'preload.mjs');
  fs.mkdirSync(store, { recursive: true });
  fs.writeFileSync(path.join(store, 'settings.json'), JSON.stringify({ onboarded: true, setupVersion: 2, voice: false, sound: false, panelTour: true, ...settings }));
  fs.writeFileSync(told, '');
  // The call's socket: once it's ready it asks for the tools in `calls`, one after the other, without waiting for an answer.
  fs.writeFileSync(preload, `import tls from 'node:tls'; import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
tls.connect = () => { throw new Error('this test has no network'); }; syncBuiltinESMExports();
globalThis.WebSocket = class {
  constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 1; this.onopen?.({}); this.say({ type: 'session.created' }); }, 5); }
  say(m) { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(m) }); }
  send(t) {
    const m = JSON.parse(t);
    if (m.type === 'input_audio_buffer.append') return;
    fs.appendFileSync(${JSON.stringify(told)}, t + '\\n');
    if (m.type === 'response.create') setTimeout(() => { const id = 'a' + Math.random(); this.say({ type: 'response.created', response: { id } }); this.say({ type: 'response.done', response: { id, status: 'completed', output: [] } }); }, 5); // it says its bit, and its turn is over
    if (m.type !== 'session.update' || this.began) return;
    this.began = true;
    setTimeout(() => {
      this.say({ type: 'session.updated' }); this.say({ type: 'input_audio_buffer.committed', item_id: 'i1' });
      this.say({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'i1', transcript: 'Show me how bubble sort works.' });
      ${JSON.stringify(calls)}.forEach(([name, args], i) => setTimeout(() => {
        this.say({ type: 'response.created', response: { id: 'r' + i } });
        this.say({ type: 'response.done', response: { id: 'r' + i, status: 'completed', output: [{ type: 'function_call', call_id: 'c' + i, name, arguments: JSON.stringify(args) }] } });
      }, 100 + i * 400));
    }, 5);
  }
  close() { this.readyState = 3; }
};`);
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, JARVIS_DATA_DIR: data, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}` };
  for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_HANDS$|^JARVIS_AGENT$/.test(k)) delete env[k];
  env.JARVIS_HANDS = path.join(dir, 'hands.cjs'); // the screen helper: nothing is there, nothing is done
  fs.writeFileSync(env.JARVIS_HANDS, `#!${process.execPath}\nconst a = process.argv.slice(2); if (a[0] === 'capture') require('node:fs').writeFileSync(a[1], 'x');\nconsole.log(JSON.stringify({ ok: true, value: null, window: { id: 7, app: 'Notes', title: '', bounds: [0, 0, 800, 600] }, pixels: [800, 600], file: a[1] }));`, { mode: 0o755 });
  const child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, at('../../src/sidekick.mjs')], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  const out = []; let buf = '', err = '';
  const send = (m) => { const from = out.length; child.stdin.write(`${JSON.stringify(m)}\n`); return from; };
  child.stderr.on('data', (d) => { err += d; });
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { const m = JSON.parse(buf.slice(0, i)); out.push(m); if (m.type === 'visual' && m.do === 'load') send({ type: 'visual', what: 'checked', id: m.id, problems: [] }); } catch {} buf = buf.slice(i + 1); } });
  const until = async (ok, what) => { for (let i = 0; i < 200; i++) { const v = ok(); if (v) return v; await settle(50); } assert.fail(`timed out waiting for ${what}\n${JSON.stringify(out.slice(-12)).slice(-2500)}\n${err.slice(-1500)}`); };
  return {
    out, send, until, next: (pred, what, from = 0) => until(() => out.slice(from).find(pred), what),
    did: (from = 0) => out.slice(from).filter((m) => m.type === 'visual').map((m) => m.do),
    told: () => fs.readFileSync(told, 'utf8'),
    answers: () => fs.readFileSync(told, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.item?.type === 'function_call_output').map((m) => [m.item.call_id, m.item.output]),
    async stop() { child.stdin.end(); child.kill(); await new Promise((r) => { if (child.exitCode != null || child.signalCode) r(); else child.once('exit', r); }); },
  };
}
const state = (m) => (m.type === 'panel' && m.msg?.kind === 'state' ? m.msg.state ?? m.msg : null);
const connect = async (app) => { app.send({ type: 'ui_ready' }); app.send({ type: 'panel_open' }); const from = app.send({ type: 'panel_key', provider: 'anthropic', key: 'sk-ant-FAKE-0123456789abcdef' }); await app.next((m) => state(m)?.status?.state === 'ready', 'the account', from); };
const said = (text) => (m) => m.type === 'ui' && JSON.stringify(m.msg).includes(text);
const results = () => JSON.stringify(asked.chat.at(-1).messages.at(-1));

const apps = [];
try {
  {
    const app = start('chat', {}); apps.push(app); await connect(app);
    chat = [{ what: 'bubble sort with five numbers', goal: 'neighbours swap' }, 'Watch the big ones move right.'];
    let from = app.send({ type: 'panel_ask', text: 'My codeword is ZEBRA-41. Explain bubble sort to me.' });
    await app.next(said('Watch the big ones move right.'), 'the sentence', from);
    assert.deepEqual(app.did(from), ['open', 'load', 'show']);
    assert.match(app.out.find((m) => m.do === 'open').drawing, /bubble sort/); assert.match(app.out.find((m) => m.do === 'load').program, /k\.cells/);
    assert.match(results(), /on the screen now: “Bubble sort”[\s\S]*Amber/);
    // The one who makes it gets the brief, on the model they picked, and nothing of the conversation.
    const [v] = asked.visual, text = JSON.stringify(v);
    assert.equal(asked.visual.length, 1); assert.equal(v.model, asked.chat[0].model); assert.match(text, /five numbers/); assert.doesNotMatch(text, /ZEBRA|live-state|Explain bubble sort to me/); assert.equal(v.messages.length, 1);

    // A change to it.
    chat = [{ op: 'change', change: 'with six numbers' }, 'Six now.'];
    from = app.send({ type: 'panel_ask', text: 'Use six numbers please' });
    await app.next(said('Six now.'), 'the change', from);
    assert.match(JSON.stringify(asked.visual[1]), /six numbers/); assert.match(JSON.stringify(asked.visual[1]), /k\.cells\(\[5, 2, 8, 1, 9\]\)/); assert.deepEqual(app.did(from), ['open', 'load', 'show']);

    // Esc twice closes it, and once it's gone there's nothing more to stop.
    from = app.send({ type: 'stop_all' }); await app.next((m) => m.type === 'visual' && m.do === 'close', 'it closing', from);
    from = app.send({ type: 'stop_all' }); await settle(200); assert.deepEqual(app.did(from), []);

    // One that freezes on the screen: the shell closed it, Jarvis says so.
    chat = [{ what: 'gears' }, 'Here they are.'];
    from = app.send({ type: 'panel_ask', text: 'Show me how gears work' }); await app.next(said('Here they are.'), 'the gears', from);
    from = app.send({ type: 'visual', what: 'stuck' }); await app.next(said('That visual froze, so I closed it.'), 'the news', from);
  }
  {
    // Live cameras around the world, from the built-in list: the window tries them, and says which play. Then Esc twice.
    const app = start('cams', {}); apps.push(app); await connect(app);
    const camsDo = (what) => (m) => m.type === 'cams' && m.do === what;
    chat = [{ use: 'world_cameras' }, 'Four corners of the world, live.'];
    let from = app.send({ type: 'panel_ask', text: 'Show me live footage around the world' });
    const show = await app.next(camsDo('show'), 'the cameras', from); assert.equal(show.want, 4); assert.ok(show.cams.length > 4);
    const page = await fetch(show.player); assert.equal(page.status, 200); assert.match(await page.text(), /youtube/);
    app.send({ type: 'cams', what: 'cam', id: show.id, cam: show.cams[0].id, ok: false, why: 'offline' });
    app.send({ type: 'cams', what: 'settled', id: show.id, up: show.cams.slice(1, 5).map((c) => c.id) });
    await app.next(said('Four corners of the world, live.'), 'the sentence', from);
    assert.match(results(), /On the screen now, live/); assert.ok(results().includes(show.cams[1].name)); assert.ok(!results().includes(show.cams[0].name), 'not the dead one');
    from = app.send({ type: 'stop_all' }); await app.next(camsDo('close'), 'it closing', from);
  }
  {
    // In a Live call the tool answers at once, so the call goes on, and it's told when the picture is up.
    const app = start('call', { voiceMode: 'live', liveProvider: 'openai' }, [['show_visual', { what: 'bubble sort' }], ['about_jarvis', {}]]); apps.push(app); await connect(app);
    const from = app.send({ type: 'panel_key', provider: 'openai', key: 'sk-FAKE-openai-0123456789' });
    await app.next((m) => m.msg?.kind === 'note' && /OpenAI is connected/.test(m.msg.text), 'the key for calls', from);
    let go; hold = new Promise((r) => { go = r; });
    app.send({ type: 'live_toggle' });
    await app.until(() => app.answers().length === 2, 'both answers');
    assert.match(app.answers()[0][1], /being drawn/); assert.ok(app.did().includes('open') && !app.did().includes('load'), 'still being made');
    go();
    await app.until(() => app.did().includes('show'), 'the picture'); await app.until(() => /on the screen now: “Bubble sort”/.test(app.told()), 'the call hearing about it');
  }
  console.log('visual sidecar tests: passed');
} finally {
  await Promise.all(apps.map((a) => a.stop()));
  server.closeAllConnections(); server.close();
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
