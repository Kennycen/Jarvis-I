// What the AI is told when it makes a visual: every part of the kit, and only those; every rule for a clear one.
// Run: npm test -- visuals/prompt
import assert from 'node:assert/strict';
import { visualInput, visualPrompt } from '../../src/visuals/prompt.mjs';
import { runInChrome } from './chrome.mjs';

const prompt = visualPrompt();
// The rules, as the design has them (docs/superpowers/specs/2026-12-24-visuals-on-the-spot-design.md).
for (const rule of [/thing itself/i, /not a flowchart about/i, /small, real example/i, /one idea per step/i, /one short line/i, /colou?r.*only.*mean/i, /more steps or a control/i, /never.*more on screen/i, /language of the request/i, /(don't|never) (invent|make up)/i, /140 letters/, /at most 60 steps/i]) assert.match(prompt, rule);
assert.ok(prompt.length < 9000, `${prompt.length} letters: it's sent every time`);

// Only what it was given: what to show, never who asked or what else was said.
const all = { what: 'WHAT', goal: 'GOAL', facts: 'FACTS', change: 'CHANGE', before: 'BEFORE', problems: ['ONE', 'TWO'] };
const full = visualInput(all);
for (const v of Object.values(all).flat()) assert.ok(full.includes(v), v);
assert.equal(visualInput({ what: 'Bubble sort' }).trim(), visualInput({ what: 'Bubble sort', goal: '', facts: undefined }).trim());
assert.doesNotMatch(visualInput({ what: 'Bubble sort' }), /undefined|null|goal|facts|problem|program now/i);
assert.match(visualInput({ what: 'x', before: 'k.text(1)', problems: ['Step 1: “a” is cut off.'] }), /Step 1: “a” is cut off\.[\s\S]*whole program/i);

const found = await runInChrome([{ program: `
  const own = (o) => Object.keys(Object.getOwnPropertyDescriptors(o)); const all = { k: own(k) };
  all.cells = own(k.cells([1])); all.boxes = own(k.boxes([{ id: 1, text: 'a' }])); all.chart = own(k.chart({ kind: 'bars', x: [1], series: [{ name: 'a', values: [1] }] }));
  all.timeline = own(k.timeline([{ when: 1, text: 'a' }])); all.text = own(k.text('a')); all.formula = own(k.formula('a'));
  const s = k.scene({}); all.scene = own(s); all.shape = own(s.circle({ x: 9, y: 9 })); window.KIT = all;`, probe: 'async () => window.KIT' }]);
if (found) {
  const kit = found[0], said = [...prompt.matchAll(/\bk\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual(kit.k.filter((n) => !said.includes(n)), [], 'in the kit, not in the prompt');
  assert.deepEqual([...new Set(said)].filter((n) => !kit.k.includes(n)), [], 'in the prompt, not in the kit');
  assert.deepEqual(kit.scene.filter((n) => !new RegExp(`\\bs\\.${n}\\(`).test(prompt)), []);
  assert.deepEqual([...new Set([...prompt.matchAll(/\bs\.(\w+)\(/g)].map((m) => m[1]))].filter((n) => !kit.scene.includes(n)), []);
  for (const [thing, names] of Object.entries(kit)) if (!['k', 'scene'].includes(thing)) for (const n of names) assert.match(prompt, new RegExp(`\\.${n}\\b`), `${thing}.${n}`);
} else console.log('no Chrome: the kit was not compared');
assert.match(prompt, /what moves or comes later needs a free place/i);
assert.match(prompt, /turn in degrees: 360 is once round/, 'gemini-3.8-flash counted turns, and its gears stood still');
console.log('visual prompt tests: passed');
