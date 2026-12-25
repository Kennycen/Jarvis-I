// The kit a visual is written with: steps, cells, controls, and the check that finds what doesn't fit. In a real browser.
// Run: npm test -- visuals/kit
import assert from 'node:assert/strict';
import { runInChrome } from './chrome.mjs';

const BUBBLE = `
  const list = k.cells([5, 2, 8, 1, 9], { label: 'The list' });
  k.step('Five numbers in a mixed order.');
  const v = [5, 2, 8, 1, 9];
  for (let end = v.length - 1; end > 0; end--) {
    for (let i = 0; i < end; i++) {
      const swap = v[i] > v[i + 1];
      k.step(swap ? v[i] + ' is bigger than ' + v[i + 1] + ', so they swap.' : v[i] + ' and ' + v[i + 1] + ' are in order.', () => {
        list.mark([i, i + 1], swap ? 'change' : 'look');
        if (swap) { list.swap(i, i + 1); [v[i], v[i + 1]] = [v[i + 1], v[i]]; }
      });
    }
    k.step(v[end] + ' is in its place.', () => list.mark(end, 'done'));
  }
  k.step('Sorted.', () => list.mark([0, 1, 2, 3, 4], 'done'));`;
const shown = "[...document.querySelectorAll('.cell .value')].map((e) => ({ x: e.getBoundingClientRect().x, y: e.getBoundingClientRect().y, t: e.textContent })).sort((a, b) => a.y - b.y || a.x - b.x).map((c) => c.t)";
const small = "Math.min(...[...document.querySelectorAll('body *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && !['SCRIPT', 'STYLE'].includes(e.tagName)).map((e) => parseFloat(getComputedStyle(e).fontSize)))";
const problems = 'JarvisKit.checked';
const press = (key) => `document.dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', bubbles: true }));`;
const wait = (ms) => `await new Promise((r) => setTimeout(r, ${ms}));`;

const hard = "k.cells(['Donaudampfschifffahrtsgesellschaft', 1234567890, 'مرحبا بالعالم', 'Rechtsschutzversicherungsgesellschaften'], { label: 'Words' }).note(0, 'Geschwindigkeitsbegrenzung'); k.step('Ein langer Satz, der trotzdem passen muss, auch wenn das Fenster klein ist.');";
// In how many rows each value stands.
const LINES = "rows: [...document.querySelectorAll('.value')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size; })";
// A lens with the thing at its focal point: there is no image, and the arrow's end is nowhere.
const LENS = "const u = k.slider('Distance', { min: 5, max: 40, value: 20 }), v = 1 / (1 / 10 - 1 / u), s = k.scene({ width: 200, height: 60 }); s.line({ from: [50, 5], to: [50, 55] }); s.arrow({ from: [50 - u, 30], to: [50 - u, 20] }); s.arrow({ from: [50 + v, 30], to: [50 + v, 40] });";
const cases = {
  sort: { program: BUBBLE, probe: `async () => { const n = JarvisKit.count, first = ${shown}; JarvisKit.go(n - 1); const last = ${shown}; JarvisKit.go(2); const two = ${shown}; JarvisKit.go(3); JarvisKit.go(2); return { n, first, last, two, back: ${shown}, problems: await ${problems}, line: document.querySelector('.line').textContent, live: document.querySelector('.line').getAttribute('aria-live'), count: document.querySelector('.count').textContent }; }` },
  marks: { program: "const c = k.cells([1, 2, 3]); k.step('One.', () => { c.mark(0, 'look'); c.mark(2, 'done'); }); k.step('Two.', () => c.mark(1, 'warn'));", probe: `async () => { const m = () => [...document.querySelectorAll('.cell')].map((e) => [e.dataset.mark ?? '', e.querySelector('.sign').textContent]); JarvisKit.go(0); const a = m(); JarvisKit.go(1); return [a, m()]; }` },
  keys: { program: BUBBLE, probe: `async () => { const at = () => document.querySelector('.count').textContent; const out = [at()]; ${press('ArrowRight')} out.push(at()); ${press('ArrowRight')} out.push(at()); ${press('ArrowLeft')} out.push(at()); ${press(' ')} out.push(document.querySelector('.play').textContent); ${wait(3000)} out.push(at()); ${press(' ')} out.push(document.querySelector('.play').textContent); return out; }` },
  moves: { program: BUBBLE, probe: `async () => { JarvisKit.go(1, true); return document.getAnimations().length; }` },
  still: { reduced: true, program: BUBBLE, probe: `async () => { JarvisKit.go(1, true); return document.getAnimations().length; }` },
  controls: { program: "const n = k.slider('Numbers', { min: 3, max: 12, step: 1, value: 5 }); const way = k.choice('Way', ['Up', 'Down']); const on = k.switch('Squares', false); const p = k.button('Again'); k.cells(Array.from({ length: n }, (_, i) => on ? i * i : i)); k.text(way + ' ' + p);",
    probe: `async () => { const s = document.querySelector('input[type=range]'), cells = () => document.querySelectorAll('.cell').length, out = { before: cells(), name: s.labels[0].textContent }; s.focus(); s.value = 10; s.dispatchEvent(new Event('input', { bubbles: true })); out.after = cells(); out.focus = document.activeElement === s && s.isConnected; const c = document.querySelector('select'); c.value = 'Down'; c.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('input[type=checkbox]').click(); [...document.querySelectorAll('button')].find((b) => b.textContent === 'Again').click(); out.last = [...document.querySelectorAll('.cell .value')].at(-1).textContent; out.text = document.querySelector('.words').textContent; out.bar = !!document.querySelector('.bar:not([hidden])'); return out; }` },
  sides: { program: "k.side(() => k.cells([1, 2]), () => k.cells([3, 4]));", probe: "async () => { const r = [...document.querySelectorAll('.cells')].map((e) => e.getBoundingClientRect()); return r[0].right <= r[1].left && Math.abs(r[0].top - r[1].top) < 2; }" },
  oneRow: { program: "const c = k.cells([7, 13, 20, 29, 35, 42, 58, 67, 81]); k.text('Find: 42'); k.step('One.', () => c.mark(4, 'look'));", probe: `async () => ({ problems: await ${problems}, rows: new Set([...document.querySelectorAll('.value')].map((e) => Math.round(e.getBoundingClientRect().top))).size })` },
  manyRows: { program: "k.cells(Array.from({ length: 30 }, (_, i) => i));", probe: `async () => ({ problems: await ${problems}, rows: new Set([...document.querySelectorAll('.value')].map((e) => Math.round(e.getBoundingClientRect().top))).size, small: ${small} })` },
  numbers: { width: 420, height: 320, program: "k.cells(['1,234', '7,654', '2,345', '8,765', '3,456', '9,876'], { columns: 6 });", probe: `async () => ({ problems: await ${problems}, ${LINES} })` },
  // Too much for a window made this small: nothing is cut up, and scrolling gets to both ends.
  numbersReach: { width: 420, height: 320, program: "k.cells(['1,234,567', '7,654,321', '2,345,678', '8,765,432', '3,456,789', '9,876,543'], { columns: 6 });", probe: `async () => { const b = document.querySelector('.board'), c = [...document.querySelectorAll('.value')], e = b.getBoundingClientRect(); b.scrollLeft = 0; const first = c[0].getBoundingClientRect().left >= e.left; b.scrollLeft = 9999; return { first, last: c.at(-1).getBoundingClientRect().right <= e.right + 1, ${LINES} }; }` },
  later: { program: "const a = k.slider('A', { min: 1, max: 9, value: 5 }); if (a === 7) missing(); const b = k.slider('B', { min: 1, max: 9, value: 5 }); k.cells([a, b]);", probe: `async () => { await ${problems}; const s = document.querySelectorAll('input[type=range]'); s[0].value = 7; s[0].dispatchEvent(new Event('input', { bubbles: true })); return document.querySelectorAll('.controls input').length; }` },
  numbersWide: { program: "k.cells([12345678, 87654321, 23456789, 98765432, 34567890], { columns: 5 });", probe: `async () => ({ problems: await ${problems}, ${LINES} })` },
  numbersMany: { width: 420, height: 320, program: "k.cells(Array.from({ length: 12 }, (_, i) => 1234567890 + i), { columns: 12 });", probe: `async () => await ${problems}` },
  germanGrid: { width: 420, height: 320, lang: 'de', program: "k.cells(['Versicherung', 'Geschwindigkeit', 'Gesellschaft', 'Genehmigung'], { columns: 4 });", probe: `async () => ({ problems: await ${problems}, ${LINES} })` },
  arabicGrid: { width: 420, height: 320, lang: 'ar', program: "k.cells(['الاستقلالية', 'المستشفيات', 'الاحتمالات', 'المسؤولية'], { columns: 4 });", probe: `async () => ({ problems: await ${problems}, ${LINES} })` },
  lens: { program: LENS, probe: `async () => { const out = { first: await ${problems}, arrows: document.querySelectorAll('.scene path').length }; const s = document.querySelector('input[type=range]'), put = (v) => { s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); return [document.querySelectorAll('.scene path').length, document.querySelector('[role=status]:not([hidden])')?.textContent ?? '']; }; out.bad = put(10); out.good = put(30); out.value = s.value; return out; }` },
  hardSmall: { width: 420, height: 230, lang: 'de', program: hard, probe: `async () => ({ problems: await ${problems}, small: ${small} })` },
  hardBig: { width: 1000, height: 600, lang: 'de', program: hard, probe: `async () => ({ problems: await ${problems}, small: ${small} })` },
  late: { program: "k.step('One.'); let c; k.step('Two.', () => { c = k.cells([7]); });", probe: `async () => { JarvisKit.go(0); const a = document.querySelector('.cells')?.offsetParent; JarvisKit.go(1); return [!!a, !!document.querySelector('.cells').offsetParent]; }` },
  words: { program: "k.text('<img src=x onerror=alert(1)>'); k.cells(['<b>x</b>']);", probe: "async () => [document.querySelectorAll('img, b').length, document.querySelector('.words').textContent]" },
};
const BAD = {
  nothing: ['', /nothing/i], error: ["k.cells([1]); k.step('One.', () => { missing(); });", /step 1.*missing/i], many: ["for (let i = 0; i < 100; i++) k.step('Step ' + i + '.');", /60 steps/],
  long: [`k.cells([1]); k.step('${'very '.repeat(40)}long.');`, /step 1.*140/i], much: ["k.cells(Array.from({ length: 500 }, (_, i) => i));", /400/],
  tall: ["for (let i = 0; i < 14; i++) k.cells([1, 2, 3]);", /too much|doesn't fit/i], range: ["k.cells([1, 2]).swap(0, 5);", /no cell 5/i], meaning: ["k.cells([1]).mark(0, 'red');", /look, change, done, warn or off/],
  ends: ["const n = k.slider('Size', { min: 0, max: 10, value: 5 }); k.cells([1, 2, 3].slice(0, n)).mark(0, 'look');", /“Size” at 0: .*no cell 0/],
  pick: ["const n = k.choice('Way', ['Up', 'Down']); if (n === 'Down') missing(); k.cells([1]);", /“Way” at Down: .*missing/],
  over: ["k.text('On top'); k.text('Of this'); document.querySelectorAll('.words').forEach((e) => { e.style.position = 'absolute'; e.style.top = 0; });", /“On top” and “Of this” are on top of each other: give one a free place/],
};
for (const [name, [program]] of Object.entries(BAD)) cases[`bad_${name}`] = { program, probe: `async () => await ${problems}` };

const names = Object.keys(cases), found = await runInChrome(Object.values(cases));
if (!found) { console.log('visual kit tests: skipped, no Chrome'); process.exit(0); }
const r = Object.fromEntries(names.map((n, i) => [n, found[i]]));

assert.deepEqual(r.sort.problems, []);
for (const n of ['numbers', 'numbersWide', 'arabicGrid']) { assert.deepEqual(r[n].problems, [], n); assert.ok(r[n].rows.every((q) => q === 1), `${n}: cut up, ${r[n].rows}`); }
assert.ok(Math.max(...r.germanGrid.rows) <= 3, `German words: ${r.germanGrid.rows} rows`); assert.deepEqual(r.germanGrid.problems, []);
assert.deepEqual(r.numbersReach, { first: true, last: true, rows: [1, 1, 1, 1, 1, 1] }); assert.equal(r.later, 2, 'a control made after the mistake stays');
assert.match(r.numbersMany.join(), /1234567890.*fewer columns/);
assert.deepEqual(r.lens.first, []); assert.equal(r.lens.bad[0], r.lens.arrows, 'the last good picture stays'); assert.match(r.lens.bad[1], /can't be shown/); assert.deepEqual([r.lens.good, r.lens.value], [[r.lens.arrows, ''], '30']);
assert.deepEqual(r.oneRow, { problems: [], rows: 1 }, 'a list stays in one row while it can be read');
assert.ok(r.manyRows.rows > 1 && !r.manyRows.problems.length, JSON.stringify(r.manyRows));
assert.deepEqual(r.sort.first, ['5', '2', '8', '1', '9']); assert.deepEqual(r.sort.last, ['1', '2', '5', '8', '9']);
assert.deepEqual(r.sort.back, r.sort.two, 'Back restores the step before');
assert.equal(r.sort.line, '5 and 8 are in order.'); assert.equal(r.sort.live, 'polite'); assert.equal(r.sort.count, `3 of ${r.sort.n}`);
assert.deepEqual(r.marks[0].map((m) => m[0]), ['look', '', 'done']); assert.deepEqual(r.marks[1].map((m) => m[0]), ['', 'warn', 'done'], 'done stays, look lasts one step');
assert.equal(new Set(r.marks.flat().filter((m) => m[0]).map((m) => m[1])).size, 3, 'each meaning has its own sign'); assert.ok(r.marks.flat().every((m) => !m[0] || m[1]));
assert.deepEqual(r.keys.slice(0, 4).map((t) => parseInt(t)), [1, 2, 3, 2]); assert.equal(r.keys[4], 'Pause'); assert.ok(parseInt(r.keys[5]) >= 3, 'it plays on'); assert.equal(r.keys[6], 'Play');
assert.ok(r.moves > 0, 'cells glide to their place'); assert.equal(r.still, 0, 'reduced motion moves nothing');
assert.equal(r.controls.before, 5); assert.equal(r.controls.after, 10, 'the program runs again with the new value'); assert.equal(r.controls.focus, true, 'the control keeps the keyboard');
assert.equal(r.controls.name, 'Numbers'); assert.equal(r.controls.last, '81'); assert.equal(r.controls.text, 'Down 1'); assert.equal(r.controls.bar, false, 'no step bar without steps');
assert.equal(r.sides, true);
for (const n of ['hardSmall', 'hardBig']) { assert.deepEqual(r[n].problems, [], n); assert.ok(r[n].small >= 13, `${n}: ${r[n].small} px`); }
assert.deepEqual(r.late, [false, true], 'a thing made in step 2 is not there in step 1');
assert.deepEqual(r.words, [0, '<img src=x onerror=alert(1)>'], 'words are never read as HTML');
for (const [name, [, words]] of Object.entries(BAD)) assert.match(r[`bad_${name}`].join(' '), words, name);
console.log('visual kit tests: passed');
