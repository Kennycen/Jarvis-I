// Private mode: what is refused while only one app may be used, and that every helper started later knows which one.
// Run: npm test -- privateapp
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkMode, gateTools, modeLine } from '../../src/safety/modes.mjs';
import { checkPrivate, cleanHiddenApps, cleanPrivateApp, hiddenApps, hideApps, privateApp, privateTurn, setPrivateApp } from '../../src/safety/privateapp.mjs';

assert.equal(privateApp(), null, 'off to begin with');
assert.deepEqual(cleanPrivateApp({ id: 'com.apple.Safari', name: 'Safari', more: 1 }), { id: 'com.apple.Safari', name: 'Safari' });
for (const bad of [null, undefined, '', 'Safari', {}, { id: '' }, { id: 'a b', name: 'x' }, { id: 'com.x\n', name: 'x' }, { id: 'com.x' }, { id: 1, name: 'x' }]) assert.equal(cleanPrivateApp(bad), null, JSON.stringify(bad));

const level = (tool, args, more) => checkMode(tool, args, 'background', more).level;
assert.equal(level('open', { target: 'Mail' }), 'safe');
setPrivateApp({ id: 'com.apple.Safari', name: 'Safari' });
assert.equal(process.env.JARVIS_ONLY_APP, 'com.apple.Safari', 'the hands helper is told in its environment');
assert.deepEqual(privateApp(), { id: 'com.apple.Safari', name: 'Safari' });

// Anything that could reach another app is refused, in every mode, and the reason names the app.
for (const mode of ['guide', 'dry-run', 'background', 'drive']) {
  for (const [t, a] of [['open', { target: 'Mail' }], ['open', { target: 'https://example.com' }], ['open', {}], ['run_command', { command: 'ls' }], ['use_connection', { server: 'x' }], ['draw_open', { url: 'https://example.com' }]]) {
    assert.equal(checkMode(t, a, mode).level, 'block', `${t} in ${mode}`);
  }
}
assert.equal(level('use_connection', {}, { reads: true }), 'block', 'a connection that only reads may still read another app');
assert.match(checkMode('open', { target: 'Mail' }, 'background').reason, /Safari/);
assert.match(checkMode('run_command', { command: 'ls' }, 'background').reason, /panel/, 'says where to change it');
// The app itself may be opened, however it is written.
for (const t of ['Safari', 'safari', ' Safari.app ', '/Applications/Safari.app']) assert.equal(level('open', { target: t }), 'safe', t);
assert.equal(level('open', { target: '/Applications/Safari.app', app: 'Terminal' }), 'block', 'opened with another app');
assert.equal(level('open', { target: 'Safari', app: 'Safari' }), 'safe');
for (const t of ['Safari Technology Preview', 'Safar', 'https://safari', '/tmp/Safari.app']) assert.equal(level('open', { target: t }), 'block', t);
// Looking and acting go on: the hands helper keeps them inside that app.
for (const t of ['take_screenshot', 'read_window', 'act_in_app', 'draw', 'web_search', 'read_file', 'write_file']) assert.equal(level(t, {}), 'safe', t);
assert.match(modeLine('background'), /Private mode[^\n]*Safari/);

// A background agent's own process: it refuses from its first moment, from the environment alone.
const probe = `import { checkMode } from ${JSON.stringify(new URL('../../src/safety/modes.mjs', import.meta.url).href)}; process.stdout.write(checkMode('run_command', {}, 'drive').level);`;
assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', probe], { env: process.env }).toString(), 'block', 'an agent started now');

let ran = 0;
const [tool] = gateTools([{ name: 'run_command', execute: async () => { ran++; } }], () => 'drive');
await assert.rejects(tool.execute({ command: 'ls' }), /Private mode/);
setPrivateApp(null);
assert.equal(process.env.JARVIS_ONLY_APP, undefined);
await tool.execute({ command: 'ls' });
assert.equal(ran, 1, 'off again: it runs');
assert.ok(!/Private/.test(modeLine('background')));
assert.equal(checkPrivate('open', { target: 'Mail' }, null).level, 'safe');

// Switched while something is under way: a yes to a question from before doesn't count, and a picture from before isn't used.
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-private-')), fake = path.join(dir, 'hands.mjs'), noop = async () => {};
  fs.writeFileSync(fake, `import fs from 'node:fs'; const a = process.argv.slice(2); fs.writeFileSync(${JSON.stringify(path.join(dir, 'started'))}, a[1] ?? ''); await new Promise((r) => setTimeout(r, 400));
if (a[0] === 'capture') fs.writeFileSync(a[1], 'x'); console.log(JSON.stringify({ ok: true, file: a[1], pixels: [800, 600], bounds: [0, 0, 800, 600] }));`);
  process.env.JARVIS_HANDS = fake;
  const { createTools } = await import('../../src/core/tools.mjs');
  let onAsk = () => {};
  const { tools } = createTools({ allowActions: () => true, ui: () => {}, openUrl: noop, onCommitments: noop, showList: noop, fmtWhen: String, commitmentsText: () => '', userName: 'Ken', workdir: dir, ask: async () => { onAsk(); return 'yes'; } });
  const run = tools.find((t) => t.name === 'run_command'), look = tools.find((t) => t.name === 'take_screenshot');
  fs.writeFileSync(path.join(dir, 'x.txt'), 'hi');
  onAsk = () => setPrivateApp({ id: 'com.apple.Safari', name: 'Safari' });
  await assert.rejects(run.execute({ command: 'rm -f x.txt' }), /Private mode was just switched/);
  assert.ok(fs.existsSync(path.join(dir, 'x.txt')), 'the command did not run');
  setPrivateApp(null);
  if (process.platform === 'darwin') {
    const shot = look.execute({ target: 'screen' });
    const refused = assert.rejects(shot, /Private mode was just switched/);
    while (!fs.existsSync(path.join(dir, 'started'))) await new Promise((r) => setTimeout(r, 20));
    setPrivateApp({ id: 'com.apple.Safari', name: 'Safari' });
    await refused;
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(!fs.existsSync(fs.readFileSync(path.join(dir, 'started'), 'utf8')), 'its file is gone');
    setPrivateApp(null);
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('privateapp tests: passed');

// Hidden apps: every helper started later knows them, and what was started before one was added isn't used any more.
{
  const bank = { id: 'com.example.bank', name: 'My Bank' }, mail = { id: 'com.apple.mail', name: 'Mail' };
  assert.deepEqual(hiddenApps(), []);
  const before = privateTurn();
  hideApps([bank, mail, bank, { id: 'a b', name: 'x' }, null]);
  assert.deepEqual(hiddenApps(), [bank, mail], 'each once, and only real ones');
  assert.equal(process.env.JARVIS_HIDE_APPS, 'com.example.bank,com.apple.mail');
  assert.ok(privateTurn() > before);
  const same = privateTurn(); hideApps([bank, mail]); assert.equal(privateTurn(), same, 'the same list is no change');
  hideApps([bank]); assert.equal(privateTurn(), same, 'showing one again stops nothing');
  hideApps([]); assert.equal(process.env.JARVIS_HIDE_APPS, undefined);
  assert.deepEqual(cleanHiddenApps('x'), []); assert.equal(cleanHiddenApps(Array.from({ length: 80 }, (_, i) => ({ id: `c.${i}`, name: 'x' }))).length, 50);
  const side = fs.readFileSync(new URL('../../src/sidekick.mjs', import.meta.url), 'utf8');
  assert.match(side, /hideApps\(config\.hiddenApps\); \/\/ before any helper starts/);
  assert.match(side, /id\.startsWith\('hide:'\) && MAC && via === 'panel'/, 'only the panel changes it, never the model');
  assert.match(side, /id\.startsWith\('unhide:'\) && MAC && via === 'panel'/);
  assert.match(fs.readFileSync(new URL('../../src/agentrun.mjs', import.meta.url), 'utf8'), /m\?\.t === 'hidden'/, 'working agents hear of it');
  console.log('hidden apps tests: passed');
}
