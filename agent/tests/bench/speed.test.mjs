// The speed script's sums (bench/speed.mjs). Run: npm test -- speed
import assert from 'node:assert/strict';
import { at, table, timings } from '../../bench/speed.mjs';

const log = ['2026-12-22T10:00:00Z timing {"kind":"instant","what":"scroll","act":40,"sinceWords":60}', '2026-12-22T10:00:00Z timing {"kind":"instant","act":900,"failed":true}', '2026-12-22T10:00:01Z timing {"kind":"model","text":900,"done":4000}', 'x timing {broken', '2026-12-22T10:00:02Z request {"kind":"model","text":1}'].join('\n');
const all = timings(log);
assert.equal(all.length, 3);
assert.deepEqual(table(all).map((r) => [r.what, r.count, r.median]), [['instant: words in → done', 1, 60], ['instant: the action itself', 1, 40], ['model: sent → first words', 1, 900], ['model: sent → all done', 1, 4000]]);
assert.equal(at([1, 2, 3, 4, 100], 0.5), 3); assert.equal(at([1, 2, 3, 4, 100], 0.9), 100); assert.equal(at([], 0.5), null);
// Where a request's time went, and Live calls.
const more = table(timings(['x timing {"kind":"model","look":54000,"tools":55000,"ai":5000,"done":60000}', 'x timing {"kind":"live","voice":800,"tool":1200,"acted":1500}'].join('\n')));
assert.deepEqual(more.map((r) => [r.what, r.median]), [['model: taking pictures of the screen', 54000], ['model: all tools together', 55000], ['model: waiting for the AI', 5000], ['model: sent → all done', 60000],
  ['live: you stop talking → first sound', 800], ['live: you stop talking → first action starts', 1200], ['live: you stop talking → first action done', 1500]]);
console.log('speed tests: passed');
