// The numbers behind the graph, bar and forecast cards, the steps panel's header, and how they're wired into the overlay.
// Run: npm test -- ui/charts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (f) => fs.readFileSync(new URL(`../../../apps/desktop/ui/${f}`, import.meta.url), 'utf8');
const window = { Jarvis: {} };
for (const f of ['charts', 'steps', 'weather-card']) vm.runInNewContext(read(`overlay/${f}.js`), { window, Math, Number, String, Set });
const J = window.Jarvis, C = J.charts, plain = (v) => JSON.parse(JSON.stringify(v));

// Round steps, whatever the range.
assert.deepEqual(plain(C.ticks(0, 97)), [0, 25, 50, 75]); assert.deepEqual(plain(C.ticks(0, 100)), [0, 25, 50, 75, 100]);
assert.deepEqual(plain(C.ticks(0, 0.3)), [0, 0.1, 0.2, 0.3], 'no 0.30000000000000004');
assert.deepEqual(plain(C.ticks(-20, 20)), [-20, -10, 0, 10, 20]); assert.deepEqual(plain(C.ticks(2019, 2024)), [2020, 2022, 2024]); assert.deepEqual(plain(C.ticks(5, 5)), [5]);
// From zero, except where that would flatten the change; never cutting a value off.
assert.equal(C.range([10, 90])[0], 0); assert.equal(C.range([-90, -10])[1], 0);
assert.ok(C.range([70.2, 71.8])[0] > 60);
for (const v of [[3, 97], [70.2, 71.8], [-4, 9], [5, 5], [0, 0], [0.01, 0.04], [1e6, 7e6]]) { const [a, b] = C.range(v); assert.ok(a <= Math.min(...v) && b >= Math.max(...v) && b > a, `${v} in ${a} to ${b}`); }
// Years have no comma and are never "2k"; big axes are short; money goes in front.
assert.equal(C.fmt(2024, { plain: true }), '2024'); assert.equal(C.fmt(1250), '1,250'); assert.equal(C.fmt(20000, { compact: true }), '20K'); assert.equal(C.fmt(1250000), '1.25M'); assert.equal(C.fmt(0), '0');
assert.equal(C.withUnit('5', '%'), '5%'); assert.equal(C.withUnit('5', '$'), '$5'); assert.equal(C.withUnit('-5', '$'), '-$5'); assert.equal(C.withUnit(C.fmt(7612.3), '$'), '$7,612'); assert.equal(C.withUnit('4.5', '$'), '$4.50'); assert.equal(C.withUnit('5', 'km'), '5 km'); assert.equal(C.withUnit('5'), '5'); assert.equal(C.withUnit('37', 'M'), '37M'); assert.equal(C.withUnit('5', 'MB'), '5 MB');
// Two lines never share a colour, and one that was given is kept.
assert.deepEqual(plain(C.tones([{}, {}, {}, {}])), ['accent', 'amber', 'lilac', 'coral']);
assert.deepEqual(plain(C.tones([{ tone: 'amber' }, {}, { tone: 'amber' }])), ['amber', 'accent', 'lilac']);
// The pointer reads real points only: no value is made up for a line that has none there.
assert.deepEqual(plain(C.near([{ points: [[0, 1], [10, 5]] }, { points: [[0, 2], [20, 8]] }], 9)), { x: 10, values: [5, null] }); assert.equal(C.near([], 1), null);
assert.equal(C.apart([10, 40, 25], 15), true); assert.equal(C.apart([10, 40, 30], 15), false);

// The steps panel's header.
const line = (states, final) => plain(J.stepsLine(states.map((state, i) => ({ text: `Step ${i + 1}`, state })), final));
assert.deepEqual(line(['ok', 'now', '', '']), { head: 'Step 2', count: '1/4', part: 0.25 });
assert.equal(line(['ok', '', '']).head, 'Step 2'); assert.equal(line(['ok', 'ok'], true).head, 'All done'); assert.equal(line(['ok', 'bad'], true).head, '1 done, 1 skipped');
assert.equal(line(['ok', ''], true).head, '1 of 2 done', 'stopped halfway is not "all done"');

// The week on one scale: the coldest night at 0, the hottest day at 1; a week of one temperature doesn't break.
assert.deepEqual(plain(J.weatherCard.span([{ lo: 0, hi: 10 }, { lo: 5, hi: 20 }])), [[0, 0.5], [0.25, 1]]);
assert.ok(J.weatherCard.span([{ lo: 5, hi: 5 }]).flat().every(Number.isFinite));
assert.equal(J.weatherCard.heat(86, '°F'), J.weatherCard.heat(30, '°C'));
const card = { facts: [], hours: [], days: [] }, tall = J.weatherCard.layout(card).h;
assert.ok(J.weatherCard.layout({ ...card, days: [{}, {}] }).h > tall, 'grows with its days');

// Wiring: loaded before what uses them; the steps sit in the corner column, take clicks, and never wait for a drawing.
const html = read('desktop.html'), at = (f) => { const i = html.indexOf(`overlay/${f}.js"`); assert.ok(i > 0, f); return i; };
assert.ok(at('charts') < at('ink') && at('weather-card') < at('ink') && at('steps') < at('agent-home')); assert.doesNotMatch(html, /agent-cards/);
const home = read('overlay/agent-home.js'), host = read('overlay/host.js');
assert.match(home, /R\.steps\.el/); assert.match(home, /R\.steps\?\.rect\(\)/); assert.match(host, /e\.type === 'trail'[^\n]*Jarvis\.steps\?\.set\(e\)/);
console.log('charts tests: passed');
