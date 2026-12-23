// work_on_file, the pure part: CSV and JSON as text, numbers per column, filter and sort, where JSON is wrong, and cells a
// spreadsheet would run as formulas. Run: npm test -- builtin/filework
import assert from 'node:assert/strict';
import { columnFacts, csvToRows, filterRows, jsonToRows, numberOf, rowsToCsv, rowsToJson, safeCell, sortRows, toTable, tableView } from '../../../src/skills/builtin/filework-table.mjs';
import { jsonProblem, tidyJson } from '../../../src/skills/builtin/filework-json.mjs';

// CSV: quotes, line breaks in cells, other separators, blank lines.
assert.deepEqual(csvToRows('a,b\r\n1,"x, ""y""\nz"\r\n'), [['a', 'b'], ['1', 'x, "y"\nz']]);
assert.deepEqual(csvToRows('a;b\n1,5;2\n'), [['a', 'b'], ['1,5', '2']]);
assert.deepEqual(csvToRows('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
assert.deepEqual(csvToRows('sep=|\na|b\n1|2'), [['a', 'b'], ['1', '2']]);
assert.deepEqual(csvToRows('name\nAna'), [['name'], ['Ana']]);
assert.deepEqual(csvToRows(''), []);
assert.throws(() => csvToRows('x\n'.repeat(20), { maxRows: 10 }), /more than 10 rows/);

// Column names: made up when there are none, never twice the same.
assert.deepEqual(toTable([['a', 'a', ''], [], ['1', '2', '3', '4']]), { columns: ['a', 'a 2', 'Column 3', 'Column 4'], rows: [['1', '2', '3', '4']], comma: false });
assert.deepEqual(toTable([['1', '2'], ['3', '4']]).columns, ['Column 1', 'Column 2']);
assert.equal(toTable([['1', '2'], ['3', '4']]).rows.length, 2);

// Numbers as people write them; not postcodes, ids or dates.
for (const [s, n] of [['12', 12], ['-5', -5], ['1,234.50', 1234.5], ['$1,200', 1200], ['(300)', -300], ['45%', 45], ['.5', 0.5], ['1e3', 1000], ['-€5.20', -5.2]]) assert.equal(numberOf(s), n, s);
for (const s of ['', '00123', '2026-01-31', '1.2.3', 'abc', '12345678901234567890', '1,2', '-']) assert.equal(numberOf(s), null, s);
assert.equal(numberOf('1.234,56', true), 1234.56); assert.equal(numberOf('0,5', true), 0.5);

const t = toTable(csvToRows('name,city,amount\nAna,Rome,10\nBen,Oslo,2.5\nCy,,-4\nDee,rome,n/a\nEve,Rome,30\nFay,Bonn,1\n'));
const f = columnFacts(t);
assert.deepEqual(f[2], { name: 'amount', kind: 'number', filled: 6, empty: 0, notNumbers: 1, min: -4, max: 30, average: 7.9, sum: 39.5 });
assert.equal(f[1].kind, 'text'); assert.equal(f[1].empty, 1);
assert.equal(columnFacts(toTable(csvToRows('x\n0.1\n0.2')))[0].sum, 0.3, 'no 0.30000000000000004');
assert.equal(columnFacts(toTable(csvToRows('x;y\n1,5;a\n2,5;b')))[0].sum, 4, 'a decimal comma');

// "1.234" is a thousand in one country and a bit over one in another: with nothing in the file to settle it, no sums.
{
  const u = toTable(csvToRows('Stad;Omzet\nA;1.234\nB;2.500\nC;12.750'), { sep: ';' });
  assert.equal(columnFacts(u)[1].kind, 'unsure'); assert.match(tableView(u).text, /Omzet: .*1\.234.*ask/i);
  assert.throws(() => filterRows(u, [{ column: 'Omzet', is: 'more', value: '2000' }]), /decimals/); assert.throws(() => sortRows(u, { column: 'Omzet' }), /decimals/);
  assert.equal(filterRows(u, [{ column: 'Stad', is: 'equals', value: 'a' }]).rows.length, 1);
  assert.equal(columnFacts(toTable(csvToRows('Stad;Omzet\nA;1.234\nB;2.500\nC;12.750'), { sep: ';', decimals: 'comma' }))[1].sum, 16484);
  assert.equal(columnFacts(toTable(csvToRows('x\ty\na\t1.234\nb\t0.500'), { sep: '\t' }))[1].sum, 1.734, '0.500 settles it');
  assert.equal(columnFacts(toTable(csvToRows('x;y\na;1.234\nb;7,5'), { sep: ';' }))[1].sum, 1241.5, 'and so does 7,5');
  assert.equal(columnFacts(toTable(csvToRows('x,y\na,1.234\nb,2.500'), { sep: ',' }))[1].sum, 3.734, 'cells parted by commas: a point is a point');
  assert.equal(columnFacts(toTable([['a', 'b'], ['1.234', '1,50 kg'], ['2.5', '3,20']], { exact: true }))[0].sum, 3.734, "Excel's own numbers always have a point");
  assert.deepEqual(JSON.parse(rowsToJson(u))[0], { Stad: 'A', Omzet: '1.234' });
}
{ // Cells full of spaces take no time.
  const t0 = Date.now(), cell = `1${' '.repeat(60_000)}x`; columnFacts(toTable([['a'], [cell], [cell]])); safeCell(`-1${' '.repeat(60_000)}x`); assert.ok(Date.now() - t0 < 500);
}
const names = (tab) => tab.rows.map((r) => r[0]).join();
assert.equal(names(filterRows(t, [{ column: 'City', is: 'equals', value: 'rome' }])), 'Ana,Dee,Eve');
assert.equal(names(filterRows(t, [{ column: 'amount', is: 'more', value: '2' }, { column: 'city', is: 'not', value: 'Oslo' }])), 'Ana,Eve');
assert.equal(names(filterRows(t, [{ column: 'amount', is: 'at_most', value: '1' }])), 'Cy,Fay');
assert.equal(names(filterRows(t, [{ column: 'city', is: 'empty' }])), 'Cy');
assert.equal(names(filterRows(t, [{ column: 'name', is: 'contains', value: 'E' }])), 'Ben,Dee,Eve');
assert.throws(() => filterRows(t, [{ column: 'price', is: 'empty' }]), /no column "price".*name, city, amount/s);
assert.throws(() => filterRows(t, [{ column: 'city', is: 'more', value: 'Rome' }]), /number or a date/);
const d = toTable(csvToRows('day\n2026-01-05\n2025-12-31'));
assert.deepEqual(filterRows(d, [{ column: 'day', is: 'less', value: '2026-01-01' }]).rows, [['2025-12-31']]);
{ // Compared with a day, a time on that day is that day.
  const at = toTable(csvToRows('when,x\n2026-01-30 09:00,a\n2026-01-31 10:00,b\n2026-02-01 08:00,c')), pick = (is, value) => filterRows(at, [{ column: 'when', is, value }]).rows.map((r) => r[1]).join('');
  assert.equal(pick('at_most', '2026-01-31'), 'ab'); assert.equal(pick('more', '2026-01-31'), 'c'); assert.equal(pick('at_most', '2026-01'), 'ab'); assert.equal(pick('less', '2026-01-31 11:00'), 'ab');
}
assert.equal(names(sortRows(t, { column: 'amount' })), 'Cy,Fay,Ben,Ana,Eve,Dee', 'numbers as numbers, what is no number last');
assert.equal(names(sortRows(t, { column: 'amount', descending: true })), 'Eve,Ana,Ben,Fay,Cy,Dee');
assert.equal(names(sortRows(t, { column: 'city' })).at(-2) + names(sortRows(t, { column: 'city' })).at(-1), 'Cy', 'empty last');

// The view: names, counts, numbers, then rows in parts.
const v = tableView(t, { part: 1 });
assert.match(v.text, /6 rows, 3 columns/); assert.match(v.text, /amount: numbers, min -4, max 30, average 7\.9, sum 39\.5 \(1 cell isn't a number/); assert.match(v.text, /Ana \| Rome \| 10/); assert.equal(v.parts, 1);
const big = toTable([['n', 'text'], ...Array.from({ length: 3000 }, (_, i) => [String(i), 'word '.repeat(5)])]);
const one = tableView(big, { part: 1 }), two = tableView(big, { part: 2 });
assert.ok(one.text.length <= 12_000 && one.parts > 5); assert.match(two.text, /^Rows \d+ to \d+ of 3,?000/m);
assert.equal(Number(/^Rows (\d+)/m.exec(two.text)[1]), Number(/^Rows 1 to (\d+)/m.exec(one.text)[1]) + 1);
assert.throws(() => tableView(big, { part: 99 }), /only has \d+ parts/);
const wide = tableView(toTable([Array.from({ length: 900 }, (_, i) => `a long column name ${i}`), Array(900).fill('y'.repeat(400))]), { part: 1 });
assert.ok(wide.text.length <= 12_500, `a very wide table stays short: ${wide.text.length}`);

// Formulas from data never run in a spreadsheet; ordinary numbers stay as they are.
for (const s of ['=1+1', '+cmd|x', '-2+3', '@SUM(A1)', '\t=1', ' =HYPERLINK("x")', '+49-170-12', '＝1+1']) assert.equal(safeCell(s), `'${s}`, s);
for (const s of ['-5', '+3', '-1,234.50', '-1.2e-7', '-5%', '-$5', '-5 €', '+49 170 1234', '-', 'a=b', '', 'x-1']) assert.equal(safeCell(s), s, s);
assert.equal(rowsToCsv([['a', 'b'], ['x, y', '"q"'], ['=1', 'l\nm'], ['-5', ' s']]), 'a,b\r\n"x, y","""q"""\r\n\'=1,"l\nm"\r\n-5," s"\r\n');

// JSON to rows and back.
assert.deepEqual(jsonToRows('[{"a":1,"b":{"c":2}},{"a":null,"d":true}]'), [['a', 'b', 'd'], ['1', '{"c":2}', ''], ['', '', 'true']]);
assert.deepEqual(jsonToRows('{"total":2,"items":[{"id":12345678901234567890}]}'), [['id'], ['12345678901234567890']], 'the one list inside, long ids kept');
assert.deepEqual(jsonToRows('[[1,2],[3,4]]'), [['1', '2'], ['3', '4']]);
assert.deepEqual(jsonToRows('["x","y"]'), [['value'], ['x'], ['y']]);
assert.throws(() => jsonToRows('{"a":1}'), /list/);
assert.deepEqual(JSON.parse(rowsToJson(toTable([['id', 'zip', 'n'], ['1', '00123', '-2.5'], ['x', '', '1.10']]))), [{ id: 1, zip: '00123', n: -2.5 }, { id: 'x', zip: '', n: '1.10' }]);
assert.ok(JSON.parse(rowsToJson(toTable([['__proto__', 'b'], ['p', 'q']])))[0].b === 'q');

// Where JSON is wrong, in plain words.
assert.equal(jsonProblem('{"a":[1,2,{"b":null}]}'), null);
const bad = (s) => { const p = jsonProblem(s); assert.ok(p, s); return `${p.line}:${p.column} ${p.why}`; };
assert.match(bad('{\n  "a": 1,\n}'), /^3:1 .*comma/);
assert.match(bad('{\n  "a": 1\n  "b": 2\n}'), /^3:3 .*comma is missing/);
assert.match(bad("{'a': 1}"), /^1:2 .*double quotes/);
assert.match(bad('{"a" 1}'), /^1:6 .*colon/);
assert.match(bad('[1, 2'), /opened on line 1.*never closed/);
assert.match(bad('{"a": [1, 2}'), /^1:12 .*\[/);
assert.match(bad('{"a": "x\n}'), /^1:7 .*closing quote/);
assert.match(bad('{"a": True}'), /^1:7 .*true/);
assert.match(bad('{} x'), /^1:4 .*after the end/);
assert.match(bad(''), /empty/);
assert.match(bad('[01]'), /^1:2 .*number/);
assert.match(bad('["\\x"]'), /^1:3 .*backslash/);
assert.ok(jsonProblem('['.repeat(200_000)), 'deep nesting is no crash');
// Neat JSON: only the spacing changes.
assert.equal(tidyJson('{"id":12345678901234567890,"n":1.0,"a":[ ],"b":[1,{"c":"x: {,}"}]}'), '{\n  "id": 12345678901234567890,\n  "n": 1.0,\n  "a": [],\n  "b": [\n    1,\n    {\n      "c": "x: {,}"\n    }\n  ]\n}\n');
assert.throws(() => tidyJson('['.repeat(3000) + ']'.repeat(3000)), /too deep/);
console.log('filework table ok');
