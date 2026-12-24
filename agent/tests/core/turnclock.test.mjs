// Where a request's time went (core/turnclock.mjs). Run: npm test -- turnclock
import assert from 'node:assert/strict';
import { createLiveClock, createToolClock } from '../../src/core/turnclock.mjs';

let t = 0;
const now = () => t, at = (ms) => { t = ms; };

{ // Two tools at once are waited for once; the rest is the AI.
  at(0);
  const c = createToolClock(now);
  at(1000); c.start('a', 'take_screenshot');
  at(1200); c.start('b', 'read_window');
  at(1500); c.end('b');
  at(3000); c.end('a');
  at(4000); c.start('c', 'open');
  at(4100); c.end('c');
  at(5000);
  assert.deepEqual(c.sums(), { look: 2000, tools: 2100, ai: 2900 });
}
{ // Nothing used: no zeros in the log. A tool still running when it's stopped counts so far; an unknown end is ignored.
  at(0);
  const c = createToolClock(now);
  c.end('never started');
  at(700);
  assert.deepEqual(c.sums(), { ai: 700 });
  c.start('a', 'take_screenshot');
  at(1000);
  assert.deepEqual(c.sums(), { look: 300, tools: 300, ai: 700 });
}
{ // Live: from the last loud moment of theirs to her first sound and first action.
  const lines = [], c = createLiveClock((d) => lines.push(d), now);
  at(100); c.loud(); at(900); c.loud();
  at(950); c.turn(); c.words();
  at(1000); c.loud();
  at(1400); c.mark('tool'); at(1450); c.loud(); // noise after she began doesn't count
  at(1600); c.mark('acted'); at(2200); c.mark('voice'); at(2300); c.mark('voice');
  c.done(); c.done();
  assert.deepEqual(lines, [{ kind: 'live', tool: 400, acted: 600, voice: 1200 }]);
}
{ // Too quiet for the level: their last words count. Nothing answered, or nothing said (news): no line.
  const lines = [], c = createLiveClock((d) => lines.push(d), now);
  at(5000); c.loud(); c.turn(); c.mark('voice'); c.done(); lines.length = 0;
  at(20000); c.turn(); c.words(); at(20500); c.words(); at(21000); c.mark('voice'); c.done();
  assert.deepEqual(lines, [{ kind: 'live', voice: 500 }]);
  c.turn(); c.words(); c.done(); c.mark('voice'); c.done();
  assert.equal(lines.length, 1);
}
{ // Regression: their words often arrive only with her answer, and starting the turn then forgot when they stopped talking, so
  // most lines said 1 ms. livecall.mjs ends the turn before (done) and starts the new one (turn) at that moment.
  const lines = [], c = createLiveClock((d) => lines.push(d), now);
  at(30000); c.loud(); at(30900); c.loud();
  at(32100); c.done(); c.turn(); c.words(); c.mark('tool'); c.done();
  assert.deepEqual(lines, [{ kind: 'live', tool: 1200 }]);
}
console.log('turnclock tests: passed');
