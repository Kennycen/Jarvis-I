// A picture made by an AI service: which one, what it is sent, and plain words when it can't. No real calls.
// Run: npm test -- pictures
import assert from 'node:assert/strict';
import { createPainter } from '../../src/models/pictures.mjs';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)]), b64 = PNG.toString('base64');
const keys = (o) => async (id) => o[id] ?? null;
const sent = [];
const ok = async (url, init) => { sent.push({ url, init, body: JSON.parse(init.body) }); return new Response(JSON.stringify({ data: [{ b64_json: b64 }] })); };
const google = (answer) => async (key) => ({ interactions: { create: async (q) => { sent.push({ key, q }); if (answer instanceof Error) throw answer; return answer; } } });

assert.equal(await createPainter({ keyFor: keys({}) }).who(), null, 'no key: nobody');
const both = createPainter({ keyFor: keys({ openai: 'sk-1', gemini: 'g-1' }), prefer: () => 'gemini', fetchImpl: ok, genai: google({ output_image: { data: b64, mime_type: 'image/png' } }) });
assert.equal((await both.who()).name, 'Google', "the AI they use, when it can");
assert.equal((await createPainter({ keyFor: keys({ openai: 'sk-1', gemini: 'g' }), prefer: () => 'anthropic' }).who()).name, 'OpenAI');
assert.match((await both.who()).cost, /cents/);

const p = createPainter({ keyFor: keys({ openai: 'sk-1' }), fetchImpl: ok });
const r = await p.make({ describe: 'a red fox', shape: 'wide' });
assert.ok(r.data.equals(PNG)); assert.equal(r.ext, 'png');
assert.equal(sent[0].url, 'https://api.openai.com/v1/images/generations'); assert.equal(sent[0].init.headers.authorization, 'Bearer sk-1');
assert.deepEqual(sent[0].body, { model: 'gpt-image-2.6-flare', prompt: 'a red fox', size: '1536x1024', quality: 'medium', output_format: 'png' });
sent.length = 0;
await both.make({ describe: 'a red fox', shape: 'tall' });
assert.equal(sent[0].key, 'g-1'); assert.equal(sent[0].q.model, 'gemini-nano-banana-3'); assert.equal(sent[0].q.input, 'a red fox'); assert.equal(sent[0].q.store, false, 'Google is asked not to keep it');
assert.equal(sent[0].q.response_format.type, 'image'); assert.equal(sent[0].q.response_format.aspect_ratio, '2:3');

// What goes wrong, in plain words, and never the key.
const bad = (status, error) => createPainter({ keyFor: keys({ openai: 'sk-secret' }), fetchImpl: async () => new Response(JSON.stringify({ error }), { status }) }).make({ describe: 'x' });
await assert.rejects(bad(400, { code: 'moderation_blocked', message: 'x' }), /OpenAI won't make that picture/);
await assert.rejects(bad(401, { message: 'Incorrect API key sk-secret' }), (e) => /key/.test(e.message) && !/sk-secret/.test(e.message));
await assert.rejects(bad(429, { code: 'insufficient_quota' }), /credit|limit/);
await assert.rejects(bad(500, {}), /try again/i);
const g = (answer) => createPainter({ keyFor: keys({ gemini: 'g' }), genai: google(answer) }).make({ describe: 'x' });
await assert.rejects(g(Object.assign(new Error('limit: 0'), { status: 429 })), /free/, "Google's free key has no pictures");
await assert.rejects(g({ output_text: 'I cannot' }), /didn't make a picture/);
await assert.rejects(createPainter({ keyFor: keys({}) }).make({ describe: 'x' }), /key/);
await assert.rejects(createPainter({ keyFor: keys({ openai: 'k' }), fetchImpl: async () => new Response(JSON.stringify({ data: [{ b64_json: Buffer.from('<html>'.repeat(50)).toString('base64') }] })) }).make({ describe: 'x' }), /didn't make a picture/);
console.log('pictures ok');
