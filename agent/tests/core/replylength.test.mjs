// How long a reply is: decided by what was asked, not by one limit for everything. Regression: "one to three short
// sentences" stood in the bubble style, the voice style, the Live rules and in what draw, news, research and
// show_visual answer, so a summary was as short as a yes, and "tell me more" was as short again.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LENGTH, LENGTH_LITE } from '../../src/core/replylength.mjs';
import { liteSystem } from '../../src/core/lite.mjs';
import { LIVE_GUIDANCE } from '../../src/voice/livebrain.mjs';

const read = (p) => readFileSync(fileURLToPath(new URL(`../../src/${p}`, import.meta.url)), 'utf8');
const side = read('sidekick.mjs'), tools = read('core/tools.mjs');
const line = (start) => { const l = LENGTH.split('\n').find((x) => x.startsWith(start)); assert.ok(l, `a rule for: ${start}`); return l; };

// Each kind of request has a length of its own, and the short ones stay short.
assert.match(LENGTH, /^Length:.*every message.*never by how long your last replies were/, 'decided afresh each time');
assert.match(line('- Something to do'), /one or two sentences/);
assert.match(line('- A summary'), /read all of it first/i);
assert.match(line('- A summary'), /never more than half as long as what it sums up/, 'a real AI retold a 300 word article in 250');
assert.match(line('- An explanation'), /4 to 8 sentences/);
// Regression: with sentences alone, a real AI gave 300 words (two minutes out loud) for an article. Words hold better.
for (const start of ['- A summary', '- An explanation', '- "Tell me more"']) assert.match(line(start), /about \d+ words/, `${start}: in words too`);
// "Tell me more" has to bring more, and new things.
const more = line('- "Tell me more"');
assert.match(more, /at least twice as long/); assert.match(more, /never the same points in other words/i); assert.match(more, /read the article or page itself/); assert.match(more, /nothing more in it[^.]*research/, 'else it reads the same page again and repeats it');
// What they ask for in words wins.
assert.match(line('- A length they name'), /wins/);
assert.match(LENGTH, /never padding/);

// Every way of talking gets the rules, and no other line caps every reply.
const stable = side.slice(side.indexOf('const stablePrompt = () =>'), side.indexOf('// Made once per request.'));
assert.match(stable, /\$\{replyStyle\(\)\}\$\{LENGTH\}/, 'Classic and Live: in the main prompt, after the reply style');
for (const [name, text] of [['sidekick.mjs', side], ['livebrain.mjs', LIVE_GUIDANCE], ['Lite, typed', liteSystem({ voice: false })], ['Lite, spoken', liteSystem({ voice: true })]]) {
  assert.doesNotMatch(text, /one to three (short )?sentences/i, `${name}: no cap for every reply`);
}
assert.match(LIVE_GUIDANCE, /as long as the Length rules say/);
for (const voice of [true, false]) assert.ok(liteSystem({ voice }).includes(LENGTH_LITE), 'Lite has the short version');
assert.ok(LENGTH_LITE.length < 600, 'Lite is for small models');
assert.doesNotMatch(side, /while you say the short version/, 'an explanation with a drawing is still an explanation');

// What the tools say right before the reply is written counts most, so none of them asks for the short version.
const heard = tools.slice(tools.indexOf('const heard = '), tools.indexOf('// A quiz is answered on screen'));
assert.equal(heard.split('${LEFT_OUT}').length, 3, 'after a drawing, in both ways: what it left out is still said');
assert.match(tools, /const LEFT_OUT = '[^\n]*explanation or a summary[^\n]*Length rules/);
for (const f of ['skills/builtin/news.mjs', 'skills/builtin/research.mjs']) {
  assert.doesNotMatch(read(f), /short version/, f);
  assert.match(read(f), /Length rules/, f);
}
assert.doesNotMatch(read('visuals/tool.mjs'), /add one or two sentences/);
console.log('replylength ok');
