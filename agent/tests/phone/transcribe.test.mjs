// A phone's voice note as words (phone/transcribe.mjs, devicespeech.mjs): who hears it, and what's said when nobody can.
// Run: npm test -- transcribe
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createTranscriber, transcribeOpenai } from '../../src/phone/transcribe.mjs';
import { createDeviceTranscriber } from '../../src/phone/devicespeech.mjs';

const quota = async () => { throw Object.assign(new Error('used up'), { code: 'QUOTA' }); };
const make = (keys, o = {}) => createTranscriber({ keys: async () => keys, gemini: async () => 'by gemini', openai: async () => 'by openai', ...o });
const device = async () => 'by mac', wav = Buffer.from('RIFF');
// This computer first: it is quickest, and the recording stays here. Another one only hears it when this one can't.
assert.equal(await make({ gemini: 'g', openai: 'o' }, { device })(wav), 'by mac');
assert.equal(await make({ gemini: 'g', openai: 'o' }, { device: async () => '' })(wav), '', 'nothing said is an answer too');
const broken = async () => { throw new Error('not here'); };
assert.equal(await make({ gemini: 'g', openai: 'o' }, { device: broken })(wav), 'by gemini');
assert.equal(await make({ openai: 'o' }, { device: broken })(wav), 'by openai');
await assert.rejects(make({}, { device: broken })(wav), /not here/);
assert.equal(await make({ gemini: 'g', openai: 'o' })(wav), 'by gemini'); assert.equal(await make({ openai: 'o' })(wav), 'by openai');
assert.equal(await make({}, { device })(wav), 'by mac');
await assert.rejects(make({ gemini: 'g', openai: 'o' }, { device: broken, gemini: quota })(wav), { code: 'QUOTA' }, 'never the paid one without being asked');
{ const logged = []; await make({}, { device, log: (...a) => logged.push(a) })(Buffer.alloc(32_044)); assert.equal(logged[0][0], 'phone_words'); assert.equal(logged[0][1].by, 'device'); assert.equal(logged[0][1].secs, 1); assert.ok(logged[0][1].ms >= 0); }
await assert.rejects(make({ gemini: 'g', openai: 'o' }, { gemini: quota })(wav), { code: 'QUOTA' });
await assert.rejects(make({})(wav), { code: 'NO_KEY', message: /Gemini or OpenAI key/ });

let asked = null;
const reply = (status, body) => ({ fetchImpl: async (url, o) => { asked = { url, o }; return { ok: status < 400, status, json: async () => body }; } });
assert.equal(await transcribeOpenai(wav, 'audio/wav; codecs=1', 'sk-x', reply(200, { text: ' hello ' })), 'hello');
assert.equal(asked.url, 'https://api.openai.com/v1/audio/transcriptions'); assert.equal(asked.o.body.get('model'), 'gpt-transcribe'); assert.equal(asked.o.body.get('file').name, 'note.wav');
await assert.rejects(transcribeOpenai(wav, '', 'k', reply(401, {})), { code: 'KEY' });
await assert.rejects(transcribeOpenai(wav, '', 'k', reply(429, { error: { code: 'insufficient_quota' } })), { code: 'QUOTA', message: /OpenAI account/ });

assert.equal(createDeviceTranscriber({ helper: '' }), null);
if (process.platform !== 'win32') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-dev-')), helper = path.join(dir, 'voice');
  fs.writeFileSync(helper, `#!${process.execPath}\nconst a = process.argv.slice(2), t = require('fs').readFileSync(a[1], 'utf8');\nconsole.log('log line'); console.log(JSON.stringify(t === 'bad' ? { error: 'no speech here' } : { text: t + ' ' + a.join(' ').replace(a[1], 'FILE') }));`, { mode: 0o755 });
  const f = createDeviceTranscriber({ helper, lang: () => 'es-ES' });
  assert.equal(await f(Buffer.from('hola')), 'hola --transcribe FILE --lang es-ES');
  await assert.rejects(f(Buffer.from('bad')), /no speech here/);
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('transcribe tests: passed');
