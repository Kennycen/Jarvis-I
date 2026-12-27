import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ASKED, BEATS, CHAPTERS, REPLY, SAID, beatAt, chapterAt, orbModeAt, part, rideFrom, typedAt } from './ride.ts';

test('the scene goes forward through every beat, and back again', () => {
  const steps = Array.from({ length: 1001 }, (_, i) => beatAt(i / 1000));
  assert.equal(steps[0], 0);
  assert.equal(steps.at(-1), BEATS.length);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] >= steps[i - 1] && steps[i] - steps[i - 1] <= 1);
});

test('each chapter starts where its link leads', () => {
  CHAPTERS.forEach((c, i) => assert.equal(chapterAt(c.at), i, c.title));
  assert.equal(chapterAt(0), 0);
  assert.equal(chapterAt(1), CHAPTERS.length - 1);
});

test('nothing is sent before Jarvis has asked, and it asks once the reply is written', () => {
  assert.equal(typedAt(0), '');
  assert.equal(typedAt(ASKED), REPLY);
  assert.ok(beatAt(ASKED) < BEATS.length, 'the yes comes after the question');
  assert.equal(chapterAt(ASKED), CHAPTERS.length - 1);
});

test('the orb listens first, thinks while the plan is made, and speaks when it asks', () => {
  assert.equal(orbModeAt(0.05), 'listen');
  assert.equal(orbModeAt(0.35), 'think');
  assert.equal(orbModeAt(ASKED), 'talk');
});

test('part of the way', () => {
  assert.equal(part(0.1, 0.2, 0.4), 0);
  assert.ok(Math.abs(part(0.3, 0.2, 0.4) - 0.5) < 1e-9);
  assert.equal(part(0.9, 0.2, 0.4), 1);
});

test('on a wide screen the first screen leaves before the scene starts', () => {
  assert.equal(rideFrom(0), 0);
  assert.equal(rideFrom(0.05), 0);
  assert.equal(rideFrom(1), 1);
});

test('the words are the ones in the demo', () => { assert.equal(SAID.join(' '), 'Reply to Sam that Friday works'); });
