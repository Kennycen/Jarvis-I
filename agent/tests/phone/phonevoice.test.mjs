// @ts-check
// The voice that goes to the phone that asked, what a phone sends along (photos and files), and noticing the pause in
// hands-free. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { cleanName, pictureType, takeIn } from '../../src/phone/files-in.mjs';
import { createVoiceRoute } from '../../src/phone/voiceroute.mjs';

// ---------- whose voice it is ----------
{
  /** @type {any[]} */ const told = [];
  const route = createVoiceRoute({ tell: (id, m) => { told.push([id, m]); } });
  assert.equal(route.take({ kind: 'speech', id: 's1', pcm: 'AA', rate: 24000 }), false, 'asked on the Mac: the Mac plays it');
  route.to('s2', 'phone-a');
  assert.equal(route.take({ kind: 'speech', id: 's2', pcm: 'AA', rate: 24000 }), true);
  assert.equal(route.take({ kind: 'speech', id: 's1', pcm: 'BB', rate: 24000 }), false);
  assert.equal(route.take({ kind: 'speech', stop: true }), false, 'stop is for the Mac too');
  assert.deepEqual(told, [['phone-a', { kind: 'speech', id: 's2', pcm: 'AA', rate: 24000 }], ['phone-a', { kind: 'speech', stop: true }]]);
  assert.equal(route.take({ kind: 'speech', id: 's2', pcm: 'late', rate: 24000 }), true, 'what comes late is nobody else\'s'); 
  told.length = 0;
  route.to('s3', 'phone-a'); route.take({ kind: 'speech', id: 's3', feel: 'happy', at: 3 }); route.take({ kind: 'speech', id: 's3', end: true, chars: 9 });
  assert.deepEqual(told, [['phone-a', { kind: 'speech', id: 's3', end: true }]], 'only what a phone needs');
  assert.equal(route.failed(), null, 'nothing is under way');
  route.to('s4', 'phone-b'); told.length = 0;
  assert.equal(route.failed(), 'phone-b'); assert.deepEqual(told, [['phone-b', { kind: 'speech', own: true }]], 'the phone reads it out itself');
}

// ---------- what a phone sends along ----------
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-phonefile-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
{
  for (const [from, to] of [['../../.zshrc', 'zshrc'], ['a/b\\c.pdf', 'c.pdf'], ['Tax: 2026?.pdf', 'Tax- 2026-.pdf'], ['', 'File'], ['...', 'File'], ['bad\u0000\u202Egnp.exe', 'badgnp.exe'], ['Rechnung für März.pdf', 'Rechnung für März.pdf']]) assert.equal(cleanName(from), to, from);
  assert.ok(cleanName(`${'x'.repeat(400)}.pdf`).length <= 120 && cleanName(`${'x'.repeat(400)}.pdf`).endsWith('.pdf'));
  // What it is goes by what is in it, not by what the phone calls it.
  assert.equal(pictureType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg'); assert.equal(pictureType(Buffer.from('89504e470d0a1a0a', 'hex')), 'image/png'); assert.equal(pictureType(Buffer.from('#!/bin/sh')), null);
  const dir = path.join(TMP, 'From phone'), marks = /** @type {string[]} */ ([]);
  const o = { dir, fit: async (/** @type {string} */ f) => { if (process.platform !== 'win32') assert.equal(fs.statSync(f).mode & 0o077, 0, 'for this user only'); }, mark: async (/** @type {string} */ f) => { marks.push(f); } };
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const photo = await takeIn({ name: 'IMG.jpg', data: jpeg, photo: true }, o);
  assert.deepEqual(photo, { image: { type: 'image', mediaType: 'image/jpeg', data: jpeg.toString('base64') } }); assert.equal(fs.existsSync(dir), false, 'a photo to ask about is not kept');
  // A photo sent as a file is a file, and one that isn't a picture too.
  const a = await takeIn({ name: 'plan.pdf', data: Buffer.from('one'), photo: false }, o), b = await takeIn({ name: 'plan.pdf', data: Buffer.from('two'), photo: true }, o);
  assert.deepEqual([a.path, b.path], [path.join(dir, 'plan.pdf'), path.join(dir, 'plan 2.pdf')]);
  assert.equal(fs.readFileSync(path.join(dir, 'plan.pdf'), 'utf8'), 'one', 'never written over'); assert.deepEqual(marks, [a.path, b.path]);
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, 'plan.pdf')).mode & 0o777, 0o600, 'nothing that runs');
  // A link where the folder should be isn't followed.
  const elsewhere = path.join(TMP, 'elsewhere'), link = path.join(TMP, 'link'); fs.mkdirSync(elsewhere); fs.symlinkSync(elsewhere, link);
  await assert.rejects(takeIn({ name: 'x.txt', data: Buffer.from('x'), photo: false }, { ...o, dir: link })); assert.deepEqual(fs.readdirSync(elsewhere), []);
}

// ---------- the pause (js/pause.js) ----------
{
  const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(new URL('../../../apps/phone/js/pause.js', import.meta.url), 'utf8'), ctx);
  const make = () => /** @type {any} */ (ctx).Jarvis.pause();
  /** Feeds [loudness, milliseconds] pieces, 50 ms at a time. @param {any} p @param {[number, number][]} pieces */
  const run = (p, ...pieces) => { const out = []; let t = 0; for (const [v, ms] of pieces) for (let i = 0; i < ms / 50; i++) { t += 50; const r = p.hear(v, 50); if (r) out.push([r, t]); } return out; };
  assert.deepEqual(run(make(), [0.004, 1000], [0.12, 1200], [0.004, 1500]).map(([w]) => w), ['start', 'end']);
  assert.deepEqual(run(make(), [0.004, 1000], [0.12, 800], [0.004, 600], [0.12, 800], [0.004, 1500]).map(([w]) => w), ['start', 'end'], 'a breath is not the end');
  assert.deepEqual(run(make(), [0.004, 1000], [0.3, 50], [0.004, 1500]), [], 'a click is not speech');
  assert.deepEqual(run(make(), [0.004, 500], [0.12, 200], [0.004, 1500]).map(([w]) => w), ['start', 'drop'], 'too short to be words');
  // In a noisy room the noise is what silence is measured by.
  const noisy = run(make(), [0.04, 3000], [0.25, 1000], [0.04, 1500]); assert.deepEqual(noisy.map(([w]) => w), ['start', 'end']);
  assert.ok(noisy[0][1] > 3000, 'the fan alone is not speech');
  assert.deepEqual(run(make(), [0.004, 500], [0.12, 70_000]).map(([w]) => w).slice(0, 2), ['start', 'end'], 'a minute at most');
}
// A phone's microphone can begin with nothing at all, and can turn itself up when nobody talks. Neither keeps it recording.
{
  const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(new URL('../../../apps/phone/js/pause.js', import.meta.url), 'utf8'), ctx);
  for (const [name, room, after, voice] of /** @type {[string, number, number, number][]} */ ([['some noise', 0.02, 0.02, 0.12], ['a fan', 0.04, 0.04, 0.25], ['turned up after', 0.004, 0.03, 0.12], ['a soft voice', 0.02, 0.02, 0.07], ['quiet', 0.004, 0.004, 0.12]])) for (const silent of [0, 340, 900]) {
    const p = /** @type {any} */ (ctx).Jarvis.pause(), ms = 85, ends = []; let t = 0, k = 0;
    const feed = (/** @type {(i: number) => number} */ f, /** @type {number} */ dur) => { for (const to = t + dur; t < to; t += ms) { const r = p.hear(f(k++), ms); if (r === 'end') ends.push(t); } };
    const noise = (/** @type {number} */ v) => v * (0.8 + ((k * 7) % 10) / 25);
    feed(() => 0, silent); feed(() => noise(room), 2000);
    feed((i) => (i % 5 < 4 ? noise(voice) : noise(room)), 4000); const spoke = t; feed(() => noise(after), 20_000);
    assert.equal(ends.length, 1, `${name}, ${silent} ms of nothing first: sent once, not ${ends}`);
    assert.ok(ends[0] > spoke && ends[0] - spoke < (name === 'turned up after' ? 3000 : 1200), `${name}, ${silent} ms of nothing first: sent ${ends[0] - spoke} ms after the last word`);
  }
}
console.log('phone voice ok');
