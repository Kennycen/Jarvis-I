// CP-14 Connections, end to end with fakes only (no network beyond 127.0.0.1, no real keys, browser, voice helper or
// screen): an MCP server connected through gg's real client and used from the chat's tools, command servers refused
// with actions off, a link opened in the browser, the voice settings sent to the voice helper, and computer control
// wired from the menu's "Allow File Edits & Commands" to the hands helper. Run: npm test
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cp14-test-'));
process.env.HOME = TMP; process.env.USERPROFILE = TMP; delete process.env.JARVIS_DATA_DIR;
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const SIDECAR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

// A fake hands helper (a .mjs runs on this Node, so it works on Windows too), set before tools.mjs is imported.
const handsLog = path.join(TMP, 'hands.jsonl'), handsFake = path.join(TMP, 'hands.mjs');
fs.writeFileSync(handsFake, `#!/usr/bin/env node
import fs from 'node:fs'; const a = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(handsLog)}, JSON.stringify(a) + '\\n');
const win = { id: 7, app: 'TextEdit', title: 'notes.txt', bounds: [0, 0, 800, 600] };
let o = { ok: true, window: win };
if (a[0] === 'act') o = { ok: true, done: JSON.parse(a[1]).steps.map((s) => s.do), window: win };
if (a[0] === 'apps') { fs.appendFileSync(${JSON.stringify(handsLog)}, JSON.stringify(['only', process.env.JARVIS_ONLY_APP ?? '']) + '\\n'); o = { ok: true, apps: [{ id: 'com.apple.mail', name: 'Mail' }, { id: 'com.apple.Safari', name: 'Safari' }] }; }
if (a[0] === 'ui') o = { ok: true, window: win, controls: [], texts: [], note: 'Nothing to list.' };
if (a[0] === 'capture') { fs.writeFileSync(a[1], 'x'); o = { ok: true, window: win, pixels: [800, 600] }; }
const kept = ${JSON.stringify(path.join(TMP, 'secret-'))} + a[1];
if (a[0] === 'secret-get') o = fs.existsSync(kept) ? { ok: true, found: true, value: fs.readFileSync(kept, 'utf8') } : { ok: true, found: false };
if (a[0] === 'secret-set') fs.writeFileSync(kept, fs.readFileSync(0, 'utf8'));
if (a[0] === 'secret-delete') fs.rmSync(kept, { force: true });
console.log(JSON.stringify(o));
`, { mode: 0o755 }); // the keychain store starts it directly
process.env.JARVIS_HANDS = handsFake;

const { startFakeMcp } = await import('./fakemcpserver.mjs');
const { createMcp, createMcpTools } = await import('../../src/connections/mcp.mjs');
const { checkMcpCall, isYes } = await import('../../src/safety/safety.mjs');
const { DIR, flushWrites } = await import('../../src/memory/store.mjs');

const kept = new Map();
const secrets = { get: async (k) => kept.get(k) ?? null, set: async (k, v) => { kept.set(k, v); }, delete: async (k) => { kept.delete(k); } };
const paths = { gg: path.join(TMP, 'none-gg.json'), 'claude-desktop': path.join(TMP, 'none-claude.json') };
let asked = [], answers = [];
const ask = async (o) => { asked.push(o); return answers.shift() ?? null; };
const toolsOf = (mcp, opts = {}) => Object.fromEntries(createMcpTools({ mcp, ask, isYes, userName: 'Ken', checkCall: checkMcpCall, ...opts }).map((t) => [t.name, t]));

// ---------- CP-14 MCP: connect, list and use a real (fake) server through gg's own client ----------
const server = await startFakeMcp();
const mcp = createMcp({ secrets, paths }); // no manager given: the real @kenkaiiii/ggcoder/mcp client
const T = toolsOf(mcp);
{
  asked = []; answers = ['yes'];
  const out = await T.add_connection.execute({ name: 'notes', url: server.url });
  assert.equal(out, 'Connected notes: 2 tools. Use connection_tools to see them. It shows on the Abilities page\'s Connections tab.', 'CP-14 connect');
  assert.equal(asked.length, 1, 'CP-14 asked once before connecting');
  assert.match(asked[0].placeholder, new RegExp(`^Connect notes\\? Connect to http://127\\.0\\.0\\.1:\\d+/mcp$`));
  await flushWrites();
  assert.equal(JSON.parse(fs.readFileSync(path.join(DIR, 'mcp.json'), 'utf8')).mcpServers.notes.url, server.url, 'CP-14 saved');
  assert.deepEqual(mcp.status().find((s) => s.name === 'notes'), { name: 'notes', remote: true, where: server.url, enabled: true, state: 'connected', toolCount: 2, error: null });

  const listed = await T.connection_tools.execute({ server: 'notes' });
  assert.match(listed, /^- search_notes \[read-only\]: Search the notes\n {2}args: \{"type":"object","properties":\{"q":\{"type":"string"\}\},"required":\["q"\]\}/, 'CP-14 list');
  assert.match(listed, /- delete_note: Delete a note/);
  assert.match(await T.connection_tools.execute({ server: 'notes', query: 'zzz' }), /No notes tools match "zzz"/);

  // A read-only tool runs straight away, and its call reaches the server with the arguments.
  asked = [];
  const used = await T.use_connection.execute({ server: 'notes', tool: 'search_notes', args: '{"q":"milk"}' });
  assert.match(JSON.stringify(used), /found \{\\?"q\\?":\\?"milk\\?"\} via search_notes/, 'CP-14 use');
  assert.equal(asked.length, 0, 'CP-14 read-only: no ask');
  assert.deepEqual(server.calls.filter((c) => c.method === 'tools/call').map((c) => [c.params.name, c.params.arguments]), [['search_notes', { q: 'milk' }]]);

  // Key failure path: a destructive tool always asks; a no means the server never gets the call.
  answers = [null];
  await assert.rejects(T.use_connection.execute({ server: 'notes', tool: 'delete_note', args: '{"id":"1"}' }), /Ken said no, so delete_note wasn't run/);
  assert.ok(!server.calls.some((c) => c.method === 'tools/call' && c.params?.name === 'delete_note'), 'CP-14 refused call never reached the server');
  await assert.rejects(T.use_connection.execute({ server: 'notes', tool: 'nope' }), /no tool called nope/);
  console.log('CP-14 mcp connect/list/use ok');
}

// ---------- CP-14 MCP: a server that needs a key, pasted in a masked ask and sent as a bearer header ----------
{
  const locked = await startFakeMcp({ token: 'tok-cp14-secret' });
  asked = []; answers = ['yes', 'tok-cp14-secret'];
  const out = await T.add_connection.execute({ name: 'locked', url: locked.url, header_keys: ['Authorization'], bearer: true });
  assert.match(out, /^Connected locked: 2 tools\./, 'CP-14 keyed connect');
  assert.equal(asked[1].mask, true, 'CP-14 key asked masked');
  await flushWrites();
  const file = fs.readFileSync(path.join(DIR, 'mcp.json'), 'utf8');
  assert.ok(!file.includes('tok-cp14-secret'), 'CP-14 no key in the file');
  assert.ok([...kept.values()].includes('Bearer tok-cp14-secret'), 'CP-14 key in the secret store');
  assert.match(JSON.stringify(await T.use_connection.execute({ server: 'locked', tool: 'search_notes', args: '{"q":"x"}' })), /via search_notes/);
  await locked.close();
}

// ---------- CP-14 MCP failure paths: nothing saved, nothing started ----------
{
  // A command server with actions off: refused before any ask or start.
  const off = toolsOf(mcp, { allowActions: () => false });
  asked = [];
  await assert.rejects(off.add_connection.execute({ name: 'local1', command: 'npx', args: ['-y', '@acme/notes-mcp'] }), /commands are switched off[^]*Allow File Edits & Commands/, 'CP-14 command refused with actions off');
  assert.equal(asked.length, 0, 'CP-14 never asked');
  assert.equal(mcp.has('local1'), false);
  // A remote one is still fine with actions off.
  answers = ['yes'];
  assert.match(await off.add_connection.execute({ name: 'notes_remote', url: server.url }), /^Connected notes_remote/, 'CP-14 remote allowed with actions off');

  // A server that isn't answering: a plain error and nothing saved.
  const gone = await startFakeMcp();
  await gone.close();
  answers = ['yes'];
  await assert.rejects(T.add_connection.execute({ name: 'down', url: gone.url }), /Couldn't connect to down: [^]*Nothing was saved/, 'CP-14 server down');
  assert.equal(mcp.has('down'), false);
  // A remote address on the local network is blocked before anything is asked.
  asked = [];
  await assert.rejects(T.add_connection.execute({ name: 'lan', url: 'http://192.168.1.5/mcp' }), /Blocked for safety/);
  assert.equal(asked.length, 0);
  console.log('CP-14 mcp failure paths ok');
}
await server.close();

// ---------- CP-14 browser: open sends the link to the system opener (a fake `open` / `xdg-open` on PATH) ----------
const { createTools } = await import('../../src/core/tools.mjs');
const noop = async () => {};
const base = { ui: () => {}, ask: async () => null, openUrl: noop, onCommitments: noop, showList: noop, fmtWhen: String, commitmentsText: () => '', userName: 'Ken' };
if (process.platform !== 'win32') {
  const bin = path.join(TMP, 'bin'), openLog = path.join(TMP, 'open.log');
  fs.mkdirSync(bin);
  for (const n of ['open', 'xdg-open']) { fs.writeFileSync(path.join(bin, n), `#!/bin/sh\necho "$@" >> '${openLog}'\n`); fs.chmodSync(path.join(bin, n), 0o755); }
  process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`;
  const { tools } = createTools({ ...base, allowActions: () => false });
  const open = tools.find((t) => t.name === 'open');
  assert.equal(await open.execute({ target: 'example.com/news' }, { toolCallId: 'o1' }), 'Opened https://example.com/news.', 'CP-14 openUrl');
  assert.equal(fs.readFileSync(openLog, 'utf8').trim(), 'https://example.com/news', 'CP-14 the opener got the link');
  // Key failure path: a link that would run something is refused and never reaches the opener.
  await assert.rejects(open.execute({ target: 'file:///etc/passwd' }, { toolCallId: 'o2' }), /only open web and mail links/);
  await assert.rejects(open.execute({ target: 'javascript:alert(1)' }, { toolCallId: 'o3' }), /only open web and mail links/);
  assert.equal(fs.readFileSync(openLog, 'utf8').trim().split('\n').length, 1, 'CP-14 refused links never opened');
  console.log('CP-14 browser open ok');
} else console.log('CP-14 browser open: skipped on Windows (opens through the shell, not PATH)');

// ---------- CP-14 voice config and computer control: the real sidecar, its stdin protocol, a throwaway HOME ----------
function startSidekick(home, { hands = '' } = {}) {
  // JARVIS_DATA_DIR keeps keys in a test file (never the real keychain, keyring or DPAPI), and no hands helper or
  // real API key from the runner's environment reaches it.
  const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: path.join(home, 'data') };
  for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_HANDS$|^JARVIS_AGENT$/.test(k)) delete env[k];
  if (hands) env.JARVIS_HANDS = hands; // only the fake one
  const p = spawn(process.execPath, [path.join(SIDECAR, 'sidekick.mjs')], { cwd: SIDECAR, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const seen = [];
  let buf = '';
  const waiters = [];
  p.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      try { seen.push(JSON.parse(line)); } catch { continue; }
      for (const w of [...waiters]) if (w.test(seen.at(-1))) { waiters.splice(waiters.indexOf(w), 1); w.res(seen.at(-1)); }
    }
  });
  p.stderr.resume();
  return {
    seen, pid: p.pid, send: (m) => p.stdin.write(`${JSON.stringify(m)}\n`),
    next: (test, ms = 15_000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error(`timed out waiting; saw ${seen.map((s) => s.type).join(',')}`)), ms); waiters.push({ test, res: (v) => { clearTimeout(t); res(v); } }); }),
    stop: () => new Promise((r) => { p.once('exit', r); p.kill(); }),
  };
}
{
  const home = fs.mkdtempSync(path.join(TMP, 'home-'));
  // A pretend voice key: without one Live goes back to Classic as soon as the keys are read, and this only passed when it was faster.
  const kept = path.join(home, 'data', 'Jarvis', 'Data');
  fs.mkdirSync(kept, { recursive: true });
  fs.writeFileSync(path.join(kept, 'test-secrets.json'), JSON.stringify({ 'gemini-tts': 'not-a-real-key' }));
  const sk = startSidekick(home);
  const first = await sk.next((m) => m.type === 'voice_config');
  assert.equal(first.live, false, 'CP-14 starts in Classic');
  for (const k of ['enabled', 'mute', 'sound', 'wake', 'wakeName', 'lang', 'live', 'only', 'tapSends']) assert.ok(k in first, `CP-14 voice_config has ${k}`);

  // Live picked in setup: the helper is told, and a restarted helper (voice_ready) gets the settings again.
  sk.send({ type: 'ob_voicemode', mode: 'live' });
  assert.equal((await sk.next((m) => m.type === 'voice_config' && m.live === true)).live, true, 'CP-14 voice mode reaches the helper');
  if (process.platform === 'darwin') {
    sk.send({ type: 'ob_wake', on: true });
    assert.equal((await sk.next((m) => m.type === 'voice_config' && m.wake === true)).live, true, 'CP-14 wake word reaches the helper');
  }
  sk.send({ type: 'voice_ready' });
  const again = await sk.next((m) => m.type === 'voice_config');
  assert.equal(again.live, true, 'CP-14 a restarted helper gets the live mode back');
  // Key failure path: an unknown mode changes nothing.
  sk.send({ type: 'ob_voicemode', mode: 'bogus' });
  sk.send({ type: 'voice_ready' });
  assert.equal((await sk.next((m) => m.type === 'voice_config')).live, true, 'CP-14 unknown mode ignored');

  // "Allow File Edits & Commands" from the menu is saved.
  sk.send({ type: 'set_actions', on: true });
  const cfgPath = path.join(home, 'data', 'Jarvis', 'Data', 'settings.json');
  for (let i = 0; i < 100 && !(fs.existsSync(cfgPath) && JSON.parse(fs.readFileSync(cfgPath, 'utf8')).allowActions === true); i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).allowActions, true, 'CP-14 allowActions saved');
  assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).voiceMode, 'live', 'CP-14 voiceMode saved');
  await sk.stop();
  console.log('CP-14 voice config ok');
}

// Private mode, as the panel does it: the open apps are listed, a pick reaches both helpers and is saved, and nobody
// but the panel can change it. App notes go the same way.
if (process.platform === 'darwin') {
  const home = fs.mkdtempSync(path.join(TMP, 'home-')), cfgPath = path.join(home, 'data', 'Jarvis', 'Data', 'settings.json');
  const sk = startSidekick(home, { hands: handsFake });
  await sk.next((m) => m.type === 'voice_config');
  const panel = (test) => sk.next((m) => m.type === 'panel' && m.msg?.kind === 'state' && test(m.msg.state));
  const lastOnly = () => fs.readFileSync(handsLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((l) => l[0] === 'only').at(-1)[1];
  sk.send({ type: 'panel_open' });
  assert.equal((await panel((s) => s.private?.apps.length === 2)).msg.state.private.app, null, 'off to begin with');
  sk.send({ type: 'menu', id: 'private:com.apple.Safari' }); // not from the panel: ignored
  sk.send({ type: 'menu', id: 'private:com.apple.Safari', via: 'panel' });
  assert.equal((await sk.next((m) => m.type === 'voice_config' && m.only)).only, 'com.apple.Safari', 'the voice helper is told');
  assert.deepEqual((await panel((s) => s.private.app)).msg.state.private.app, { id: 'com.apple.Safari', name: 'Safari' });
  sk.send({ type: 'panel_open' });
  for (let i = 0; i < 100 && lastOnly() !== 'com.apple.Safari'; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(lastOnly(), 'com.apple.Safari', 'the hands helper is told');
  sk.send({ type: 'menu', id: 'private:com.not.open', via: 'panel' });
  sk.send({ type: 'menu', id: 'private:' }); // the menu bar icon's menu, or anything else
  sk.send({ type: 'app_note', app: 'Mail', text: 'Sign with Best, Sam' });
  const st = (await panel((s) => s.appNotes.length)).msg.state;
  assert.deepEqual(st.appNotes, [{ app: 'Mail', notes: ['Sign with Best, Sam'] }]);
  assert.equal(st.private.app?.name, 'Safari', 'still on');
  assert.equal(typeof st.whoGets.text, 'string');
  for (let i = 0; i < 100 && JSON.parse(fs.readFileSync(cfgPath, 'utf8')).privateApp?.name !== 'Safari'; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).privateApp.id, 'com.apple.Safari', 'kept for the next start');
  sk.send({ type: 'menu', id: `appnote:remove:Mail:${encodeURIComponent('Sign with Best, Sam')}`, via: 'panel' });
  await panel((s) => !s.appNotes.length);
  sk.send({ type: 'menu', id: 'private:', via: 'panel' });
  assert.equal((await sk.next((m) => m.type === 'voice_config' && m.only === '')).only, '', 'and off again');
  await sk.stop();
  console.log('CP-14 private mode and app notes ok');
}

// Macros and other AI apps, in the running agent: "run <name>" without any AI, and Codex using Jarvis through the real bridge.
if (process.platform === 'darwin') {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'jcp-'))), data = path.join(home, 'data', 'Jarvis', 'Data');
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ onboarded: true, mode: 'background' }));
  fs.writeFileSync(path.join(data, 'macros.json'), JSON.stringify({ version: 1, seen: {}, macros: [{ id: 'mabcdef12', name: 'Tidy notes', request: 'tidy my notes', calls: [{ do: 'act', app: 'TextEdit', steps: [{ do: 'click_text', text: 'Sort' }] }, { do: 'act', app: 'TextEdit', steps: [{ do: 'key', key: 'cmd+s' }] }], finish: null, runs: 0, at: 1 }] }));
  const sk = startSidekick(home, { hands: handsFake });
  await sk.next((m) => m.type === 'voice_config');
  const panel = (test) => sk.next((m) => m.type === 'panel' && m.msg?.kind === 'state' && test(m.msg.state)).then((m) => m.msg.state);
  const acts = () => fs.readFileSync(handsLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((l) => l[0] === 'act').map((l) => JSON.parse(l[1]));
  sk.send({ type: 'panel_open' });
  assert.deepEqual((await panel((s) => s.macros)).macros.list.map((m) => m.steps), [['click “Sort”', 'press cmd+s']]);
  fs.writeFileSync(handsLog, '');
  const ran = panel((s) => s.macros.list[0].runs === 1);
  sk.send({ type: 'panel_ask', text: 'Run tidy notes.' });
  await ran;
  assert.deepEqual(acts().map((p) => [p.app, p.mode, p.steps.map((s) => s.text ?? s.key)]), [['TextEdit', 'background', ['Sort']], ['TextEdit', 'background', ['cmd+s']]], 'no AI is connected here: it ran by itself, in order, with the mode');
  assert.ok(sk.seen.some((m) => JSON.stringify(m).includes('Done: Tidy notes.')));
  // Guide mode: said, not done.
  sk.send({ type: 'menu', id: 'mode:guide', via: 'panel' }); await panel((s) => s.mode === 'guide');
  fs.writeFileSync(handsLog, '');
  const told = sk.next((m) => JSON.stringify(m).includes("Guide mode is on, so I didn't run it"));
  sk.send({ type: 'panel_ask', text: 'run tidy notes' }); await told; assert.equal(fs.readFileSync(handsLog, 'utf8').includes('"act"'), false);

  // Other AI apps: nothing listens until the switch is on.
  const sock = path.join(data, 'mcp.sock');
  assert.ok(!fs.existsSync(sock));
  const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: path.join(home, 'data'), JARVIS_HANDS: handsFake };
  sk.send({ type: 'menu', id: 'outside:on' }); // not from the panel: ignored
  await new Promise((r) => setTimeout(r, 1000)); assert.ok(!fs.existsSync(sock), 'only the panel switches it on');
  let on = panel((s) => s.outside?.running);
  sk.send({ type: 'menu', id: 'outside:on', via: 'panel' });
  assert.match((await on).whoGets.text, /The AI apps you allow can see your screen/);
  const token = fs.readFileSync(path.join(TMP, 'secret-mcp-token'), 'utf8'); assert.match(token, /^[0-9a-f]{64}$/);
  assert.ok(!fs.readFileSync(path.join(data, 'settings.json'), 'utf8').includes(token), 'the token is only in the keychain');

  const bridge = spawn(process.execPath, [path.join(SIDECAR, 'connections', 'mcpbridge.mjs')], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  let out = '', n = 0;
  bridge.stdout.on('data', (d) => { out += d; });
  const rpc = async (method, params) => { const id = ++n; bridge.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); for (let i = 0; i < 1000; i++) { const m = out.split('\n').slice(0, -1).map((l) => JSON.parse(l)).find((x) => x.id === id); if (m) return m.result; await new Promise((r) => setTimeout(r, 10)); } throw new Error(`no answer to ${method}`); };
  await rpc('initialize', { protocolVersion: '2025-11-25', clientInfo: { name: 'codex-mcp-client' } });
  // The question goes to the user's screen, and a message the other app could send can't answer it.
  const asked = sk.next((m) => m.msg?.kind === 'ask' && /Codex/.test(m.msg.placeholder ?? ''));
  const looked = rpc('tools/call', { name: 'observe', arguments: { app: 'TextEdit' } });
  const q = (await asked).msg;
  sk.send({ type: 'answer', id: q.id, text: 'Allow' });
  const seen = await looked;
  assert.equal(seen.isError, undefined, JSON.stringify(seen)); assert.match(seen.content[0].text, /TextEdit, "notes\.txt".*Guide mode/s); assert.equal(seen.content[1].type, 'image');
  const no = await rpc('tools/call', { name: 'run_task', arguments: { task: 'Delete my notes' } });
  assert.ok(no.isError); assert.match(no.content[0].text, /Guide mode.*Only .* can change that/s);
  assert.ok(!fs.readdirSync(os.tmpdir()).some((f) => f.startsWith(`jarvis-outside-${sk.pid}-`)), 'the picture is not left behind');
  const off = panel((s) => s.outside && !s.outside.on);
  sk.send({ type: 'menu', id: 'outside:off', via: 'panel' }); await off;
  assert.ok(!fs.existsSync(sock)); assert.ok(!fs.existsSync(path.join(TMP, 'secret-mcp-token')), 'and the token is gone');
  assert.match((await rpc('tools/call', { name: 'observe' })).content[0].text, /isn't running, or isn't open/);
  bridge.stdin.end();
  await sk.stop();
  fs.rmSync(home, { recursive: true, force: true });
  console.log('CP-14 macros and other apps ok');
}

if (['darwin', 'win32'].includes(process.platform)) {
  let mode = 'background';
  const { tools } = createTools({ ...base, allowActions: () => false, mode: () => mode });
  const act = tools.find((t) => t.name === 'act_in_app');
  fs.writeFileSync(handsLog, '');
  const r = await act.execute({ target: 'TextEdit', steps: [{ do: 'key', key: 'cmd+a' }, { do: 'type', text: 'hello' }] }, { toolCallId: 'h1' });
  assert.match(r, /key, type/, 'CP-14 computer control result');
  const call = fs.readFileSync(handsLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).find((c) => c[0] === 'act');
  assert.deepEqual(JSON.parse(call[1]).steps.map((s) => s.do), ['key', 'type'], 'CP-14 steps reached the hands helper');
  assert.equal(JSON.parse(call[1]).mode, 'background', 'CP-14 the mode goes with the plan');
  // Key failure path: in Guide mode it is refused and the helper never acts.
  mode = 'guide'; fs.writeFileSync(handsLog, '');
  await assert.rejects(act.execute({ target: 'TextEdit', steps: [{ do: 'key', key: 'return' }] }, { toolCallId: 'h2' }), /Guide mode is on/, 'CP-14 refused in Guide mode');
  assert.ok(!fs.readFileSync(handsLog, 'utf8').includes('"act"'), 'CP-14 helper never acted');
  console.log('CP-14 computer control ok');
} else console.log('CP-14 computer control: skipped (macOS and Windows only)');
console.log('cp14 connections ok');
process.exit(0);
