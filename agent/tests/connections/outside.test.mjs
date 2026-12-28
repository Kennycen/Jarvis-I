// Jarvis for other AI apps: the protocol the bridge speaks, the socket with its token, the question for each app, and
// what an outside app can never do. With a stand-in for the app behind it; the bridge itself runs for real at the end.
// Run: npm test -- outside
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOOLS, createMcpServer } from '../../src/connections/mcpserver.mjs';
import { callOutside, cleanClient, createOutside, setupFor, socketFor } from '../../src/connections/outside.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jout-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));

// ---- The protocol
{
  const sent = [], calls = [];
  const server = createMcpServer({ version: '1.2.3', send: (m) => sent.push(m), call: async (tool, args, o) => { calls.push([tool, args, o.client]); return tool === 'stop' ? { text: 'No.', isError: true } : { text: 'Hi', image: { mediaType: 'image/jpeg', data: 'eHg=' } }; } });
  const ask = async (m) => { sent.length = 0; await server.handle(JSON.stringify(m)); return sent[0]; };
  const init = (v) => ask({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: v, capabilities: {}, clientInfo: { name: 'claude-code', version: '2' } } });
  assert.equal((await init('2025-06-18')).result.protocolVersion, '2025-06-18');
  const r = await init('1999-01-01');
  assert.equal(r.result.protocolVersion, '2025-11-25', 'one it does not know: the newest it speaks');
  assert.deepEqual(r.result.serverInfo, { name: 'jarvis', title: 'Jarvis', version: '1.2.3' });
  assert.deepEqual(r.result.capabilities, { tools: {} });
  assert.equal(await ask({ jsonrpc: '2.0', method: 'notifications/initialized' }), undefined, 'a notification gets no answer');
  assert.deepEqual(await ask({ jsonrpc: '2.0', id: 'p', method: 'ping' }), { jsonrpc: '2.0', id: 'p', result: {} });
  const list = (await ask({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).result.tools;
  assert.deepEqual(list.map((t) => t.name), ['observe', 'run_task', 'task_status', 'point', 'stop']);
  for (const t of list) { assert.equal(t.inputSchema.type, 'object'); assert.equal(t.inputSchema.additionalProperties, false); assert.ok(t.description.length > 40); }
  assert.ok(!/set_mode|decide|answer|allow_/.test(TOOLS.map((t) => t.name).join()), 'nothing that raises the mode or answers a question');
  assert.deepEqual((await ask({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'observe', arguments: { app: 'Mail' } } })).result,
    { content: [{ type: 'text', text: 'Hi' }, { type: 'image', data: 'eHg=', mimeType: 'image/jpeg' }] });
  assert.deepEqual(calls, [['observe', { app: 'Mail' }, 'claude-code']]);
  assert.deepEqual((await ask({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'stop' } })).result, { content: [{ type: 'text', text: 'No.' }], isError: true });
  assert.equal((await ask({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'set_mode' } })).error.code, -32602);
  assert.equal((await ask({ jsonrpc: '2.0', id: 6, method: 'resources/list' })).error.code, -32601);
  sent.length = 0; await server.handle('{nope'); assert.equal(sent[0].error.code, -32700);
  sent.length = 0; await server.handle('[]'); assert.equal(sent[0].error.code, -32600);
  sent.length = 0; await server.handle(JSON.stringify([{ jsonrpc: '2.0', id: 7, method: 'ping' }, { jsonrpc: '2.0', id: 8, method: 'ping' }])); assert.equal(sent.length, 2, 'an older client can send several at once');
}
{ // A call that is cancelled is stopped and not answered.
  const sent = [];
  let stopped = false;
  const server = createMcpServer({ version: '1', send: (m) => sent.push(m), call: (t, a, { signal }) => new Promise((r) => signal.addEventListener('abort', () => { stopped = true; r({ text: 'late' }); })) });
  const p = server.handle(JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'observe' } }));
  await server.handle(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 9 } }));
  await p;
  assert.ok(stopped); assert.equal(sent.length, 0);
}

// ---- The app's side
let n = 0;
async function make(o = {}) {
  const s = { mode: 'background', busy: false, answer: 'Allow', asked: [], started: [], stopped: [], shots: [], pointed: [], agents: new Map(), ...o };
  const socket = socketFor(path.join(dir, `d${++n}`)); if (process.platform !== 'win32') fs.mkdirSync(path.dirname(socket), { recursive: true });
  const out = createOutside({
    socket, token: async () => 'right', userName: 'Sam', pollMs: 5, maxWait: o.maxWait,
    ask: async (q, signal) => { if (signal.aborted) return null; s.asked.push(q); return typeof s.answer === 'function' ? s.answer(signal) : s.answer; },
    mode: () => s.mode, privateApp: () => s.private ?? null, busy: () => s.busy, ready: () => s.ready !== false,
    capture: async (app) => { s.shots.push(app); if (s.held) throw new Error(s.held); return { app: 'Mail', title: 'Inbox', image: { mediaType: 'image/jpeg', data: 'eHg=' } }; },
    point: async (p) => { s.pointed.push(p); },
    agents: {
      start: async (a) => { s.started.push(a); const x = { id: `a${s.started.length}`, state: 'working', outside: a.outside, step: '' }; s.agents.set(x.id, x); return x; },
      get: (id) => s.agents.get(id), stop: (id, r) => { s.stopped.push([id, r.reason]); const x = s.agents.get(id); if (x?.state !== 'working') return false; x.state = 'stopped'; x.reason = r.reason; return true; },
      list: () => [...s.agents.values()],
    },
  });
  await out.start();
  const call = (tool, args = {}, more = {}) => callOutside({ socket, token: 'right', client: 'claude-code', tool, args, ...more });
  return { s, out, socket, call };
}
{
  const { s, out, socket, call } = await make();
  if (process.platform !== 'win32') assert.equal(fs.statSync(socket).mode & 0o777, 0o600, 'only this user');
  // Without the token nothing is asked, and nothing is said about why.
  for (const token of ['wrong', '', undefined, 7, 'right ']) await assert.rejects(call('observe', {}, { token }), (e) => e.code === 'token');
  assert.equal(s.asked.length, 0);
  // Asked once per app, and what it asks for says what it can do.
  const r = await call('observe', { app: 'Mail' });
  assert.equal(r.isError, undefined);
  assert.match(r.text, /Mail.*Inbox/s); assert.match(r.text, /Background mode/); assert.equal(r.image.data, 'eHg=');
  assert.equal(s.asked.length, 1);
  assert.match(s.asked[0].placeholder, /“Claude Code”.*look at your screen/); assert.deepEqual(s.asked[0].choices, ['Allow', "Don't allow"]);
  await call('observe'); assert.equal(s.asked.length, 1); assert.deepEqual(s.shots, ['Mail', '']);
  await call('observe', {}, { client: 'codex-mcp-client' }); assert.equal(s.asked.length, 2, 'another app is asked about on its own');
  assert.deepEqual(out.clients(), ['Claude Code', 'Codex']);
  s.held = "I can't check the password field."; assert.deepEqual(await call('observe'), { text: "I can't check the password field.", isError: true }); s.held = null;

  // A task: an operator with the app's name on it; the answer comes when it's over, or a status after a while.
  const t = await call('run_task', { task: '  Open Mail and\nread the newest one ', wait_seconds: 0 });
  assert.match(t.text, /task_id: a1/); assert.match(t.text, /working/);
  assert.deepEqual(s.started[0], { type: 'operator', title: 'Claude Code: Open Mail and read the newest one', brief: 'Open Mail and\nread the newest one', returns: 'answer', outside: 'Claude Code' });
  assert.match((await call('run_task', { task: 'another' })).text, /already working on a task/);
  const a1 = s.agents.get('a1');
  a1.state = 'waiting'; a1.ask = { question: 'Send this message in Mail?' };
  const w = await call('task_status', { task_id: 'a1' });
  assert.match(w.text, /waiting for Sam/); assert.match(w.text, /Send this message in Mail\?/); assert.match(w.text, /can't answer/);
  setTimeout(() => { a1.state = 'done'; a1.result = { outcome: 'Read it.', report: 'It says hello.', needs_you: null }; }, 30);
  assert.match((await call('task_status', { task_id: 'a1', wait_seconds: 5 })).text, /done.*Read it\..*It says hello\./s, 'it waits for a change');
  // Only its own tasks: not the user's agents, not another app's.
  s.agents.set('mine', { id: 'mine', state: 'working', title: 'Private' });
  for (const [id, client] of [['mine', 'claude-code'], ['a1', 'codex-mcp-client'], ['nope', 'claude-code']]) {
    for (const tool of ['task_status', 'stop']) { const x = await call(tool, { task_id: id }, { client }); assert.ok(x.isError); assert.match(x.text, /no task/i); assert.ok(!x.text.includes('Private')); }
  }
  assert.equal(s.stopped.length, 0);
  await call('run_task', { task: 'second', wait_seconds: 0 });
  assert.match((await call('stop', { task_id: 'a2' })).text, /Stopped/); assert.deepEqual(s.stopped, [['a2', 'Stopped by Claude Code']]);

  // Modes that never act, and a busy or unfinished Jarvis.
  for (const mode of ['guide', 'dry-run']) { s.mode = mode; const x = await call('run_task', { task: 'x' }); assert.ok(x.isError); assert.match(x.text, /Only Sam can change/); }
  assert.match((await call('observe')).text, /Dry run/);
  s.mode = 'background'; s.busy = true;
  assert.match((await call('run_task', { task: 'x' })).text, /busy/); assert.match((await call('point', { text: 'Send' })).text, /busy/);
  s.busy = false; assert.equal(s.started.length, 2);
  await call('point', { text: 'Send', note: 'This one' });
  assert.deepEqual(s.pointed, [{ text: 'Send', say: 'Claude Code: This one' }]);

  // Arguments that aren't right are refused before anything is done.
  for (const [tool, args] of [['run_task', {}], ['run_task', { task: ' ' }], ['run_task', { task: 'x'.repeat(4001) }], ['run_task', { task: 7 }], ['point', {}], ['observe', { app: 'window:7' }], ['observe', { app: 7 }], ['observe', { app: 'a\nb' }], ['observe', { mode: 'drive' }],
    ['run_task', { task: 'x', mode: 'drive' }], ['run_task', { task: 'x', allow: true }], ['task_status', {}], ['set_mode', { mode: 'drive' }], ['constructor', {}]]) {
    const x = await call(tool, args); assert.ok(x.isError, `${tool} ${JSON.stringify(args).slice(0, 60)}`);
  }
  assert.equal(s.started.length, 2);

  // Switched off: tasks of outside apps end, the user's don't, and it has to be asked about again.
  await call('run_task', { task: 'third', wait_seconds: 0 });
  await out.stop();
  assert.equal(s.agents.get('a3').state, 'stopped'); assert.equal(s.agents.get('mine').state, 'working');
  await assert.rejects(call('observe'), (e) => e.code === 'off');
  assert.ok(process.platform === 'win32' || !fs.existsSync(socket));
  await out.start(); s.asked.length = 0; await call('observe'); assert.equal(s.asked.length, 1);
  await out.stop();
}
{ // No, no answer, and an app that keeps asking under new names.
  const { s, out, call } = await make({ answer: "Don't allow" });
  assert.match((await call('observe')).text, /Sam said no/); await call('observe'); assert.equal(s.asked.length, 1, 'a no holds');
  assert.equal(s.shots.length, 0);
  await call('observe', {}, { client: 'b' }); await call('observe', {}, { client: 'c' }); await call('observe', {}, { client: 'd' });
  assert.equal(s.asked.length, 3, 'three times no is enough');
  await out.stop();
}
{ // Two calls at once ask once; closing the connection takes the question away.
  let release;
  const { s, out, socket, call } = await make({ answer: () => new Promise((r) => { release = r; }) });
  const two = Promise.all([call('observe'), call('observe')]);
  await new Promise((r) => setTimeout(r, 50)); assert.equal(s.asked.length, 1); release('Allow'); await two;
  await out.stop();
  assert.equal(s.shots.length, 2); void socket;
}
{ // Many names at once: one question at a time, and three times no ends it for the rest too.
  let showing = 0, most = 0;
  const { s, out, call } = await make({ answer: async () => { most = Math.max(most, ++showing); await new Promise((r) => setTimeout(r, 10)); showing--; return "Don't allow"; } });
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => call('observe', {}, { client: `app ${i}` })));
  assert.ok(all.every((x) => x.isError)); assert.equal(most, 1); assert.equal(s.asked.length, 3);
  await out.stop();
}
{ // Esc twice: tasks end, questions go, and each app is asked about again. With nothing of theirs going on, nothing changes.
  const { s, out, call } = await make();
  await call('observe'); assert.equal(out.hold(), false); await call('observe'); assert.equal(s.asked.length, 1);
  await call('run_task', { task: 'x', wait_seconds: 0 });
  assert.equal(out.hold(), true); assert.equal(s.agents.get('a1').state, 'stopped'); assert.deepEqual(out.clients(), []);
  s.answer = (signal) => new Promise((r) => signal.addEventListener('abort', () => r(null)));
  const waits = [call('run_task', { task: 'again' }), call('observe', {}, { client: 'b' })];
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(s.asked.length, 2); assert.equal(out.hold(), true);
  for (const x of await Promise.all(waits)) assert.match(x.text, /Stopped/);
  assert.equal(s.asked.length, 2, 'the one behind it is not shown any more'); assert.equal(s.started.length, 1);
  await out.stop();
}
{ // The app cancels or quits during run_task: its task ends too. One it was told about goes on.
  const { s, out, call } = await make(), ctl = new AbortController();
  const p = call('run_task', { task: 'x' }, { signal: ctl.signal });
  await new Promise((r) => setTimeout(r, 50)); ctl.abort(); await assert.rejects(p, (e) => e.code === 'stopped');
  await new Promise((r) => setTimeout(r, 50)); assert.equal(s.agents.get('a1').state, 'stopped');
  await call('run_task', { task: 'y', wait_seconds: 0 }); await new Promise((r) => setTimeout(r, 30)); assert.equal(s.agents.get('a2').state, 'working');
  await assert.rejects(call('observe', {}, { signal: AbortSignal.abort() }), (e) => e.code === 'stopped'); assert.equal(s.shots.length, 0, 'cancelled before it was sent');
  await out.stop();
}
{ // The question's time counts in the wait: the other app gives up on a call after about a minute.
  const { s, out, call } = await make({ maxWait: 0.3, answer: async () => { await new Promise((r) => setTimeout(r, 200)); return 'Allow'; } });
  let t = Date.now();
  assert.match((await call('run_task', { task: 'x', wait_seconds: 50 })).text, /task_id: a1/); assert.ok(Date.now() - t < 450, `${Date.now() - t} ms`);
  await out.stop(); await out.start();
  s.answer = () => new Promise((r) => { setTimeout(() => r('Allow'), 500); });
  const late = await call('observe', {}, { client: 'slow' });
  assert.ok(late.isError); assert.match(late.text, /hasn't answered yet/);
  await new Promise((r) => setTimeout(r, 300)); assert.ok(!(await call('observe', {}, { client: 'slow' })).isError, 'the yes counts for the next try'); assert.equal(s.asked.length, 2);
  await out.stop();
}
{ // Set up isn't finished yet: not a moment for questions.
  const { s, out, call } = await make({ ready: false });
  assert.match((await call('observe')).text, /setup/); assert.equal(s.asked.length, 0);
  await out.stop();
}
if (process.platform !== 'win32') { // Rubbish on the socket doesn't take it down; a socket left by a crash is replaced, a file that isn't one is not.
  const { out, socket, call } = await make();
  for (const junk of ['{nope\n', '\n', 'x'.repeat(100_000), 'null\n', '[]\n']) await new Promise((r) => { const c = net.connect(socket, () => c.end(junk)); c.on('error', () => {}); c.on('close', r); c.resume(); });
  assert.ok((await call('observe')).text);
  await out.stop();
  fs.writeFileSync(socket, 'mine');
  await assert.rejects(out.start(), /in the way/); assert.equal(fs.readFileSync(socket, 'utf8'), 'mine');
}

assert.equal(cleanClient('claude-code'), 'Claude Code'); assert.equal(cleanClient('cursor-vscode'), 'Cursor'); assert.equal(cleanClient('  my\nagent <b> “x”  '), 'my agent <b> x'); assert.equal(cleanClient(''), 'An unnamed app'); assert.equal(cleanClient(7), 'An unnamed app'); assert.ok(cleanClient('x'.repeat(200)).length <= 40);
if (process.platform === 'win32') assert.equal(setupFor('claude', 'C:\\Users\\Ann Lee\\AppData\\Local\\Jarvis\\jarvis.exe'), 'claude mcp add --scope user jarvis -- "C:\\Users\\Ann Lee\\AppData\\Local\\Jarvis\\jarvis.exe" mcp');
else assert.equal(setupFor('claude', '/Applications/Jarvis.app/Contents/MacOS/jarvis'), "claude mcp add --scope user jarvis -- '/Applications/Jarvis.app/Contents/MacOS/jarvis' mcp");
if (process.platform !== 'win32') assert.equal(setupFor('codex', "/A b/it's/jarvis"), "codex mcp add jarvis -- '/A b/it'\\''s/jarvis' mcp");
assert.deepEqual(JSON.parse(setupFor('cursor', '/x/jarvis')), { mcpServers: { jarvis: { command: '/x/jarvis', args: ['mcp'] } } });
assert.equal(setupFor('nope', '/x'), null);

// ---- The bridge, as another app starts it: before Jarvis, with it, and after it was switched off.
{
  const home = path.join(dir, 'home'), data = path.join(home, 'Jarvis', 'Data');
  fs.mkdirSync(data, { recursive: true });
  const p = spawn(process.execPath, [fileURLToPath(new URL('../../src/connections/mcpbridge.mjs', import.meta.url))], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, JARVIS_DATA_DIR: home, JARVIS_HANDS: '', JARVIS_VERSION: '9' } });
  let buf = '', err = '';
  const got = new Map();
  p.stderr.on('data', (d) => { err += d; });
  p.stdout.on('data', (d) => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) { const m = JSON.parse(buf.slice(0, i)); got.set(m.id, m); } });
  let id = 0;
  const ask = async (method, params) => { const k = ++id; p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: k, method, params })}\n`); for (let i = 0; i < 400 && !got.has(k); i++) await new Promise((r) => setTimeout(r, 10)); return got.get(k); };
  assert.equal((await ask('initialize', { protocolVersion: '2025-11-25', clientInfo: { name: 'codex-mcp-client' } })).result.serverInfo.version, '9', err);
  assert.equal((await ask('tools/list')).result.tools.length, 5);
  const off = (await ask('tools/call', { name: 'observe' })).result;
  assert.ok(off.isError); assert.match(off.content[0].text, /Open Jarvis.*Connections/s, 'says what to do');
  if (process.platform !== 'win32') { // the token comes from the same store the app writes (a file, in tests)
    const real = fs.realpathSync.native(data);
    fs.writeFileSync(path.join(real, 'test-secrets.json'), JSON.stringify({ 'mcp-token': 'right' }));
    const seen = [];
    const out = createOutside({ socket: socketFor(real), token: async () => 'right', userName: 'Sam', ask: async (q) => { seen.push(q.placeholder); return 'Allow'; }, mode: () => 'background', privateApp: () => null, busy: () => false, ready: () => true, capture: async () => ({ app: 'Mail', title: '', image: { mediaType: 'image/jpeg', data: 'eA==' } }), point: async () => {}, agents: { start: async () => {}, get: () => null, stop: () => false, list: () => [] } });
    await out.start();
    const on = (await ask('tools/call', { name: 'observe' })).result;
    assert.equal(on.isError, undefined, JSON.stringify(on)); assert.equal(on.content[1].type, 'image'); assert.match(seen[0], /“Codex”/);
    await out.stop();
    assert.ok((await ask('tools/call', { name: 'observe' })).result.isError);
  }
  const gone = new Promise((r) => p.on('close', r));
  p.stdin.end();
  assert.equal(await gone, 0, 'it ends when the other app does');
}
console.log('outside ok');
