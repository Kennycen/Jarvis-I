// What a visual can show besides cells: boxes with lines, charts, a timeline, formulas and a scene of moving shapes.
// Measured in a real browser, as they stand on the page. Run: npm test -- visuals/things
import assert from 'node:assert/strict';
import { runInChrome } from './chrome.mjs';

const problems = 'await JarvisKit.checked';
const R = 'const R = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, all = (q) => [...document.querySelectorAll(q)];';
const SORT = `const b = k.boxes([['a', 'Start: unsorted list'], ['b', 'Set swapped = false'], ['c', 'Look at first pair'], ['d', 'Left > right?'], ['e', 'Swap them'], ['f', 'Move to next pair'], ['g', 'End of list?'], ['h', 'Any swaps this pass?'], ['i', 'List is sorted']].map(([id, text]) => ({ id, text })),
  [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e', 'yes'], ['d', 'f', 'no'], ['e', 'f'], ['f', 'g'], ['g', 'd', 'no'], ['g', 'h', 'yes'], ['h', 'b', 'yes'], ['h', 'i', 'no']].map(([from, to, label]) => ({ from, to, label })), { dir: 'down' });`;
// Every line as it is on the page, a point each 2 px, against every box and every word beside a line.
const LINES = `async () => { ${R}
  const boxes = all('.boxes [data-box] > rect').map(R), words = all('.boxes .said').map(R), hits = []; let straight = 0, bent = 0, far = 0;
  for (const p of all('.boxes path[data-from]')) { const m = p.getScreenCTM(), L = p.getTotalLength(); let was = null;
    for (let d = 0; d <= L; d += 2) { const q = p.getPointAtLength(d).matrixTransform(m); far = Math.max(far, q.x);
      if (was) (Math.abs(q.x - was.x) < 0.05 || Math.abs(q.y - was.y) < 0.05) ? straight++ : bent++; was = q;
      for (const [what, list] of [['box', boxes], ['words', words]]) for (const b of list) if (q.x > b.x + 1 && q.x < b.r - 1 && q.y > b.y + 1 && q.y < b.b - 1) hits.push(p.dataset.from + '→' + p.dataset.to + ' in ' + what); } }
  return { boxes: boxes.length, lines: all('.boxes path[data-from]').length, words: words.length, hits: [...new Set(hits)], straight: straight / (straight + bent), outside: far > Math.max(...boxes.map((b) => b.r)), problems: ${problems} }; }`;
const GERMAN = "k.boxes([{ id: 1, text: 'Donaudampfschifffahrtsgesellschaft' }, { id: 2, text: 'Rechtsschutzversicherung prüfen' }, { id: 3, text: 'مرحبا بالعالم العربي' }], [{ from: 1, to: 2, label: 'Genehmigung' }, { from: 2, to: 3, label: 'نعم' }])";

const MONTHS = "['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']";
// The names under a chart, and how many of them touch.
const UNDER = `async () => { ${R} const n = all('.chart .name'), b = n.map(R); return { names: n.map((e) => e.textContent), touch: b.filter((p, i) => b.some((q, j) => j > i && Math.abs(p.y - q.y) < 4 && p.x < q.r && q.x < p.r)).length, problems: ${problems} }; }`;
const cases = {
  sort: { width: 760, height: 860, program: SORT, probe: LINES },
  sortWide: { width: 1700, height: 420, program: SORT, probe: LINES },
  // The size of the window as it opens: five boxes and a loop fit, in the way they were asked for or turned.
  five: { width: 760, height: 480, program: "k.boxes(['Ask', 'Write', 'Check', 'Good?', 'Show'].map((text, id) => ({ id, text })), [{ from: 0, to: 1 }, { from: 1, to: 2 }, { from: 2, to: 3 }, { from: 3, to: 1, label: 'no' }, { from: 3, to: 4, label: 'yes' }]); k.step('One.');", probe: LINES },
  german: { width: 420, height: 320, lang: 'de', program: `${GERMAN};`, probe: `async () => ${problems}` },
  germanSteps: { width: 420, height: 320, lang: 'de', program: `const b = ${GERMAN}; k.step('Zuerst die Genehmigung.', () => b.mark(1, 'look')); k.step('Dann weiter.', () => b.send(1, 2));`, probe: `async () => ${problems}` },
  boxMarks: { program: "const b = k.boxes([{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], [{ from: 'a', to: 'b' }]); k.step('One.', () => { b.mark('a', 'warn'); b.send('a', 'b'); }); k.step('Two.');",
    probe: "async () => { const m = () => [document.querySelector('.boxes [data-mark]')?.dataset.mark ?? '', document.querySelector('.boxes [data-box] .sign').textContent, document.querySelectorAll('.boxes [data-sent]').length]; JarvisKit.go(0, true); const moving = document.getAnimations().length, a = m(); JarvisKit.go(1); return { a, moving, b: m() }; }" },
  boxStill: { reduced: true, program: "const b = k.boxes([{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], [{ from: 'a', to: 'b' }]); k.step('One.', () => b.send('a', 'b')); k.step('Two.');", probe: "async () => { JarvisKit.go(1); JarvisKit.go(0, true); return [document.getAnimations().length, document.querySelectorAll('.boxes [data-sent]').length]; }" },

  bars: { program: "const c = k.chart({ kind: 'bars', x: ['North', 'South', 'West'], series: [{ name: 'Sales', values: [12000, 15000, 30000] }], unit: '€' }); k.step('One.', () => c.mark(2, 'look')); k.step('Two.', () => c.set([{ name: 'Sales', values: [24000, 15000, 30000] }]));",
    probe: `async () => { ${R} const read = () => all('.chart .barr').map(R), text = all('.chart text').map((e) => e.textContent); JarvisKit.go(0); const a = read(), marked = all('.chart .barr').map((e) => e.dataset.mark ?? ''), said = all('.chart .worth').map((e) => e.textContent); JarvisKit.go(1); return { a, b: read(), marked, said, text, name: document.querySelector('.chart svg').getAttribute('aria-label'), problems: ${problems} }; }` },
  line: { program: "k.chart({ kind: 'line', x: Array.from({ length: 31 }, (_, i) => 1995 + i), series: [{ name: 'Paid in', values: Array.from({ length: 31 }, (_, i) => 1000 + 100 * i) }, { name: 'With interest', values: Array.from({ length: 31 }, (_, i) => (i === 4 ? null : Math.round(1000 * 1.08 ** i * 10))) }], unit: '$' });",
    probe: `async () => { ${R} return { lines: all('.chart [role=img] .curve').length, dashes: all('.chart [role=img] .curve').map((e) => getComputedStyle(e).strokeDasharray), key: all('.chart .key > span').map((e) => e.textContent.trim()).filter(Boolean), text: all('.chart text').map((e) => e.textContent), problems: ${problems} }; }` },
  barsLess: { program: "k.chart({ kind: 'bars', x: ['Up', 'Down'], series: [{ name: 'Change', values: [4, -2] }], unit: '%' });", probe: `async () => { ${R} const [a, b] = all('.chart .barr').map(R); return { up: a.h / b.h, meet: Math.abs(a.b - b.y) < 1.5, problems: ${problems} }; }` },
  barsNarrow: { width: 420, height: 320, lang: 'de', program: "k.chart({ kind: 'bars', x: ['Lebensversicherung', 'Haftpflicht', 'Kraftfahrzeugversicherung', 'Hausrat'], series: [{ name: 'Beitrag', values: [120, 80, 410, 95] }, { name: 'Vorjahr', values: [118, 82, 390, 96] }], unit: '€' }); k.step('Die Beiträge im Vergleich.');", probe: `async () => ${problems}` },

  // As big as fits, and still clear of the window's edge.
  marked: { program: "const x = Array.from({ length: 31 }, (_, i) => 2000 + i); k.chart({ kind: 'line', x, series: [{ name: 'A', values: x.map((_, i) => 1000 + i * 1200) }, { name: 'B', values: x.map((_, i) => 1000 + i * 1330) }] }).mark(15, 'look');", probe: `async () => { ${R} const p = all('.chart .point[data-mark]').map(R); return [p.length, all('.chart .worth').map(R).some((w) => p.some((q) => Math.min(w.r, q.r) - Math.max(w.x, q.x) > 1 && Math.min(w.b, q.b) - Math.max(w.y, q.y) > 4))]; }` },
  timeline: { program: "const t = k.timeline([{ when: '1903', text: 'First powered flight' }, { when: '1969', text: 'People walk on the Moon' }]); k.step('One.', () => t.mark(1, 'look')); k.step('Two.');", probe: `async () => { JarvisKit.go(0); return { items: [...document.querySelectorAll('.timeline li')].map((e) => [e.querySelector('.when').textContent, e.querySelector('.what').textContent, e.dataset.mark ?? '']), problems: ${problems} }; }` },

  formula: { program: "k.formula('A = P(1 + r/n)^(n t)'); k.formula('1/2 * x^2 + sqrt(x) - 2 pi r_1'); k.formula('sum_(i=1)^n i = (n(n+1))/2');",
    probe: `async () => ({ html: [...document.querySelectorAll('math')].map((e) => e.innerHTML), space: document.querySelector('math').namespaceURI, problems: ${problems} })` },
  formulaSmall: { width: 420, height: 260, program: "k.formula('A = P(1 + r/n)^(n t)'); k.step('Interest on interest.');", probe: `async () => ${problems}` },

  scene: { program: "const s = k.scene({ width: 100, height: 60 }); const sun = s.circle({ x: 50, y: 30, r: 8, text: 'Sun' }); const p = s.circle({ x: 80, y: 30, r: 3 }); s.arrow({ from: [60, 30], to: [75, 30] }); s.label('Light', { x: 67, y: 24 }); s.box({ x: 14, y: 50, width: 24, height: 12, text: 'Space' }); s.svg('<g><rect x=\"-3\" y=\"-3\" width=\"6\" height=\"6\" fill=\"#fff\"/></g>', { x: 10, y: 10 }); k.step('One.', () => sun.mark('look')); k.step('Two.', () => p.move({ x: 20, y: 30, turn: 90 }));",
    probe: `async () => { ${R} const at = () => { const v = R(document.querySelector('.scene svg')), c = R(all('.scene circle')[1]); return [((c.x + c.r) / 2 - v.x) / v.w * 100, ((c.y + c.b) / 2 - v.y) / v.h * 60]; }; JarvisKit.go(0); const a = at(), mark = document.querySelector('.scene [data-mark]')?.dataset.mark; JarvisKit.go(1); const b = at(); JarvisKit.go(0); JarvisKit.go(1, true); return { a, b, mark, moving: document.getAnimations().length, rects: all('.scene rect').length, problems: ${problems} }; }` },
  sceneLate: { program: "const s = k.scene({}); k.step('One.', () => s.circle({ x: 20, y: 20, r: 5 })); k.step('Two.', () => s.circle({ x: 60, y: 20, r: 5 }));", probe: `async () => { ${R} const n = () => all('.scene circle').filter((e) => R(e).w > 0).length; JarvisKit.go(0); const a = n(); JarvisKit.go(1); return [a, n()]; }` },
  // Two that come later, and each in a small circle: what isn't there yet can't be in the way.
  later: { program: "const s = k.scene({}); s.circle({ x: 20, y: 30, r: 8, text: 'Sun' }); k.step('One.'); k.step('Two.', () => s.circle({ x: 50, y: 30, r: 8, text: 'Sugar' }).mark('done')); k.step('Three.', () => s.circle({ x: 80, y: 30, r: 8, text: 'O₂' }).mark('done'));", probe: `async () => ${problems}` },
  tiny: { program: "const s = k.scene({}); const a = s.circle({ x: 30, y: 20, r: 4.5, text: 'H₂O' }); s.circle({ x: 70, y: 20, r: 3, text: 'Carbon dioxide' }); k.step('One.', () => a.mark('change')); k.step('Two.');", probe: `async () => { ${R} JarvisKit.go(0); const c = all('.scene circle').map(R), t = all('.scene text').map(R); return { below: t.at(-1).y >= c[1].b - 4, sign: document.querySelector('.scene .sign')?.textContent, problems: ${problems} }; }` },
  signs: { program: "const s = k.scene({}), a = s.box({ x: 30, y: 30, width: 13, height: 7, text: 'Sugar' }), b = s.box({ x: 70, y: 30, width: 30, height: 18 }); k.step('One.', () => { a.mark('done'); b.mark('done'); });", probe: `async () => { ${R} const [a, b] = all('.scene rect').map(R), t = R(all('.scene text')[0]), q = R(all('.scene .sign').at(-1)); return { room: Math.min(t.x - a.x, a.r - t.r), corner: q.r < b.x + b.w / 4 && q.b < b.y + b.h / 2 }; }` },
  wheel: { program: "const s = k.scene({}), w = s.circle({ x: 50, y: 30, r: 15, text: 'Wheel' }); s.circle({ x: 10, y: 10, r: 5 }); k.step('One.'); k.step('Two.', () => w.move({ turn: 90 }));", probe: `async () => { ${R} const at = () => { const c = R(all('.scene circle')[0]), m = R(document.querySelector('.scene .spoke')), t = R(document.querySelector('.scene text')); return { x: Math.round((m.x + m.r - c.x - c.r) / c.w * 10), y: Math.round((m.y + m.b - c.y - c.b) / c.h * 10), flat: t.w > t.h }; }; JarvisKit.go(0); const a = at(); JarvisKit.go(1); return { a, b: at(), spokes: all('.scene .spoke').length }; }` },
  // Short words and numbers where there is hardly any room: they used to be cut up for ever.
  shortWords: { program: "const s = k.scene({}); s.circle({ x: 20, y: 20, r: 2, text: 'H₂O' }); s.circle({ x: 50, y: 20, r: 1, text: 'A' }); s.circle({ x: 80, y: 20, r: 3, text: 'ATP' });", probe: `async () => ${problems}` },
  shortBox: { program: "k.scene({}).box({ x: 50, y: 30, width: 4, height: 4, text: 'CO2' });", probe: `async () => ${problems}` },
  shortNarrow: { width: 420, height: 320, program: "const s = k.scene({}); ['CO₂', 'H₂O', 'ATP'].forEach((text, i) => s.circle({ x: 20 + i * 30, y: 20, r: 3, text }));", probe: `async () => ${problems}` },
  monthsNarrow: { width: 420, height: 320, program: `k.chart({ kind: 'bars', x: ${MONTHS}, series: [{ name: 'Rain', values: [5, 4, 6, 7, 8, 9, 8, 7, 6, 5, 4, 3] }] });`, probe: UNDER },
  monthsHalf: { program: `const v = [5, 4, 6, 7, 8, 9, 8, 7, 6, 5, 4, 3]; k.side(() => k.chart({ kind: 'bars', x: ${MONTHS}, series: [{ name: 'Rain', values: v }] }), () => k.text('Rain'));`, probe: UNDER },
  years: { program: "k.chart({ kind: 'bars', x: Array.from({ length: 16 }, (_, i) => 2008 + i), series: [{ name: 'Sold', values: Array.from({ length: 16 }, (_, i) => i + 3) }] });", probe: UNDER },
  oddYears: { width: 420, height: 320, program: "k.chart({ kind: 'bars', x: Array.from({ length: 12 }, (_, i) => 2001 + i * 2), series: [{ name: 'Sold', values: Array.from({ length: 12 }, (_, i) => i + 3) }] });", probe: UNDER },
  days: { width: 600, program: "k.chart({ kind: 'bars', x: Array.from({ length: 31 }, (_, i) => i + 1), series: [{ name: 'Steps', values: Array.from({ length: 31 }, (_, i) => i + 3) }] });", probe: UNDER },
  fruit: { width: 420, height: 320, program: "k.chart({ kind: 'bars', x: ['Apples', 'Pears', 'Plums', 'Grapes', 'Kiwis'], series: [{ name: 'Sold', values: [5, 4, 6, 7, 8] }] });", probe: UNDER },
  both: { width: 760, height: 520, program: "const n = k.slider('Years', { min: 1, max: 30, value: 10 }); k.chart({ kind: 'line', x: Array.from({ length: n + 1 }, (_, i) => i), series: [{ name: 'Money', values: Array.from({ length: n + 1 }, (_, i) => 1000 * 1.05 ** i) }], unit: '€' }); k.formula('A = P(1 + r)^t');", probe: `async () => ${problems}` },
};
// At any width of the window, as big as fits and still clear of its edge.
const WIDTHS = [520, 580, 640, 700, 760, 820, 880, 940];
for (const width of WIDTHS) cases[`edge${width}`] = { width, program: "k.boxes(['Ask', 'Write the picture', 'Check it', 'Good?', 'Show it'].map((text, id) => ({ id, text })), [{ from: 0, to: 1 }, { from: 1, to: 2 }, { from: 2, to: 3 }, { from: 3, to: 1, label: 'no' }, { from: 3, to: 4, label: 'yes' }], { dir: 'right' }); k.step('One.');", probe: `async () => { ${R} const b = R(document.querySelector('.board')), p = R(document.querySelector('.boxes svg')); return [p.x - b.x, b.r - p.r, p.y - b.y, b.b - p.b].map(Math.round); }` };
const BAD = {
  away: ["const s = k.scene({ width: 100, height: 60 }), c = s.circle({ x: 50, y: 30, r: 5, text: 'Ball' }); k.step('One.'); k.step('Two.', () => c.move({ x: 130 }));", /Step 2: .*Ball.*outside the scene.*100 × 60/],
  noBox: ["k.boxes([{ id: 'a', text: 'A' }], [{ from: 'a', to: 'z' }]);", /no box "z"/], noLine: ["k.boxes([{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], []).send('a', 'b');", /no line from "a" to "b"/],
  sum: ["k.formula('a + (b * c');", /place 5.*bracket/i], sum2: ["k.formula('a + * b');", /place 5/], sum3: ["k.formula('a ? b');", /place 3/],
  kind: ["k.chart({ kind: 'pie', x: [1], series: [] });", /line or bars/], lengths: ["k.chart({ kind: 'bars', x: ['a', 'b'], series: [{ name: 'S', values: [1] }] });", /1 value.*2/], badSvg: ["k.scene({}).svg('<g><rect></g>');", /svg/i],
  tight: ["k.scene({ width: 100, height: 60 }).box({ x: 50, y: 30, width: 6, height: 6, text: 'Far too many words' });", /cut off/],
};
for (const [name, [program]] of Object.entries(BAD)) cases[`bad_${name}`] = { program, probe: `async () => ${problems}` };

const names = Object.keys(cases), found = await runInChrome(Object.values(cases));
if (!found) { console.log('visual things tests: skipped, no Chrome'); process.exit(0); }
const r = Object.fromEntries(names.map((n, i) => [n, found[i]]));

for (const n of ['sort', 'sortWide']) {
  assert.deepEqual([r[n].boxes, r[n].lines, r[n].words], [9, 11, 6], n); assert.deepEqual(r[n].hits, [], n); assert.deepEqual(r[n].problems, [], n);
  assert.ok(r[n].straight > 0.85, `${n}: lines run straight (${r[n].straight})`);
}
assert.deepEqual([r.five.hits, r.five.problems], [[], []]);
assert.equal(r.sort.outside, true, 'the loops run outside the boxes');
assert.deepEqual(r.german, []); assert.deepEqual(r.germanSteps, []);
assert.deepEqual(r.boxMarks.a, ['warn', '!', 1]); assert.ok(r.boxMarks.moving > 0, 'a dot travels'); assert.deepEqual(r.boxMarks.b, ['', '', 0], 'both are over with the step');
assert.deepEqual(r.boxStill, [0, 1], 'without motion the line itself says it');

{
  const { a, b, text } = r.bars, near = (x, y) => Math.abs(x - y) < 0.03;
  assert.ok(a.every((q) => Math.abs(q.b - a[0].b) < 1), 'bars stand on one line'); assert.ok(near(a[0].h / a[2].h, 0.4) && near(a[1].h / a[2].h, 0.5), 'from zero');
  assert.ok(near(b[0].h / a[0].h, 2) && near(b[2].h / a[2].h, 1), 'new values, the same scale');
  assert.deepEqual(r.bars.marked, ['', '', 'look']); assert.ok(r.bars.said.some((t) => t.endsWith('€30,000')), r.bars.said.join());
  assert.ok(text.includes('€0') && text.some((t) => /€\d+K/.test(t)), text.join()); assert.match(r.bars.name, /Sales.*North.*€24,000/); assert.deepEqual(r.bars.problems, []);
  assert.equal(r.line.lines, 2); assert.equal(new Set(r.line.dashes).size, 2, 'told apart without colour'); assert.deepEqual(r.line.key, ['Paid in', 'With interest']);
  assert.deepEqual(r.line.text.filter((t) => /^(19|20)\d\d$/.test(t)), ['1995', '2000', '2005', '2010', '2015', '2020', '2025']); assert.ok(![...text, ...r.line.text].some((t) => /\d{5,}/.test(t)), 'no bare big numbers'); assert.deepEqual(r.line.problems, []);
  assert.ok(near(r.barsLess.up, 2) && r.barsLess.meet); assert.deepEqual(r.barsLess.problems, []); assert.deepEqual(r.barsNarrow, []);
}
assert.deepEqual(WIDTHS.filter((w) => r[`edge${w}`].some((v, i) => v < (i < 2 ? 19 : 11))), [], 'clear of the edge'); assert.deepEqual(r.marked, [2, false], 'a number never covers a point');
assert.deepEqual(r.timeline, { items: [['1903', 'First powered flight', ''], ['1969', 'People walk on the Moon', 'look']], problems: [] });
{
  const [a, b, c] = r.formula.html;
  assert.match(r.formula.space, /MathML/); assert.match(a, /<msup>.*<mfrac><mi>r<\/mi><mi>n<\/mi><\/mfrac>.*<\/msup>/);
  assert.match(b, /<mfrac><mn>1<\/mn><mn>2<\/mn><\/mfrac>/); assert.match(b, /<msup><mi>x<\/mi><mn>2<\/mn><\/msup>/); assert.match(b, /<msqrt><mi>x<\/mi><\/msqrt>/); assert.match(b, /π/); assert.match(b, /<msub><mi>r<\/mi><mn>1<\/mn><\/msub>/);
  assert.match(c, /<munderover><mo[^>]*>∑<\/mo>/); assert.match(c, /<mfrac><mrow>/);
  assert.deepEqual(r.formula.problems, []); assert.deepEqual(r.formulaSmall, []);
}
{
  const close = (p, q) => p.every((v, i) => Math.abs(v - q[i]) < 0.6);
  assert.ok(close(r.scene.a, [80, 30]), String(r.scene.a)); assert.ok(close(r.scene.b, [20, 30]), String(r.scene.b));
  assert.equal(r.scene.mark, 'look'); assert.ok(r.scene.moving > 0); assert.ok(r.scene.rects >= 2); assert.deepEqual(r.scene.problems, []);
  assert.deepEqual(r.later, [], 'only what is on the page is checked');
assert.deepEqual(r.tiny, { below: true, sign: '⇄', problems: [] }, 'a word too big for its circle goes under it');
assert.ok(r.signs.room >= 5, `a sign and a word touch the frame: ${r.signs.room}`); assert.ok(r.signs.corner, 'the sign of a box without words sits in its corner');
assert.equal(r.wheel.spokes, 1, 'only what turns has a spoke'); assert.ok(r.wheel.a.y < -5 && r.wheel.a.x === 0, JSON.stringify(r.wheel)); assert.ok(r.wheel.b.x > 5 && r.wheel.b.y === 0, 'a turn can be seen');
assert.ok(r.wheel.a.flat && r.wheel.b.flat, 'its words stay level');
assert.deepEqual(r.shortWords, []); assert.deepEqual(r.shortNarrow, []); assert.match(r.shortBox.join(), /“CO2” is cut off/, 'not cut up, but said');
for (const n of ['monthsNarrow', 'monthsHalf', 'years', 'oddYears', 'days', 'fruit']) {
  assert.deepEqual([r[n].touch, r[n].problems], [0, []], n); assert.ok(r[n].names.length >= 4, `${n}: ${r[n].names}`); assert.ok(!r[n].names.some((q) => /-$/.test(q)), `${n}: a name is cut up: ${r[n].names}`);
}
assert.equal(r.fruit.names.length, 5, 'names that are no row of dates are all there');
assert.deepEqual(r.sceneLate, [1, 2]); assert.deepEqual(r.both, []);
}
for (const [name, [, words]] of Object.entries(BAD)) assert.match(r[`bad_${name}`].join(' '), words, name);
console.log('visual things tests: passed');
