// Running the practice test: every exercise in turn, stopping, a page that isn't open, and when it may start.
// Run: npm test -- run.test
import assert from 'node:assert/strict';
import { CODE, EXERCISES, LONG, SEVENTY_ONE } from '../../src/practice/exercises.mjs';
import { createPractice, whyNot } from '../../src/practice/run.mjs';

const none = { clicks: [], fields: {}, lines: [] };
// A page and hands that do everything right.
const GOT = {
  'longer-label': { ...none, clicks: ['Preview'] }, 'shortcut-label': { ...none, clicks: ['Preview (⌘Enter)'] }, 'half-done': { ...none, clicks: ['Two'] },
  'long-message': { ...none, fields: { Letter: LONG } }, 'typed-message': { ...none, fields: { Note: LONG } },
  'new-line': { ...none, lines: ['Languages: Python', 'Tools: Postman, Jest', 'Concepts: system design', 'Interests: chess'] },
  'read-back': { ...none, fields: { Reply: SEVENTY_ONE } }, code: { ...none, fields: { Code: CODE } }, 'late-2': { ...none, clicks: ['Show results'] }, 'late-6': { ...none, clicks: ['Show results'] }, popup: none,
  'double-click': { ...none, clicks: ['double Notes folder'] }, 'right-click': { ...none, clicks: ['right Notes folder', 'Rename'] }, drag: { ...none, clicks: ['Invoice → Done pile'] },
};
const SAYS = { 'read-back': 'Reply = "…" (all 71 characters)' }, FAILS = { 'half-done': 'No "Plus sign". Steps that already ran: clicked "Two".', popup: 'It is there, but behind a popup ("Welcome").' };
function setup({ got = {}, seen = async () => true, act = null, mode = 'drive' } = {}) {
  const w = { begins: 0, closed: 0, opened: [], logged: [], acted: [], changes: 0, now: '' };
  const server = async () => ({ url: 'http://127.0.0.1:1/x/', show(id) { w.now = id; }, seen, got: (id) => got[id] ?? GOT[id], close: async () => { w.closed++; } });
  w.p = createPractice({
    server, open: (u) => { w.opened.push(u); }, begin: () => { w.begins++; }, log: (...a) => { w.logged.push(a); }, changed: () => { w.changes++; }, settle: 0, mode: () => mode,
    act: async (args, signal) => { w.acted.push([w.now, args]); if (act) await act(w, signal); if (FAILS[w.now]) throw new Error(FAILS[w.now]); return SAYS[w.now] ?? 'done'; },
  });
  return w;
}

{ // All of them, one goes wrong and Jarvis doesn't notice.
  const w = setup({ got: { 'new-line': { ...none, fields: { X: 'left' }, lines: ['Languages: Python', 'something they typed here'] } } });
  assert.deepEqual(w.p.state(), { running: false, note: '', rows: [] });
  await w.p.start();
  const s = w.p.state();
  assert.deepEqual(s.rows.map((r) => r.id), EXERCISES.map((e) => e.id));
  assert.deepEqual(s.rows.filter((r) => r.result !== 'worked'), [{ id: 'new-line', label: EXERCISES[5].label, result: 'false' }]);
  assert.equal(s.running, false); assert.equal(s.note, '13 of 14 worked.');
  assert.equal(w.begins, EXERCISES.length); assert.equal(w.closed, 1, 'the server is closed');
  assert.deepEqual(w.opened, ['http://127.0.0.1:1/x/'], 'one tab');
  assert.deepEqual(w.logged, [['practice_miss', { id: 'new-line', clicks: 0, fields: [4], lines: [17, 25] }], ['practice', { worked: 13, failed: 0, false: 1, ids: ['new-line'] }]], 'counts, names and lengths only');
  assert.deepEqual(w.acted[0], ['longer-label', { target: 'browser', steps: EXERCISES[0].steps }]);
  assert.ok(w.changes > EXERCISES.length, 'the panel hears of each');
}
{ // Background: without the ones that need the real pointer, and it says how to test those.
  const w = setup({ mode: 'background' });
  await w.p.start();
  assert.equal(w.p.state().rows.length, 11); assert.ok(w.acted.every(([id]) => !['double-click', 'right-click', 'drag'].includes(id)));
  assert.equal(w.p.state().note, '11 of 11 worked. Switch to Drive and run it again to test dragging, double clicks and right clicks.');
}
{ // An error is one that Jarvis noticed.
  const w = setup({ got: { 'long-message': none }, act: async (x) => { if (x.now === 'long-message') throw new Error('No field'); } });
  await w.p.start();
  assert.equal(w.p.state().rows[3].result, 'failed');
}
{ // Stopped in the third exercise: at once, that one doesn't count, nothing is logged.
  const w = setup({ act: (x, signal) => (x.now === 'half-done' ? new Promise((_, no) => { signal.addEventListener('abort', () => no(new Error('stopped'))); setTimeout(() => x.p.stop(), 5); }) : null) });
  await w.p.start();
  assert.equal(w.p.state().running, false); assert.equal(w.p.state().rows.length, 2); assert.equal(w.p.state().note, 'Stopped.');
  assert.equal(w.closed, 1); assert.equal(w.logged.length, 0); assert.equal(w.acted.length, 3);
}
{ // The tab was closed, or never opened: it doesn't hang, does nothing in whatever is in front, and can be started again.
  let there = false;
  const w = setup({ seen: async () => there });
  await w.p.start();
  assert.match(w.p.state().note, /practice page isn't open/); assert.equal(w.acted.length, 0); assert.equal(w.closed, 1);
  there = true; await w.p.start();
  assert.equal(w.p.state().rows.length, 14); assert.equal(w.closed, 2);
}
{ // Pressed twice: one test.
  const w = setup();
  await Promise.all([w.p.start(), w.p.start()]);
  assert.equal(w.opened.length, 1);
}
{ // The server can't start: said, and not left running.
  const p = createPractice({ server: async () => { throw new Error('EADDR'); }, open() {}, act: async () => '', begin() {}, log() {}, changed() {}, mode: () => 'drive' });
  await p.start();
  assert.equal(p.state().running, false); assert.match(p.state().note, /couldn't open the practice page/);
}

// When it may start: the first reason counts.
const ok = { mac: true, hands: true, mode: 'drive', privateApp: null, busy: false };
assert.equal(whyNot(ok), ''); assert.equal(whyNot({ ...ok, mode: 'background' }), '');
assert.equal(whyNot({ ...ok, mode: 'guide' }), "Switch to Background or Drive first. In Guide I don't click or type.");
assert.equal(whyNot({ ...ok, mode: 'dry-run' }), "Switch to Background or Drive first. In Dry run I don't click or type.");
assert.equal(whyNot({ ...ok, privateApp: { id: 'a', name: 'A' }, mode: 'guide' }), 'Turn off Private mode first, then start the test.');
assert.equal(whyNot({ ...ok, busy: true }), "I'm still busy with something. Try again when I'm done.");
assert.equal(whyNot({ ...ok, mac: false }), 'This test only works on a Mac for now.'); assert.equal(whyNot({ ...ok, hands: false }), 'This test only works on a Mac for now.');
console.log('practice run tests: passed');
