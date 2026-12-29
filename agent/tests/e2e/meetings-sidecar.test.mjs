// Meeting alerts in the real sidekick.mjs with a temp HOME: off reads nothing; switching it on asks macOS once; a meeting is told
// once, with a card, and nothing of it goes to an AI; Join opens its link; without permission it stays quiet. The Mac
// helper and the AI are stand-ins. Run: npm test -- meetings-sidecar
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform !== 'darwin') { console.log('meetings sidecar tests: skipped (Mac only)'); process.exit(0); }
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-meetings-')));
const settle = (ms) => new Promise((r) => { setTimeout(r, ms); });
let asked = 0;
const server = http.createServer((req, res) => { asked++; res.statusCode = 500; res.end('{}'); });
await new Promise((r) => { server.listen(0, '127.0.0.1', r); });

function start(name, settings, { access = true } = {}) {
  const dir = path.join(home, name), data = path.join(dir, 'data'), store = path.join(data, 'Jarvis', 'Data'), ran = path.join(dir, 'ran.txt');
  fs.mkdirSync(store, { recursive: true }); fs.writeFileSync(ran, '');
  fs.writeFileSync(path.join(store, 'settings.json'), JSON.stringify({ onboarded: true, setupVersion: 2, voice: false, sound: false, panelTour: true, ...settings }));
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, JARVIS_DATA_DIR: data, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, PATH: `${dir}:${process.env.PATH}` };
  for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_(HANDS|AGENT|ONLY_APP)$/.test(k)) delete env[k];
  env.ANTHROPIC_API_KEY = 'stand-in'; env.JARVIS_HANDS = path.join(dir, 'hands.cjs');
  const start = Math.floor(Date.now() / 1000) + 300;
  fs.writeFileSync(env.JARVIS_HANDS, `#!${process.execPath}
const fs = require('node:fs'), a = process.argv.slice(2);
if (a[0] === 'calendar') fs.appendFileSync(${JSON.stringify(ran)}, a[1] + '\\n');
const ev = { id: 'e', title: 'Budget SECRET-4711', start: ${start}, end: ${start + 1800}, allDay: false, people: 3, place: 'Room 2', links: ['https://zoom.us/j/4711'], cancelled: false, declined: false, free: false };
if (a[1] === 'soon') console.log(JSON.stringify({ ok: true, access: ${access}, idle: 1, mic: false, events: ${access} ? [ev] : [] }));
else if (a[1] === 'calendars') console.log(JSON.stringify(${access} ? { ok: true, calendars: [] } : { ok: false, error: "Jarvis isn't allowed to use the calendar." }));
else console.log(JSON.stringify({ ok: true, value: null, app: 'Notes', windows: [], apps: [], controls: [] }));
`, { mode: 0o755 });
  const child = spawn(process.execPath, [fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url))], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  const out = []; let buf = '', err = '';
  child.stderr.on('data', (d) => { err += d; });
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { out.push(JSON.parse(buf.slice(0, i))); } catch { /* not a message */ } buf = buf.slice(i + 1); } });
  const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  const until = async (ok, what) => { for (let i = 0; i < 200; i++) { const v = ok(); if (v) return v; await settle(50); } assert.fail(`timed out waiting for ${what}\n${JSON.stringify(out.slice(-8)).slice(-1500)}\n${err.slice(-1500)}`); };
  const uis = () => out.filter((m) => m.type === 'ui').map((m) => m.msg ?? m), said = () => uis().filter((m) => m.kind === 'say' && /SECRET-4711/.test(m.text)), cards = () => uis().filter((m) => m.kind === 'meeting');
  const state = () => out.filter((m) => m.type === 'panel' && m.msg?.kind === 'state').at(-1)?.msg.state;
  return { child, out, send, until, said, cards, state, calls: () => fs.readFileSync(ran, 'utf8').trim().split('\n').filter(Boolean), saved: () => JSON.parse(fs.readFileSync(path.join(store, 'settings.json'), 'utf8')), dir };
}
const all = [];
try {
  { // Off to start with: the calendar isn't touched. Switched on in the panel: told once, with the card.
    const s = start('on', {}); all.push(s);
    s.send({ type: 'ui_ready' }); s.send({ type: 'panel_open' });
    await s.until(() => s.state(), 'the panel'); assert.deepEqual({ ...s.state().meetings }, { on: false, lead: 10, leads: [5, 10, 15, 30], asking: false, denied: false });
    await settle(1500); assert.deepEqual(s.calls(), []);
    s.send({ type: 'menu', id: 'meetingalerts', via: 'panel' });
    await s.until(() => s.said().length, 'the sentence'); assert.equal(s.calls()[0], 'calendars', 'macOS is asked when it is switched on');
    assert.match(s.said()[0].text, /^Your meeting “Budget SECRET-4711” starts in 5 minutes\.$/);
    const c = s.cards().at(-1); assert.equal(c.items[0].place, 'Room 2'); assert.equal(c.items[0].join, true); assert.ok(!JSON.stringify(s.cards()).includes('zoom.us'));
    assert.equal(s.saved().meetingAlerts, true); assert.equal(s.state().meetings.on, true);
    s.send({ type: 'menu', id: 'meetinglead:30', via: 'panel' }); await s.until(() => s.saved().meetingLead === 30, 'the minutes');
    s.send({ type: 'menu', id: 'meetinglead:7', via: 'panel' }); await settle(1500); assert.equal(s.saved().meetingLead, 30); assert.equal(s.said().length, 1);
    s.send({ type: 'meeting', do: 'dismiss' }); await s.until(() => s.cards().at(-1).items.length === 0, 'the card to go');
    assert.equal(asked, 0, 'nothing went to an AI');
    // Kept out of Jarvis's own log too.
    const logs = fs.readdirSync(s.dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.log')).map((e) => fs.readFileSync(path.join(e.parentPath, e.name), 'utf8')).join('');
    assert.doesNotMatch(logs, /SECRET-4711/);
  }
  { // No permission: it stays off and the page can say why; taken away later: quiet, and the page says so.
    const s = start('no', {}, { access: false }), later = start('later', { meetingAlerts: true }, { access: false }); all.push(s, later);
    for (const x of [s, later]) { x.send({ type: 'ui_ready' }); x.send({ type: 'panel_open' }); }
    await s.until(() => s.state(), 'the panel'); s.send({ type: 'menu', id: 'meetingalerts', via: 'panel' });
    await s.until(() => s.state().meetings.denied, 'the reason'); assert.equal(s.state().meetings.on, false);
    await later.until(() => later.state()?.meetings.denied, 'the reason'); assert.equal(later.state().meetings.on, true); assert.deepEqual([...new Set(later.calls())], ['soon'], 'macOS is never asked by itself');
    assert.deepEqual([later.said(), later.cards()], [[], []]);
  }
  console.log('meetings sidecar tests: passed');
} finally {
  for (const s of all) s.child.kill(); server.close();
  await settle(100); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
}
