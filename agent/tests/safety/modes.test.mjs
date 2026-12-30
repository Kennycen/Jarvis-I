// The four modes: what each lets a tool do, that a tool nobody has looked at is refused in the careful ones, and that
// the gate wraps every tool once. Run: npm test -- modes
import assert from 'node:assert/strict';
import { ASK, BLOCK, SAFE } from '../../src/safety/safety.mjs';
import { DEFAULT_MODE, MODES, checkMode, cleanMode, gateTools, isStronger, modeLine } from '../../src/safety/modes.mjs';

assert.deepEqual(MODES.map((m) => m.id), ['guide', 'dry-run', 'background', 'drive'], 'weakest first');
assert.equal(DEFAULT_MODE, 'background');
for (const bad of [null, undefined, '', 'DRIVE', 'root', {}, '__proto__']) assert.equal(cleanMode(bad), 'background', `${bad} falls back to Background`);
assert.ok(isStronger('drive', 'background') && isStronger('background', 'guide') && !isStronger('guide', 'drive') && !isStronger('drive', 'drive'));

const level = (tool, args, mode, more) => checkMode(tool, args, mode, more).level;
const acts = ['act_in_app', 'open', 'write_file', 'run_command', 'send_agent', 'add_connection', 'remove_connection', 'phone_tap'];
for (const t of acts) {
  assert.equal(level(t, {}, 'guide'), BLOCK, `${t} in Guide`);
  assert.equal(level(t, {}, 'background'), SAFE, `${t} in Background`);
  assert.equal(level(t, {}, 'drive'), SAFE, `${t} in Drive`);
}
// A visual opens a window of ours and touches nothing else: every mode has it.
for (const m of ['guide', 'dry-run', 'background', 'drive']) assert.equal(level('show_visual', { op: 'show', what: 'x' }, m), SAFE, `show_visual in ${m}`);
// So do the live cameras.
for (const m of ['guide', 'dry-run', 'background', 'drive']) assert.equal(level('world_cameras', { op: 'show', place: 'x' }, m), SAFE, `world_cameras in ${m}`);
// Dry-run: only the app plan goes on, to the helper, which finds the places and touches nothing.
for (const t of acts.filter((x) => x !== 'act_in_app')) assert.equal(level(t, {}, 'dry-run'), BLOCK, `${t} in Dry-run`);
assert.equal(level('act_in_app', {}, 'dry-run'), SAFE);
assert.match(checkMode('run_command', { command: 'rm a.txt' }, 'dry-run').reason, /rm a\.txt/, 'a dry run says what it would have done');
assert.match(checkMode('open', { target: 'Safari' }, 'dry-run').reason, /Safari/);
assert.match(checkMode('write_file', { path: 'a.txt', content: 'my secret' }, 'dry-run').reason, /a\.txt/);
assert.ok(!checkMode('write_file', { path: 'a.txt', content: 'my secret' }, 'dry-run').reason.includes('secret'));

// Looking, talking and Jarvis' own notes work in every mode.
for (const { id } of MODES) for (const t of ['take_screenshot', 'read_window', 'draw', 'read_file', 'web_search', 'remember_commitment', 'about_jarvis', 'set_mode']) assert.equal(level(t, {}, id), SAFE, `${t} in ${id}`);
// A connected app's tool: reading is fine, anything else isn't.
assert.equal(level('use_connection', {}, 'guide', { reads: true }), SAFE);
assert.equal(level('use_connection', {}, 'guide', { reads: false }), BLOCK);
assert.equal(level('use_connection', {}, 'guide'), BLOCK, 'not known to only read');
assert.equal(level('use_connection', {}, 'background'), SAFE);
// A tool nobody put on the list: refused where nothing may act.
assert.equal(level('launch_rocket', {}, 'guide'), BLOCK);
assert.equal(level('launch_rocket', {}, 'dry-run'), BLOCK);
assert.equal(level('launch_rocket', {}, 'background'), SAFE);
assert.notEqual(level('constructor', {}, 'guide'), SAFE);
assert.equal(level('act_in_app', {}, 'nonsense'), SAFE, 'an unknown mode is Background');
assert.equal(ASK, 'ask');

// The gate: stops the call before the tool runs, follows a change at once, and never wraps twice.
let mode = 'guide', ran = 0;
const tools = [{ name: 'run_command', execute: async () => { ran++; return 'done'; } }, { name: 'read_file', execute: async () => 'text' }, { name: 'plain' }];
gateTools(tools, () => mode); gateTools(tools, () => mode);
await assert.rejects(tools[0].execute({ command: 'ls' }), /Guide/);
assert.equal(ran, 0);
assert.equal(await tools[1].execute({}), 'text');
mode = 'background';
assert.equal(await tools[0].execute({ command: 'ls' }), 'done');
assert.equal(ran, 1, 'wrapped once');

// Every real tool is known to the modes, so none is refused in Guide by accident.
const { createTools } = await import('../../src/core/tools.mjs');
const noop = async () => {};
const made = createTools({ allowActions: () => true, ui: () => {}, ask: noop, openUrl: noop, onCommitments: noop, showList: noop, fmtWhen: String, commitmentsText: () => '', userName: 'Test', focus: { start: noop, stop: noop } });
const { createMcpTools } = await import('../../src/connections/mcp.mjs');
const names = [...made.tools, ...createMcpTools({ mcp: {}, ask: noop, isYes: () => false, checkCall: () => ({}) })].map((t) => t.name);
for (const n of names) assert.ok(!/isn't on the list/.test(checkMode(n, {}, 'guide').reason ?? ''), `${n}: add it to modes.mjs`);

for (const { id, label } of MODES) assert.match(modeLine(id), new RegExp(label), `${id} tells the model which mode it is in`);
console.log('modes tests: passed');
