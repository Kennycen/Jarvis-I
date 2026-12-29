// A card with sections: a headline, a few sentences and where it is from, for the news and for research. What the draw tool
// takes, and that the overlay draws it with links that work. Run: npm test -- sectioncard
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DrawArgs, checkDraw } from '../../src/screen/draw.mjs';

const card = (m) => ({ beats: [{ say: '', marks: [{ kind: 'card', ...m }] }] });
const one = { title: 'Storm hits the coast', text: 'Three people died.', from: 'NPR, 2 hours ago', url: 'https://npr.org/a' };
assert.ok(DrawArgs.safeParse(card({ heading: 'News', sections: [one, { title: 'Only a headline' }] })).success);
assert.ok(!DrawArgs.safeParse(card({ heading: 'News', sections: Array(9).fill(one) })).success, 'at most eight');
assert.deepEqual(checkDraw(card({ sections: [one] })), [], 'sections are enough by themselves');
assert.match(checkDraw(card({})).join(), /text, heading or sections/);
assert.match(checkDraw(card({ sections: [{ ...one, url: 'javascript:alert(1)' }] })).join(), /section 1: url/, 'only links to web pages');

const ink = readFileSync(new URL('../../../apps/desktop/ui/overlay/ink.js', import.meta.url), 'utf8');
assert.match(ink, /m\.sections/); assert.match(ink, /kind: 'link', url: s\.url/);
console.log('section card ok');
