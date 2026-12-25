// The worked examples the AI learns from must themselves be clean: at the window's size, at its smallest and full screen.
// Run: npm test -- visuals/examples
import assert from 'node:assert/strict';
import { EXAMPLES } from '../../src/visuals/examples.mjs';
import { parseVisual } from '../../src/visuals/parse.mjs';
import { visualPrompt } from '../../src/visuals/prompt.mjs';
import { runInChrome } from './chrome.mjs';

assert.equal(EXAMPLES.length, 3);
const SIZES = [[760, 480], [420, 280], [1400, 840]], read = EXAMPLES.map((e) => ({ ask: e.ask, ...parseVisual(e.answer) }));
for (const e of EXAMPLES) { assert.ok(visualPrompt().includes(e.answer.trim()), e.ask); }
for (const r of read) assert.ok(r.title !== 'Visual' && r.summary.length > 40, r.ask);
const cases = read.flatMap((r) => SIZES.map(([width, height]) => ({ program: r.program, width, height, probe: 'async () => ({ problems: await JarvisKit.checked, steps: JarvisKit.count })' })));
const found = await runInChrome(cases);
if (!found) { console.log('visual examples tests: skipped, no Chrome'); process.exit(0); }
found.forEach((f, i) => assert.deepEqual(f.problems, [], `${read[Math.floor(i / SIZES.length)].title} at ${SIZES[i % SIZES.length].join(' × ')}`));
console.log('visual examples tests: passed');
