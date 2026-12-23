// Running a macro: in order, through the tools it's given; a slow page is waited for; what isn't there any more goes to
// the AI; a no, a stop or the mode ends it. Run: npm test -- macrorun
import assert from 'node:assert/strict';
import { runMacro } from '../../src/core/macrorun.mjs';

const macro = {
  id: 'm1', name: 'Mail', request: 'open Mail and look for cats', finish: null,
  calls: [{ do: 'open', target: 'Mail' }, { do: 'act', app: 'Mail', steps: [{ do: 'click_text', text: 'Search' }, { do: 'fill', field: 'Search', words: [23, 4] }] }, { do: 'act', app: 'Mail', steps: [{ do: 'click_text', text: 'Newest' }] }],
};
/** script: what each act answers (an Error is thrown), the last one repeating. */
function setup(script = ['ok'], o = {}) {
  const calls = [], waits = [];
  let n = 0;
  const deps = {
    open: async (a) => { calls.push(['open', a]); if (o.open) throw o.open; return 'Opened.'; },
    act: async (a) => { calls.push(['act', a]); const r = script[Math.min(n++, script.length - 1)]; if (r instanceof Error) throw r; return r; },
    mode: () => o.mode ?? 'background', sleep: async (ms) => { waits.push(ms); o.onSleep?.(); },
  };
  return { deps, calls, waits };
}
const err = (text, more = {}) => Object.assign(new Error(text), more);

{
  const { deps, calls } = setup();
  assert.deepEqual(await runMacro(macro, deps), { end: 'done' });
  assert.deepEqual(calls, [
    ['open', { target: 'Mail' }],
    ['act', { target: 'Mail', steps: [{ do: 'click_text', text: 'Search' }, { do: 'fill', field: 'Search', text: 'cats' }] }],
    ['act', { target: 'Mail', steps: [{ do: 'click_text', text: 'Newest' }] }],
  ]);
}
// The page is still loading: tried again, only while none of the call has run.
{
  const { deps, calls, waits } = setup([err('Step 1: no visible text "Search" in this window.'), err('No matching window.'), 'ok']);
  assert.equal((await runMacro(macro, deps)).end, 'done');
  assert.equal(calls.length, 5); assert.equal(waits.length, 2);
}
// The button moved or was renamed: over to the AI, with what was done and nothing more.
{
  const { deps, calls } = setup(['ok', err('Step 1: no visible text "Newest" in this window.')]);
  const r = await runMacro(macro, deps);
  assert.equal(r.end, 'ai');
  assert.match(r.note, /open Mail; click “Search”; fill in “Search”/);
  assert.match(r.note, /click “Newest”/);
  assert.ok(calls.length < 12, 'it gives up waiting');
}
// Part of a call ran: never run again.
{
  const { deps, calls } = setup([err('Step 2: no field "Search".', { partial: true })]);
  const r = await runMacro(macro, deps);
  assert.equal(r.end, 'ai'); assert.equal(calls.length, 2);
  assert.match(r.note, /may have run/);
}
{
  const { deps, calls } = setup([err('Step 2: no field "Search".', { done: ['clicked "Search"'] })]);
  assert.equal((await runMacro(macro, deps)).end, 'ai'); assert.equal(calls.length, 2);
}
// They said no, or a rule refused: it ends there. The AI isn't asked to find a way round it.
for (const e of [err('Kenny said no.', { declined: true }), err('Blocked for safety: that spot is on Passwords.'), err('Private mode is on: only Mail.', { refused: true })]) {
  const { deps, calls } = setup([e]);
  const r = await runMacro(macro, deps);
  assert.equal(r.end, 'stopped', e.message); assert.equal(calls.length, 2);
  assert.equal(r.declined, !!e.declined);
}
{ const r = await runMacro(macro, setup(['ok'], { open: err('Blocked for safety: no.') }).deps); assert.equal(r.end, 'stopped'); }
{ const r = await runMacro(macro, setup(['ok'], { open: err('There\'s no app called "Mail"') }).deps); assert.equal(r.end, 'ai'); }
// Stopped while it waits for a page.
{
  const ctl = new AbortController();
  const { deps, calls } = setup([err('Step 1: no visible text "Search"')], { onSleep: () => ctl.abort() });
  assert.deepEqual(await runMacro(macro, deps, ctl.signal), { end: 'stopped', declined: false, why: '' });
  assert.equal(calls.length, 2);
}
// Modes that don't act: said, not done.
for (const mode of ['guide', 'dry-run']) {
  const { deps, calls } = setup(['ok'], { mode });
  const r = await runMacro(macro, deps);
  assert.equal(r.end, 'told'); assert.equal(calls.length, 0);
  assert.match(r.why, /open Mail, click “Search”/);
}
// The mode changed halfway: the rest isn't done.
{
  let mode = 'background';
  const { deps, calls } = setup();
  const r = await runMacro(macro, { ...deps, mode: () => mode, open: async (a) => { mode = 'guide'; return deps.open(a); } });
  assert.equal(r.end, 'stopped'); assert.equal(calls.length, 1);
}
// The mode lowered while a step is going on or a page is waited for: it ends there, whatever the step said.
for (const [mode, answer] of [['dry-run', err('The mode is Dry run now, so the rest was not done.')], ['guide', err('Stopped partway: nothing after that ran.')], ['dry-run', 'Dry run in Mail. Nothing was clicked.']]) {
  let now = 'background';
  const { deps, calls } = setup();
  const r = await runMacro({ ...macro, finish: 'ai' }, { ...deps, mode: () => now, act: async (a) => { calls.push(a); now = mode; if (answer instanceof Error) throw answer; return answer; } });
  assert.equal(r.end, 'stopped', String(answer)); assert.match(r.why, /mode was changed/); assert.equal(calls.length, 2);
}
{
  let now = 'background';
  const { deps, calls } = setup([err('Step 1: no visible text "Search"'), 'Dry run in Mail.'], { onSleep: () => { now = 'dry-run'; } });
  const r = await runMacro(macro, { ...deps, mode: () => now });
  assert.equal(r.end, 'stopped'); assert.equal(calls.length, 2, 'not tried again in a mode that only looks');
}
// The user took the mouse, or the helper was cut off: it ends, in words meant for them.
for (const text of ['Step 1 needs the real mouse, but the user was typing or using the mouse, so I didn\'t take over. Tell them, and offer to finish.', 'Step 2: the user kept using the mouse or keyboard, so I stopped. Tell them.']) {
  const r = await runMacro(macro, setup([err(text)]).deps);
  assert.equal(r.end, 'stopped'); assert.match(r.why, /^You were using the mouse or keyboard/);
}
assert.equal((await runMacro(macro, setup([err('Stopped partway: nothing after that ran.', { partial: true })]).deps)).end, 'stopped');
// "None of that was done" only when that is known.
assert.match((await runMacro(macro, setup([err('Step 1: no visible text "Search"')]).deps)).note, /None of that was done/);
assert.doesNotMatch((await runMacro(macro, setup([err('The helper took too long.')]).deps)).note, /None of that was done/);
// One the AI has to finish.
{
  const r = await runMacro({ ...macro, finish: 'ai' }, setup().deps);
  assert.equal(r.end, 'ai'); assert.match(r.note, /rest/);
}
console.log('macrorun ok');
