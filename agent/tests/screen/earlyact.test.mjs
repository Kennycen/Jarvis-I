// The first step of a plan, done while the model still writes the rest: what goes to the helper and when, and that a step
// is never done twice, never asked about early, and never lost. With a fake hands helper. Run: npm test -- earlyact
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (process.platform !== 'darwin') { console.log('early act tests: skipped (macOS only)'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-early-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const log = path.join(dir, 'calls.jsonl'), fake = path.join(dir, 'hands.mjs'), closed = path.join(dir, 'closed');
fs.writeFileSync(fake, `import fs from 'node:fs'; const a = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(a) + '\\n');
const window = { id: 7, app: 'Mail', title: 'Draft', bounds: [0, 0, 800, 600] };
const say = (o) => { console.log(JSON.stringify(o)); process.exit(0); };
if (a[0] !== 'act') say({ ok: true, window, controls: [], texts: [] });
const p = JSON.parse(a[1]), done = [];
if (p.window && fs.existsSync(${JSON.stringify(closed)})) say({ ok: false, error: 'No matching window is open.' });
for (const [at, s] of p.steps.entries()) {
  if (s.text === 'Slow') await new Promise((r) => setTimeout(r, 20000));
  if (s.text === 'Asks' && !(s.said ?? []).length) say({ ok: false, needs: 'yes', kind: 'send', label: 'Asks', at, done, error: 'Stopped before clicking' });
  if (s.text === 'Broken') say({ ok: false, error: 'Step ' + (at + 1) + ': the user kept using the mouse', done });
  if (s.text === 'Gone') say({ ok: false, error: 'Step ' + (at + 1) + ': no visible text "Gone"', done });
  done.push('did ' + s.text);
}
say({ ok: true, done, window, ...(p.more ? {} : { controls: [], texts: [] }) });
`);
process.env.JARVIS_HANDS = fake;
const { createTools } = await import('../../src/core/tools.mjs');
const { setPrivateApp } = await import('../../src/safety/privateapp.mjs');
const noop = async () => {};
function make({ mode = 'background' } = {}) {
  const asked = [], did = [], state = { mode };
  const made = createTools({ allowActions: () => false, mode: () => state.mode, ask: async (o) => { asked.push(o.placeholder); return 'yes'; }, openUrl: noop, onCommitments: noop, showList: noop, fmtWhen: String, commitmentsText: () => '', userName: 'Test', ui: () => {}, onDid: (d) => did.push(d) });
  made.nextTurn(); fs.writeFileSync(log, ''); fs.rmSync(closed, { force: true });
  const act = (steps, target = 'Mail') => made.tools.find((t) => t.name === 'act_in_app').execute({ target, steps }, { toolCallId: 't1' });
  return { ...made, act, asked, did, state, early: (text, target = 'Mail') => made.startEarly({ target, step: c(text) }) };
}
const c = (text) => ({ do: 'click_text', text });
const plans = () => fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x[0] === 'act').map((x) => JSON.parse(x[1]));
const texts = () => plans().map((p) => p.steps.map((s) => s.text));

{ // The first step alone, then the rest on that same window. The model hears of the whole plan as one.
  const t = make();
  assert.equal(t.early('New'), true);
  assert.match(await t.act([c('New'), c('Next'), c('Last')]), /In Mail: did New, did Next, did Last/);
  assert.deepEqual(texts(), [['New'], ['Next', 'Last']]);
  assert.equal(plans()[0].more, true); assert.equal(plans()[0].app, 'Mail'); assert.equal(plans()[1].window, 7);
  assert.deepEqual(t.did, [{ do: 'act', app: 'Mail', steps: [c('New'), c('Next'), c('Last')] }], 'a macro gets all of it');
  assert.equal(await t.earlyNote(), '', 'nothing left to tell');
  // The same plan again in this request: the usual way, so a loop is noticed as before.
  assert.equal(t.early('New'), false); await t.act([c('New'), c('Next')]); assert.deepEqual(texts().at(-1), ['New', 'Next']);
}
{ // It would ask, or the words aren't there: nothing was done, so the plan runs whole and asks as always.
  for (const word of ['Asks', 'Gone']) {
    const t = make(); t.early(word); const r = t.act([c(word), c('Next')]);
    if (word === 'Asks') { await r; assert.equal(t.asked.length, 1); assert.deepEqual(texts(), [['Asks'], ['Asks', 'Next'], ['Asks', 'Next']]); }
    else { await assert.rejects(r, /Step 1: no visible text/); assert.equal(texts().filter((x) => x.length > 1).length, 1); }
  }
  const t = make(); t.early('Asks'); await new Promise((r) => setTimeout(r, 300)); assert.equal(t.asked.length, 0, 'never a question before the plan is there');
}
{ // One click written 40 times in one plan: a few run, and the model is told. A saved macro keeps every step it has.
  const t = make(), many = Array(40).fill(c('Plus'));
  const said = await t.act(many);
  assert.equal(texts()[0].length, 5); assert.match(said, /written 40 times in a row.*did not run/s);
  assert.equal(t.did[0].steps.length, 5, 'a macro gets what really ran');
  await t.tools.find((x) => x.name === 'act_in_app').execute({ target: 'Mail', steps: many.slice(0, 8) }, { toolCallId: 'macro-m1', saved: true });
  assert.equal(texts().at(-1).length, 8);
}
{ // Any other failure is the plan's own: told as it is, and not tried a second time.
  const t = make(); t.early('Broken');
  await assert.rejects(t.act([c('Broken'), c('Next')]), /Step 1: the user kept using the mouse/); assert.deepEqual(texts(), [['Broken']]);
  assert.equal(t.early('New'), false, 'after a failure every plan waits until it is whole');
}
{ // A later step that fails is numbered as in the plan, and a macro knows it stopped halfway.
  const t = make(); t.early('New');
  await assert.rejects(t.act([c('New'), c('Broken')]), /^Error: Step 2: /); assert.deepEqual(t.did, [{ do: 'broke' }]);
}
{ // The window closed after the first step (a dialog): the rest goes to the app's own.
  const t = make(); t.early('OK'); for (const at = Date.now(); !texts().length && Date.now() - at < 5000;) await new Promise((r) => setTimeout(r, 30));
  fs.writeFileSync(closed, ''); assert.match(await t.act([c('OK'), c('Next')]), /did OK, did Next/); assert.equal(plans().at(-1).app, 'Mail');
}
{ // The rest can't be placed (a spot without a screenshot): the model hears that the first step was done, so it isn't repeated.
  const t = make(); t.early('New');
  await assert.rejects(t.act([c('New'), { do: 'click_at', x: 5, y: 5 }]), /screenshot.*did New/s); assert.deepEqual(texts(), [['New']]); assert.deepEqual(t.did, [{ do: 'broke' }]);
}
{ // The plan turned out different: nothing of it runs, and the model hears what was done.
  const t = make(); t.early('New');
  await assert.rejects(t.act([c('Other'), c('Next')]), /did New.*Nothing in this call ran/s); assert.deepEqual(texts(), [['New']]); assert.deepEqual(t.did, [{ do: 'broke' }]);
}
{ // No plan came after all (they said stop, the line dropped): the next message tells the model, once.
  const t = make(); t.early('New'); t.nextTurn(); while (!texts().length) await new Promise((r) => setTimeout(r, 30));
  assert.match(await t.act([c('New'), c('Next')]), /did New, did Next/); assert.deepEqual(texts().at(-1), ['New', 'Next'], 'not taken for the new request\'s own');
  assert.match(await t.earlyNote(), /in Mail: did New/); assert.equal(await t.earlyNote(), '');
}
{ // Stop ends it.
  const t = make(), ctl = new AbortController(), t0 = Date.now(); t.startEarly({ target: 'Mail', step: c('Slow') }, ctl.signal);
  setTimeout(() => ctl.abort(), 300); await t.earlyNote(); assert.ok(Date.now() - t0 < 5000);
}
{ // Only where Jarvis may act by itself, and never outside Private mode's rules.
  for (const mode of ['guide', 'dry-run']) assert.equal(make({ mode }).early('New'), false, mode);
  assert.equal(make({ mode: 'drive' }).early('New'), true);
  setPrivateApp({ id: 'com.apple.Safari', name: 'Safari' }); const t = make(); t.early('New'); await t.act([c('New'), c('Next')]); setPrivateApp(null);
  const one = make(); one.early('New'); assert.equal(one.early('Other'), false, 'one at a time');
  assert.equal(make().startEarly({ target: 'Mail', step: { do: 'click_text', text: 5 } }), false, 'a step that is not one');
}
console.log('early act tests: passed');
