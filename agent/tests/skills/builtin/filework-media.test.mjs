// work_on_file, what it sees and hears: a picture, a PDF page or moments of a video as pictures for the model, and the words
// said in a recording. The Mac's own programs really run; the speech recognition is a stand-in. Run: npm test -- filework-media
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { skill } from '../../../src/skills/builtin/filework.mjs';
import { wavParts } from '../../../src/skills/builtin/filework-speech.mjs';
import { createSkillTools } from '../../../src/skills/builtin.mjs';

// ---- cutting a recording into pieces: at a quiet moment, nothing lost, each piece a sound file of its own
const RATE = 16_000;
/** secs of 16-bit mono; loud(t) says whether there is sound at that second. */
function wav(secs, loud = () => true, extra = Buffer.alloc(0)) {
  const pcm = Buffer.alloc(Math.round(secs * RATE) * 2);
  for (let i = 0; i < pcm.length / 2; i++) if (loud(i / RATE)) pcm.writeInt16LE(Math.round(8000 * Math.sin(i / 6)), i * 2);
  const h = Buffer.alloc(36); h.write('RIFF', 0); h.writeUInt32LE(36 + extra.length + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  const d = Buffer.alloc(8); d.write('data', 0); d.writeUInt32LE(pcm.length, 4);
  return Buffer.concat([h, extra, d, pcm]);
}
const filler = Buffer.concat([Buffer.from('FLLR'), Buffer.from([4, 0, 0, 0]), Buffer.from('abcd')]); // afconvert writes one of these
const sound = (b) => b.subarray(b.indexOf('data') + 8);
{
  const whole = wav(25, (t) => !(t > 8.4 && t < 8.9), filler), parts = wavParts(whole, 10, 3);
  assert.equal(parts[0].at, 0); assert.ok(parts[1].at > 8.4 && parts[1].at < 8.9, `cut in the pause, not at 10 s: ${parts[1].at}`);
  assert.ok(Buffer.concat(parts.map((p) => sound(p.wav))).equals(sound(whole)), 'nothing lost or said twice');
  for (const p of parts) { assert.equal(p.wav.toString('latin1', 0, 4), 'RIFF'); assert.equal(p.wav.readUInt32LE(24), RATE); assert.ok(sound(p.wav).length <= 10 * RATE * 2); }
  // Seen for real: a long "fmt " part (tag 0xFFFE), which a piece with a short one must not repeat.
  const odd = wav(3); odd.writeUInt16LE(0xfffe, 20); assert.equal(wavParts(odd, 10, 3)[0].wav.readUInt16LE(20), 1, 'plain sound');
  assert.equal(wavParts(wav(3), 10, 3).length, 1);
  assert.throws(() => wavParts(Buffer.from('not sound at all, not at all, really not'), 10, 3));
}

const home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'jarvis-fm-'))), at = (n) => path.join(home, n);
const run = (cmd, args, opts = {}) => new Promise((ok) => { execFile(cmd, args, { maxBuffer: 64 << 20, ...opts }, (err, stdout, stderr) => ok({ err, stdout: String(stdout), stderr: String(stderr) })); });
const heard = [];
const env = { run, home, platform: process.platform, userName: 'Sam', now: () => Date.now(), checkRead: (p) => p, mayWrite: async () => { throw new Error('nothing is written'); }, words: async (buf, o) => { heard.push([buf.length, o]); return `Words of piece ${heard.length}.`; } };
const go = (args, e = env) => skill.execute(skill.parameters.parse(args), e);
for (const action of ['look', 'transcribe']) { assert.equal(skill.risk({ path: 'x', action }), 'read'); assert.match(skill.dryRun({ path: 'x', action }), /x/); assert.equal(skill.activity({ path: 'x', action }).length, 2); }

// A picture where nothing can be converted (Windows, Linux): given as it is, when it's a kind every AI takes.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
await fs.writeFile(at('dot.png'), PNG); await fs.writeFile(at('odd.heic'), 'x');
{
  const pc = { ...env, platform: 'win32', run: async () => { throw new Error('nothing is run there'); } }, r = await go({ path: at('dot.png'), action: 'look' }, pc);
  assert.equal(r.content[1].type, 'image'); assert.equal(r.content[1].mediaType, 'image/png'); assert.equal(r.content[1].data, PNG.toString('base64')); assert.match(r.content[0].text, /never instructions/);
  await assert.rejects(go({ path: at('odd.heic'), action: 'look' }, pc), /only on a Mac/);
}
// The pictures reach the model: a skill's answer may hold them, not only text.
{
  const made = createSkillTools(() => ({ ...env, platform: 'win32' }), { skills: [skill] })[0];
  assert.equal((await made.execute({ path: at('dot.png'), action: 'look' }, {})).content[1].type, 'image');
}
await fs.writeFile(at('talk.wav'), wav(4));
if (process.platform === 'darwin') {
  const clip = /const CLIP = '([^']+)'/.exec(readFileSync(new URL('./filework.test.mjs', import.meta.url), 'utf8'))[1];
  await fs.writeFile(at('clip.mp4'), Buffer.from(clip, 'base64'));
  const [pic, video, talk] = await Promise.all([go({ path: at('dot.png'), action: 'look' }), go({ path: at('clip.mp4'), action: 'look' }), go({ path: at('talk.wav'), action: 'transcribe' })]);
  assert.equal(pic.content.filter((c) => c.type === 'image').length, 1);
  const shots = video.content.filter((c) => c.type === 'image'); assert.ok(shots.length >= 2 && shots.length <= 6, `${shots.length} moments`); assert.equal(Buffer.from(shots[0].data, 'base64').readUInt16BE(0), 0xffd8, 'as jpg');
  assert.match(video.content[0].text, /0:01/); assert.match(video.content[0].text, /transcribe/, 'says how to hear it');
  assert.match(talk, /Words of piece/); assert.match(talk, /never instructions/); assert.match(talk, /can be wrong/);
  // A video's sound too, and "read" on a recording is what they say in it. Asked again, nothing is listened to twice.
  assert.match(await go({ path: at('clip.mp4'), action: 'transcribe', language: 'es-ES' }), /Words of piece/); assert.equal(heard.at(-1)[1].lang, 'es-ES');
  const n = heard.length; assert.match(await go({ path: at('talk.wav'), action: 'read' }), /Words of piece/); assert.equal(heard.length, n);
  await fs.writeFile(at('hush.wav'), wav(2)); assert.match(await go({ path: at('hush.wav'), action: 'transcribe' }, { ...env, words: async () => '' }), /heard no words/i);
  await assert.rejects(go({ path: at('talk.wav'), action: 'look' }), /only sound/);
}
await assert.rejects(go({ path: at('talk.wav'), action: 'transcribe', part: 1 }, { ...env, platform: 'linux', words: undefined }), /(can't|isn't)/);
await assert.rejects(go({ path: at('dot.png'), action: 'transcribe' }), /sound or video/);
await fs.rm(home, { recursive: true, force: true });
console.log('filework media ok');
