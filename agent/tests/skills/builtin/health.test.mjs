// computer_health: reads the real commands' output (from a Mac, personal details removed) and says it in plain words.
// Run: npm test -- builtin/health
import assert from 'node:assert/strict';
import { lasts, memoryUsed, parseBattery, parseDf, parseNames, parseSysctl, parseTop, programs, report, skill } from '../../../src/skills/builtin/health.mjs';

const SYSCTL = `hw.memsize: 8589934592
hw.logicalcpu: 8
kern.boottime: { sec = 1796153137, usec = 60882 } Tue Dec  1 14:25:37 2026
kern.memorystatus_vm_pressure_level: 2
`;
const VM = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                     6594.
Pages active:                                  81400.
Pages inactive:                                78630.
Pages speculative:                              2277.
Pages throttled:                                   0.
Pages wired down:                             116908.
Pages purgeable:                                   2.
"Translation faults":                     1535482419.
File-backed pages:                             66715.
Anonymous pages:                               95592.
Pages stored in compressor:                   379823.
Pages occupied by compressor:                 202088.
`;
const DF = `Filesystem   1024-blocks      Used Available Capacity iused     ifree %iused  Mounted on
/dev/disk3s5   239362496 192523192  19111420    91% 2118175 191114200    1%   /System/Volumes/Data
`;
const TOP = `Processes: 536 total, 3 running, 533 sleeping, 3322 threads
CPU usage: 90.45% user, 8.90% sys, 0.65% idle

PID    %CPU MEM
403    99.0 510M

Processes: 536 total, 3 running, 533 sleeping, 3322 threads
CPU usage: 9.4% user, 8.82% sys, 82.12% idle
PhysMem: 7484M used (1790M wired, 2824M compressor), 139M unused.

PID    %CPU MEM
403    33.2 510M
81918  16.8 238M-
0      16.8 83M+
56039  13.2 403M
60470  90.7 4256K+
56073  3.8  1G-
`;
const NAMES = `    0 kernel_task
  403 WindowServer
56039 Google Chrome
81918 Google Chrome Helper (Renderer)
60470 top
56073 Numbers
`;

const sys = parseSysctl(SYSCTL);
assert.deepEqual(sys, { memory: 8589934592, cores: 8, boot: 1796153137, pressure: 2 });
assert.deepEqual(parseSysctl(''), { memory: null, cores: null, boot: null, pressure: null });
// App memory (without what can be thrown away) + wired + compressed, like Activity Monitor's "Memory Used". Not "all but free".
assert.equal(memoryUsed(VM), (95592 - 2 + 116908 + 202088) * 16384);
assert.equal(memoryUsed('nonsense'), null);
assert.deepEqual(parseDf(DF), { total: 239362496 * 1024, free: 19111420 * 1024 });
assert.equal(parseDf(''), null);

assert.deepEqual(parseBattery("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t58%; discharging; 4:47 remaining present: true"), { percent: 58, plugged: false, state: 'discharging', left: '4:47' });
assert.deepEqual(parseBattery("Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t80%; AC attached; not charging present: true"), { percent: 80, plugged: true, state: 'AC attached', left: '' });
assert.deepEqual(parseBattery("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t99%; discharging; (no estimate) present: true"), { percent: 99, plugged: false, state: 'discharging', left: '' });
assert.equal(parseBattery("Now drawing from 'AC Power'\n"), null, 'a Mac with no battery');

const top = parseTop(TOP);
assert.equal(Math.round(top.busy), 18, 'the second sample: the first one counts from long ago');
assert.equal(top.rows.length, 6); assert.deepEqual(top.rows[1], { pid: 81918, cpu: 16.8, mem: 238 * 1024 ** 2 });
assert.equal(parseTop(''), null);
const list = programs(top.rows, parseNames(NAMES), 8);
assert.deepEqual(list.byCpu[0].name, 'the screen itself (WindowServer)');
const chrome = list.byMemory.find((p) => p.name === 'Google Chrome');
assert.equal(chrome.mem, (403 + 238) * 1024 ** 2, 'an app and its helpers count as one'); assert.equal(Math.round(chrome.cpu * 10), 38, 'a share of the whole processor');
assert.ok(![...list.byCpu, ...list.byMemory].some((p) => p.name === 'top'), 'not the command that measures');
assert.equal(list.byMemory[0].name, 'Numbers');

assert.equal(lasts(47 * 60), '47 minutes'); assert.equal(lasts(5 * 3600), '5 hours'); assert.equal(lasts(21.4 * 86400), '21 days'); assert.equal(lasts(86400 * 1.2), '1 day');

const NOW = (1796153137 + 21 * 86400 + 100) * 1000;
const out = { sysctl: SYSCTL, vm_stat: VM, df: DF, pmset: "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t58%; discharging; 4:47 remaining present: true", top: TOP, ps: NAMES };
const envOf = (o = out, more = {}) => ({ platform: 'darwin', now: () => NOW, run: async (cmd) => { const t = o[cmd.split('/').pop()]; return t == null ? { stdout: '', stderr: 'no', err: new Error('no') } : { stdout: t, stderr: '', err: null }; }, ...more });
const said = await skill.execute({}, envOf());
assert.match(said, /Processor: 18% busy/); assert.match(said, /Memory: 6\.3 of 8 GB in use/); assert.match(said, /tight/);
assert.match(said, /Disk: 20 GB free of 245 GB/); assert.match(said, /getting full/); assert.match(said, /Battery: 58%.*4 h 47 min/);
assert.match(said, /21 days/); assert.match(said, /Google Chrome/); assert.match(said, /temperature/i);
assert.ok(said.split('\n').length <= 10, 'a few lines');
// Nothing wrong: no warnings.
const fine = report({ busy: 5, cores: 8, memory: { total: 16 * 1024 ** 3, used: 6 * 1024 ** 3 }, pressure: 1, disk: { total: 5e11, free: 3e11 }, battery: null, up: 7200, byCpu: [], byMemory: [] });
assert.ok(!/tight|full|low|!/i.test(fine)); assert.ok(!/Battery/.test(fine));
assert.match(report({ disk: { total: 2.5e11, free: 4e9 } }), /nearly full/); assert.match(report({ pressure: 4, memory: { total: 8, used: 8 } }), /very short/);
assert.match(report({ battery: { percent: 7, plugged: false, state: 'discharging', left: '' } }), /charger/);
// One command that fails leaves its line out; all of them failing is an error.
assert.match(await skill.execute({}, envOf({ ...out, top: null })), /Memory: 6\.3/);
await assert.rejects(skill.execute({}, envOf({})), /couldn't read/i);
// Other computers: what Node itself knows, and plainly what isn't there.
const win = await skill.execute({}, envOf({}, { platform: 'win32' }));
assert.match(win, /Memory: /); assert.match(win, /aren't available on this computer yet/);
assert.equal(skill.risk, 'read');
console.log('computer health ok');
