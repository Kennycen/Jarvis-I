// What the AI sends back for a visual: a title, a summary and a program, read and checked before a window sees it.
// Run: npm test -- visuals/parse
import assert from 'node:assert/strict';
import { parseVisual } from '../../src/visuals/parse.mjs';

const withProgram = (p) => `TITLE: T\nSUMMARY: S.\n\`\`\`js\n${p}\n\`\`\``;
assert.deepEqual(parseVisual('Sure!\nTITLE: Bubble sort\nSUMMARY: Five numbers.\n```js\nk.text("hi")\n```\nEnjoy'), { title: 'Bubble sort', summary: 'Five numbers.', program: 'k.text("hi")' });
// The ways models write it: bold labels, "javascript", a small sample before the real one.
assert.deepEqual(parseVisual('**TITLE:** Gears\n**SUMMARY:** Two gears.\n```javascript\nk.text(1);\nk.text(2);\n```'), { title: 'Gears', summary: 'Two gears.', program: 'k.text(1);\nk.text(2);' });
assert.equal(parseVisual('```js\nk\n```\n```js\nk.text("the real one")\n```').program, 'k.text("the real one")');
assert.equal(parseVisual('```js\nk.text("x")\n```').title, 'Visual', 'a missing title is no reason to ask again');
assert.equal(parseVisual('TITLE: Zahnräder\nLANG: de\n```js\nk\n```').lang, 'de'); assert.equal(parseVisual('LANG: German!\n```js\nk\n```').lang, undefined);
assert.throws(() => parseVisual('no code'), /one js block/);
assert.throws(() => parseVisual('TITLE: T\n```js\nk.text("a");\nk.te'), /cut off|shorter/, 'an answer that stopped halfway');
assert.throws(() => parseVisual(withProgram('')), /one js block|empty/);
assert.throws(() => parseVisual(withProgram('x'.repeat(40_001))), /40,000/);
assert.throws(() => parseVisual(withProgram('k.text("')), /line 1/, 'a typing mistake is found before a window opens');
assert.throws(() => parseVisual(withProgram('k.text("a");\nlet x = ;')), /line 2/);
// The program comes along, so the AI can be shown what it wrote.
assert.throws(() => parseVisual(withProgram('k.text("')), (e) => e.program === 'k.text("');
// Reading it never runs it.
globalThis.ran = 0; parseVisual(withProgram('globalThis.ran = 1; for (;;) {}')); assert.equal(globalThis.ran, 0);
// The title and summary go to the header and back to the talking AI: one short line each.
const long = parseVisual(`TITLE: ${'a '.repeat(90)}\nSUMMARY: ${'b '.repeat(600)}\n\`\`\`js\nk.text(1)\n\`\`\``);
assert.ok(long.title.length <= 60 && long.summary.length <= 500);
console.log('visual parse tests: passed');
