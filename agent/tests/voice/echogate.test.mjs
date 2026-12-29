// What of the microphone reaches the Live service while Jarvis talks (echogate.mjs). Run: npm test
import assert from 'node:assert/strict';
import { ECHO, createEchoGate } from '../../src/voice/echogate.mjs';

const MS = 21, bytes = (n) => Buffer.alloc(16 * MS * 2, n).toString('base64');
const SILENT = bytes(0);
const gate = () => { const out = [], g = createEchoGate((d) => out.push(d)); return { out, push: (data, level, speaking) => g.push(data, level, MS, speaking), g }; };

{ // She is silent: everything goes in as it is, at once, however soft.
  const { out, push } = gate();
  push(bytes(1), 0.001, false); push(bytes(2), 0.01, false);
  assert.deepEqual(out, [bytes(1), bytes(2)]);
}
{ // Measured on the owner's MacBook (28 December 2026): her own voice comes back at up to 0.017. None of it goes in, and the
  // sound never stops: silence of the same length does.
  const { out, push, g } = gate();
  for (let i = 0; i < 60; i++) push(bytes(7), 0.017, true);
  assert.ok(out.length > 45 && out.every((d) => d === SILENT), 'only silence');
  assert.equal(g.held(), 0.017, 'for the log: the loudest that was kept back');
}
{ // One loud click isn't somebody talking.
  const { out, push } = gate();
  for (let i = 0; i < 40; i++) push(bytes(7), i === 10 ? 0.3 : 0.005, true);
  assert.ok(out.every((d) => d === SILENT));
}
{ // They talk over her: their words go in from just before they got loud, in order, soft syllables included.
  const { out, push } = gate();
  for (let i = 0; i < 20; i++) push(bytes(7), 0.005, true);
  push(bytes(1), 0.02, true); push(bytes(2), 0.1, true); push(bytes(3), 0.1, true); push(bytes(4), 0.01, true);
  assert.deepEqual(out.slice(-4), [1, 2, 3, 4].map(bytes));
  assert.equal(out.length, 24, 'nothing lost or doubled');
  // Quiet for a while: closed again.
  for (let i = 0; i < 80; i++) push(bytes(7), 0.005, true);
  assert.equal(out.at(-1), SILENT);
}
{ // She stops: what was waiting goes in first, so a word begun as she ended keeps its start.
  const { out, push } = gate();
  push(bytes(1), 0.02, true); push(bytes(2), 0.02, false);
  assert.deepEqual(out, [bytes(1), bytes(2)]);
}
assert.ok(ECHO.level > 0.017 && ECHO.level < 0.04, 'above her echo, below what pauses her (CUT_IN)');
console.log('echogate tests: passed');
