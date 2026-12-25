// act_in_app in each mode against a fake hands helper that stops for a yes or the pointer as the real ones do: what is
// asked, what is sent, what a dry run draws, and that Stop ends a plan that is running. Run: npm test -- handsmodes
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (!['darwin', 'win32'].includes(process.platform)) { console.log('hands modes tests: skipped (macOS and Windows only)'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-modes-test-'));
const log = path.join(dir, 'calls.jsonl'), fake = path.join(dir, 'hands.mjs');
// Its rules: "cmd+s" needs the pointer, Return and a "Password" field need a yes, "slow" takes 20 s, "dry-run" only looks.
fs.writeFileSync(fake, `import fs from 'node:fs'; const a = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(a) + '\\n');
const window = { id: 7, app: 'Mail', title: 'Draft', bounds: [0, 0, 800, 600] };
const say = (o) => { console.log(JSON.stringify(o)); process.exit(0); };
if (a[0] === 'calendar') { fs.appendFileSync(${JSON.stringify(log)}, '["waiting"]\\n'); await new Promise((r) => setTimeout(r, 20000)); fs.appendFileSync(${JSON.stringify(log)}, '["wrote"]\\n'); }
if (a[0] === 'locate') say({ ok: true, window });
if (a[0] === 'capture') { fs.writeFileSync(a[1], 'x'); say({ ok: true, window, pixels: [400, 300] }); }
if (a[0] === 'ui' && process.env.FAKE_CONTROLS) say({ ok: true, window, controls: JSON.parse(process.env.FAKE_CONTROLS), texts: [] });
if (a[0] === 'ocr-find') say({ ok: true, matches: a[2] === 'Canvas' ? [{ text: 'Canvas', role: 'text', bounds: [100, 200, 40, 20] }] : [] });
if (a[0] !== 'act') say({ ok: true, window, controls: [], texts: [], note: 'Nothing.' });
const p = JSON.parse(a[1]), done = [];
if (p.mode === 'dry-run') say({ ok: true, dry: true, window, plan: p.steps.map((s, i) => ({ i, do: s.do, label: s.text ?? s.key ?? '', ...(s.do === 'drag' ? { to: { label: s.to.text, bounds: [500, 20, 30, 40] } } : {}), ...(s.do === 'key' ? {} : { bounds: [10 * i, 20, 30, 40] }), ...(s.text === 'Send' ? { asks: true } : {}) })) });
const yes = (s, kind, label) => (s.said ?? []).some((y) => y.kind === kind && y.label === label);
for (const [at, s] of p.steps.entries()) {
  // As the real one: the words asked for can be part of a longer label.
  const label = s.text === 'Delete' ? 'Delete account' : s.text;
  if (s.do === 'click_text' && /^(Delete|Send)/.test(label) && !yes(s, label.split(' ')[0].toLowerCase(), label)) say({ ok: false, needs: 'yes', kind: label.split(' ')[0].toLowerCase(), label, at, done, error: 'Stopped before clicking' });
  if (s.text === 'Canvas') say({ ok: false, at, done, error: 'Step ' + (at + 1) + ': no visible text "Canvas" in Mail. Check the exact words.' });
  if (s.text === 'Setup' && s.how === 'double' && !yes(s, 'run', 'Setup')) say({ ok: false, needs: 'yes', kind: 'run', label: 'Setup', at, done, error: 'Stopped before opening' });
  if (s.key === 'cmd+s' && p.mode === 'background' && !p.borrow) say({ ok: false, needs: 'drive', at, done, error: 'Step needs the mouse' });
  if (s.key === 'return' && !yes(s, 'send', 'Message')) say({ ok: false, needs: 'yes', kind: 'send', label: 'Message', at, done, ...(process.env.FAKE_WHERE ? { where: JSON.parse(process.env.FAKE_WHERE) } : {}), error: 'Stopped before pressing return' });
  if (s.field === 'Password' && !yes(s, 'password', 'Password')) say({ ok: false, needs: 'yes', kind: 'password', label: 'Password', at, done, error: 'Stopped before a password' });
  if (s.field === 'CVV' && !yes(s, 'card', 'CVV')) say({ ok: false, needs: 'yes', kind: 'card', label: 'CVV', at, done, error: 'Stopped before a card' });
  if (s.key === 'cmd+q' && !yes(s, 'quit', '')) say({ ok: false, needs: 'yes', kind: 'quit', label: '', at, done, error: 'Stopped before quitting' });
  if (s.key === 'slow') { console.error('@' + JSON.stringify({ ev: 'pause' })); await new Promise((r) => setTimeout(r, 20000)); }
  done.push(s.do + ' ' + (s.key ?? s.text ?? s.field));
}
say({ ok: true, done, window });
`);
process.env.JARVIS_HANDS = fake;
const { createTools } = await import('../../src/core/tools.mjs');
const noop = async () => {};
function make({ answer = 'yes', mode = 'background', ...more } = {}) {
  const asked = [], ui = [], state = { mode, answer };
  const made = createTools({ allowActions: () => false, mode: () => state.mode, ask: async (o) => { asked.push(o.placeholder); return state.answer; }, openUrl: noop, onCommitments: noop, showList: noop, fmtWhen: String, commitmentsText: () => '', userName: 'Test',
    ui: (m) => { ui.push(m); if (m.e?.type === 'draw') setImmediate(() => made.ink.started(m.e.id, m.e.seg)); }, ...more });
  made.nextTurn();
  fs.writeFileSync(log, '');
  const act = (steps, ctx, target = 'Mail') => made.tools.find((t) => t.name === 'act_in_app').execute({ target, steps }, { toolCallId: 't1', ...ctx });
  return { ...made, act, asked, ui, state };
}
const plans = () => fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((c) => c[0] === 'act').map((c) => JSON.parse(c[1]));

if (process.platform === 'darwin') { // The model's double and right clicks reach the helper; on other steps, and any other word, how is dropped.
  const t = make();
  await t.act([{ do: 'click_text', text: 'A', how: 'right' }, { do: 'click_text', text: 'B', how: 'single' }, { do: 'type', text: 'x', how: 'double' }]);
  assert.deepEqual(plans().at(-1).steps.map((s) => s.how ?? null), ['right', null, null]);
  // Words only the pixels have: the click on them is the same kind of click.
  assert.match(await t.act([{ do: 'click_text', text: 'Canvas', how: 'right' }]), /right-clicked "Canvas" \(read off the screen\)/);
  assert.deepEqual(plans().at(-1).steps, [{ do: 'click_at', x: 120, y: 210, global: true, real: true, how: 'right' }]);
  // Opening something that may be a program: each one is asked about, a yes to one is no yes to the next.
  const u = make();
  await u.act([{ do: 'click_text', text: 'Setup', how: 'double' }]); await u.act([{ do: 'click_text', text: 'Setup', how: 'double' }]);
  assert.equal(u.asked.length, 2); assert.match(u.asked[0], /^Open "Setup" in Mail\? I can't tell whether it's a program\.$/);
}
if (process.platform === 'darwin') { // Dragging: both ends reach the helper as points of the screen, or as the controls that were read.
  const t = make({ mode: 'drive' }), run = (name, args) => t.tools.find((x) => x.name === name).execute(args, { toolCallId: 't2' });
  await run('take_screenshot', { target: 'Mail' });
  await t.act([{ do: 'drag', x: 10, y: 20, to: { x: 100, y: 50, label: 'sneaky' } }]);
  assert.deepEqual(plans().at(-1).steps, [{ do: 'drag', x: 20, y: 40, global: true, to: { x: 200, y: 100 } }], 'only the fields a place has');
  await t.act([{ do: 'drag', text: 'Invoice', x: 1, y: 1, to: { text: 'Done', x: 5, y: 5 } }]);
  assert.deepEqual(plans().at(-1).steps, [{ do: 'drag', text: 'Invoice', to: { text: 'Done' } }], 'words win over a guess in pixels');
  process.env.FAKE_CONTROLS = JSON.stringify([{ id: 1, role: 'button', label: 'Card', bounds: [1, 1, 50, 20] }, { id: 2, role: 'button', label: 'Slot', bounds: [1, 90, 50, 20] }]);
  await run('read_window', { target: 'Mail' });
  // Its words aren't there: the AI and the log hear why, as with click_text.
  const missed = await t.act([{ do: 'drag', text: 'Canvas', to: { text: 'Done' } }]).then(() => null, (e) => e);
  assert.match(missed.message, /no visible text "Canvas" in Mail/); assert.ok(missed.why, 'the reason goes in the log');
  await t.act([{ do: 'drag', id: 1, to: { id: 2 } }]);
  delete process.env.FAKE_CONTROLS;
  const s = plans().at(-1).steps[0];
  assert.deepEqual([s.id, s.label, s.to.id, s.to.label], [1, 'Card', 2, 'Slot']);
  const n = plans().length;
  await assert.rejects(t.act([{ do: 'click_text', text: 'A' }, { do: 'drag', text: 'Invoice' }]), /drag needs to: where to drop it\./);
  assert.equal(plans().length, n, 'nothing ran');
  // A dry run marks both ends with the step's number.
  const d = make({ mode: 'dry-run' });
  assert.match(await d.act([{ do: 'drag', text: 'Invoice', to: { text: 'Done' } }]), /1\. drag "Invoice" to "Done"/);
  assert.deepEqual(d.ui.find((m) => m.e?.type === 'draw').e.beats[0].marks.map((m) => [m.kind, m.n, m.at.rect]), [['num', 1, [0, 20, 30, 40]], ['num', 1, [500, 20, 30, 40]]]);
}
{ // Background: asks for the pointer once, carries on, and keeps that yes for the request but not for the next one.
  const t = make();
  assert.match(await t.act([{ do: 'type', text: 'hi' }, { do: 'key', key: 'cmd+s' }]), /type hi, key cmd\+s/);
  assert.equal(t.asked.length, 1); assert.match(t.asked[0], /in Mail needs your mouse/);
  assert.deepEqual(plans().map((p) => [p.mode, p.borrow ?? false, p.steps.length]), [['background', false, 2], ['background', true, 1]]);
  await t.act([{ do: 'key', key: 'cmd+s' }]);
  assert.equal(t.asked.length, 1, 'same request: not asked again');
  t.nextTurn();
  await t.act([{ do: 'key', key: 'cmd+s' }]);
  assert.equal(t.asked.length, 2, 'the next request asks again');
}
{ // With the rules for what needs no question in front (standingyes.mjs), as the app has it: the pointer isn't asked for, and
  // "Always allow here" lasts into the next request, for that site only.
  const { askUnlessStanding } = await import('../../src/safety/standingyes.mjs');
  const shown = [], kept = [];
  const t = make({ ask: askUnlessStanding({ ask: async (o) => { shown.push(o); return 'always'; }, skip: () => true, standing: () => kept, add: (s) => kept.push(s) }) });
  await t.act([{ do: 'key', key: 'cmd+s' }]);
  assert.equal(shown.length, 0, 'the pointer: not asked');
  process.env.FAKE_WHERE = JSON.stringify({ app: 'Google Chrome', bundle: 'com.google.Chrome', browser: true, site: 'chrome-extension://abc', title: 'Claude' });
  await t.act([{ do: 'key', key: 'return' }]);
  assert.equal(shown.length, 1); assert.match(shown[0].placeholder, /“Claude” extension in Google Chrome/);
  assert.deepEqual(plans().at(-1).steps[0].said, [{ kind: 'send', label: 'Message' }], 'the helper still hears exactly what was allowed');
  t.nextTurn();
  await t.act([{ do: 'key', key: 'return' }]);
  assert.equal(shown.length, 1, 'the next request: not asked again');
  process.env.FAKE_WHERE = JSON.stringify({ app: 'Google Chrome', bundle: 'com.google.Chrome', browser: true, site: 'https://mail.google.com' });
  await t.act([{ do: 'key', key: 'return' }]);
  assert.equal(shown.length, 2, 'another site: asked');
  delete process.env.FAKE_WHERE;
  await t.act([{ do: 'key', key: 'cmd+q' }]).then(() => assert.fail('quit: "always" is no yes where it was not offered'), (e) => assert.equal(e.declined, true));
}
{ // What macros are made of (macros.mjs): each call that worked, with the app it was in; one that stopped halfway; and a no is marked as one.
  const did = [], t = make({ onDid: (d) => did.push(d) });
  await t.act([{ do: 'click_text', text: 'Inbox' }]);
  assert.deepEqual(did, [{ do: 'act', app: 'Mail', steps: [{ do: 'click_text', text: 'Inbox' }] }]);
  t.state.answer = null;
  await assert.rejects(t.act([{ do: 'click_text', text: 'Send' }]), (e) => e.declined === true);
  assert.equal(did.length, 1, 'nothing ran');
  await assert.rejects(t.act([{ do: 'click_text', text: 'Inbox' }, { do: 'click_text', text: 'Send' }]), (e) => e.declined === true);
  assert.deepEqual(did[1], { do: 'broke' });
  t.state.mode = 'guide';
  const { gateTools } = await import('../../src/safety/modes.mjs');
  gateTools(t.tools, () => t.state.mode);
  await assert.rejects(t.act([{ do: 'click_text', text: 'Inbox' }]), (e) => e.refused === true);
}
{ // "Skip Allow prompts" never covers sending, deleting, paying or a password.
  for (const step of [{ do: 'click_text', text: 'Send' }, { do: 'click_text', text: 'Delete' }, { do: 'key', key: 'return' }, { do: 'fill', field: 'Password', text: 'x' }]) {
    const t = make({ answer: null, skipAllow: () => true });
    await assert.rejects(t.act([step]), /said no|didn't answer/, JSON.stringify(step));
    assert.equal(t.asked.length, 1);
  }
}
{ // An instant command is a request of its own: no earlier yes covers it, and its yes covers nothing after it.
  const t = make();
  await t.act([{ do: 'key', key: 'cmd+s' }]); assert.equal(t.asked.length, 1);
  await t.quickAct({ do: 'key', key: 'cmd+s' }); assert.equal(t.asked.length, 2);
  await t.quickAct({ do: 'key', key: 'cmd+s' }); assert.equal(t.asked.length, 3);
}
{ // A built-in ability that asked by itself ("Send this to Ana?") isn't asked twice, and its yes is for that one call:
  // not for another kind of risk, nor for an instant command that comes at the same moment.
  const { z } = await import('zod');
  let during = async () => {};
  const skills = [{ name: 'sender', description: 'x', parameters: z.object({}), risk: 'danger', question: () => 'Send “hi” to Ana?', execute: async (args, env) => {
    const sending = env.act('Mail', args.steps, { approved: 'send' }); await Promise.all([sending, during()]); return 'ok';
  } }];
  const t = make({ builtins: skills }), go = (steps) => t.tools.find((x) => x.name === 'sender').execute({ steps }, { toolCallId: 's1' });
  assert.equal(await go([{ do: 'key', key: 'return' }]), 'ok'); assert.deepEqual(t.asked, ['Send “hi” to Ana?']);
  await go([{ do: 'click_text', text: 'Delete' }]); assert.equal(t.asked.length, 3, 'deleting is something else');
  t.asked.length = 0; during = () => t.quickAct({ do: 'click_text', text: 'Send' });
  await go([{ do: 'key', key: 'return' }]); assert.equal(t.asked.length, 2, 'the instant command asked for itself');
}
{ // Stop ends a helper an ability is waiting for (macOS asking about the calendar), so nothing is written after it.
  const { z } = await import('zod');
  const t = make({ builtins: [{ name: 'cal', description: 'x', parameters: z.object({}), risk: 'read', execute: async (_a, env) => JSON.stringify(await env.hands('calendar', 'add', '{}')) }] });
  const ctl = new AbortController(), t0 = Date.now(), p = t.tools.find((x) => x.name === 'cal').execute({}, { toolCallId: 'c1', signal: ctl.signal });
  while (!fs.readFileSync(log, 'utf8').includes('waiting') && Date.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 30));
  ctl.abort(); await assert.rejects(p, /Stopped/); assert.ok(Date.now() - t0 < 6000); assert.ok(!fs.readFileSync(log, 'utf8').includes('wrote'));
}
{ // Not even "Skip Allow prompts" takes the pointer in Background mode.
  const t = make({ answer: null, skipAllow: () => true });
  await assert.rejects(t.act([{ do: 'key', key: 'cmd+s' }]), /Test said no \(or didn't answer\)/);
  assert.equal(t.asked.length, 1);
}
{ // Drive never asks for the pointer: it has it.
  const t = make({ mode: 'drive' });
  await t.act([{ do: 'key', key: 'cmd+s' }]);
  assert.equal(t.asked.length, 0);
  assert.equal(plans()[0].mode, 'drive');
}
{ // Return in a message box asks; no answer is a no, and nothing after it runs.
  const t = make({ answer: null });
  await assert.rejects(t.act([{ do: 'type', text: 'hi' }, { do: 'key', key: 'return' }, { do: 'key', key: 'tab' }]), /didn't answer.*Done before it: type hi/);
  assert.match(t.asked[0], /^Send this message in Mail\?/);
  assert.equal(plans().length, 1);
}
{ // A password asks and is never in the question; a yes covers that kind there, not another kind.
  const t = make();
  await t.act([{ do: 'fill', field: 'Password', text: 'hunter2' }, { do: 'fill', field: 'Password', text: 'hunter2' }, { do: 'key', key: 'return' }]);
  assert.equal(t.asked.length, 2, 'one for the passwords, one for sending');
  assert.ok(!t.asked.join().includes('hunter2'));
}
{ // Card details and quitting ask too, also with "Skip Allow prompts" on. A macro never keeps what went into a card field.
  const did = [], t = make({ allowActions: () => true, skipAllow: () => true, onDid: (d) => did.push(d) });
  await t.act([{ do: 'fill', field: 'CVV', text: '123' }, { do: 'key', key: 'cmd+q' }]);
  assert.equal(t.asked.length, 2);
  assert.match(t.asked[0], /^Type card, bank or security code details in Mail\?/); assert.ok(!t.asked[0].includes('123'));
  assert.match(t.asked[1], /^Quit Mail\? Anything you haven't saved there could be lost\.$/);
  assert.deepEqual(did[0], { do: 'secret' });
}
{ // What only Jarvis may say (this was allowed, this is that control) can't come from the model.
  const t = make({ answer: null });
  await assert.rejects(t.act([{ do: 'key', key: 'return', confirmed: true, said: [{ kind: 'send', label: 'Message' }] }]), /didn't answer/);
  assert.deepEqual(plans()[0].steps, [{ do: 'key', key: 'return' }]);
}
{ // The question names the button that was found, not the model's words for it.
  const t = make({ answer: null });
  await assert.rejects(t.act([{ do: 'click_text', text: 'Delete' }]), /didn't answer/);
  assert.match(t.asked[0], /^Click "Delete account"/);
}
{ // Without a known app a yes covers one step, so two risky clicks are two questions.
  const t = make();
  await t.act([{ do: 'click_text', text: 'Delete draft' }, { do: 'click_text', text: 'Delete' }], {}, 'front');
  assert.deepEqual(t.asked.map((q) => /"(.*?)"/.exec(q)[1]), ['Delete draft', 'Delete account']);
  assert.ok(!t.asked.join().includes('covers'));
}
{ // Dry run: nothing is asked or done; the places are numbered on screen, and the words say what it would do.
  const t = make({ mode: 'dry-run' });
  const r = await t.act([{ do: 'click_text', text: 'To' }, { do: 'click_text', text: 'Send' }, { do: 'key', key: 'return' }]);
  assert.match(r, /Nothing was clicked or typed/); assert.match(r, /2\. click "Send" \(would ask first\)/);
  assert.equal(t.asked.length, 0);
  assert.deepEqual(plans().map((p) => p.mode), ['dry-run']);
  const marks = t.ui.find((m) => m.e?.type === 'draw').e.beats[0].marks;
  assert.deepEqual(marks.map((m) => [m.kind, m.n, m.at.rect]), [['num', 1, [0, 20, 30, 40]], ['num', 2, [10, 20, 30, 40]]]);
  // An app that isn't open is not opened, and other tools say what they would have done.
  await assert.rejects(t.tools.find((x) => x.name === 'open').execute({ target: 'Notes' }, { toolCallId: 'o' }), /I would have opened Notes/);
}
{ // Guide: nothing reaches the helper; looking still works. A change of mode counts from the next call.
  const t = make({ mode: 'guide' });
  await assert.rejects(t.act([{ do: 'click_text', text: 'To' }]), /Guide mode is on/);
  assert.equal(plans().length, 0);
  assert.match(await t.tools.find((x) => x.name === 'read_window').execute({ target: 'front' }, { toolCallId: 'r' }), /Mail/);
  t.state.mode = 'background';
  assert.match(await t.act([{ do: 'click_text', text: 'To' }]), /click_text To/);
}
{ // Stop: the running helper ends at once, and the plan says it was cut short. Its pause shows on screen meanwhile.
  const t = make();
  const t0 = Date.now(), run = t.act([{ do: 'key', key: 'slow' }]).then(() => 'finished', (e) => e.message);
  while (!t.ui.some((m) => m.kind === 'hands' && m.paused)) await new Promise((r) => setTimeout(r, 20));
  assert.equal(t.stopHands(), true);
  assert.match(await run, /Stopped partway/);
  assert.ok(Date.now() - t0 < 5000, 'long before its 20 seconds were up');
  assert.deepEqual(t.ui.filter((m) => m.kind === 'hands').at(-1), { kind: 'hands', on: false });
  assert.equal(t.stopHands(), false, 'nothing left to stop');
}
if (process.platform !== 'win32') { // Stop ends a command with everything it started, not only its shell.
  const running = (what) => execFileSync('ps', ['-axo', 'command='], { encoding: 'utf8' }).split('\n').some((l) => l.trim() === what);
  const until = async (f, what) => { for (let i = 0; i < 60; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 50)); } assert.fail(what); };
  await Promise.all(['stopCommands', 'abort'].map(async (how, i) => {
    const child = `sleep 8.${process.pid}${i + 1}`, c = new AbortController(); // a length nobody else uses, to find it by
    const t = make({ allowActions: () => true, ask: async () => 'yes' });
    const run = t.tools.find((x) => x.name === 'run_command').execute({ command: `${child} & wait` }, { toolCallId: 'c', signal: c.signal }).then(() => 'finished', (e) => e.message);
    await until(() => running(child), `${how}: the command never started`);
    if (how === 'abort') c.abort(); else assert.equal(t.stopCommands(), true);
    assert.notEqual(await run, 'finished');
    await until(() => !running(child), `${how}: what the command started is still running`);
  }));
}
fs.rmSync(dir, { recursive: true, force: true });
console.log('hands modes tests: passed');
