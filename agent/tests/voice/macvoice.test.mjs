// The Mac's own voice (voice/macvoice.mjs), with a fake `say`. Run: npm test -- macvoice
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MacVoice, parseVoices, wavData } from '../../src/voice/macvoice.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-macvoice-')), say = path.join(dir, 'say'), log = path.join(dir, 'log');
fs.writeFileSync(log, '');
// Writes a WAV with padding before the samples, as say does. "slow" takes a while, "broken" fails.
fs.writeFileSync(say, `#!${process.execPath}
const fs = require('fs'), a = process.argv.slice(2), text = fs.readFileSync(0, 'utf8');
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ a, text }) + '\\n');
if (/broken/.test(text)) { console.error("Voice 'X' not found."); process.exit(1); }
const pcm = Buffer.from(text.slice(0, 2)), h = (id, d) => { const b = Buffer.alloc(8); b.write(id, 0, 'latin1'); b.writeUInt32LE(d.length, 4); return Buffer.concat([b, d]); };
const out = Buffer.concat([Buffer.from('RIFF....WAVE', 'latin1'), h('fmt ', Buffer.alloc(16)), h('FLLR', Buffer.alloc(100)), h('data', pcm)]);
setTimeout(() => fs.writeFileSync(a[a.indexOf('-o') + 1], out), /slow/.test(text) ? 150 : 0);
`, { mode: 0o755 });
const speak = (lines, { end = true } = {}) => { const got = { pcm: '', errors: [] }; let v; const over = new Promise((res) => { v = new MacVoice({ voice: 'Daniel', say, onAudio: (b) => { got.pcm += b.toString('latin1'); }, onEnd: res, onError: (e) => { got.errors.push(e); res(); } }).open(); }); for (const l of lines) v.say(l); if (end) v.end(); return { v, got, over }; };

try {
  if (process.platform !== 'win32') {
    const a = speak(['[warm] AA slow one.', '-v BB. [[rate 900]] now', 'CC last.', '…']); await a.over;
    assert.equal(a.got.pcm, 'AA-vCC', 'in the order said, though the first took longest'); assert.deepEqual(a.got.errors, []);
    const ran = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)), dash = ran.find((r) => r.text.startsWith('-v'));
    assert.ok(ran.every((r) => !r.a.some((x) => /slow one|BB\.|CC last/.test(x))), 'the words never go in as options');
    assert.ok(!/\[\[|\]\]/.test(dash.text), "a reply can't give say commands"); assert.equal(ran.length, 3);
    await new Promise((r) => { setTimeout(r, 100); });
    assert.ok(!fs.existsSync(path.dirname(ran[0].a[ran[0].a.indexOf('-o') + 1])), 'its sound files are gone');
    const b = speak(['broken']); await b.over; assert.match(b.got.errors[0].message, /isn't installed any more\. Pick another/); assert.equal(b.got.errors[0].heard, false);
    const c = speak(['slow DD'], { end: false }); c.v.abort(); await new Promise((r) => { setTimeout(r, 250); }); assert.equal(c.got.pcm, '', 'stopped'); assert.deepEqual(c.got.errors, []);
  }
  assert.equal(wavData(Buffer.from('nonsense')).length, 0);
  const v = parseVoices(["Bad News            en_US    # Hello", 'Daniel              en_GB    # Hello! My name is Daniel.', 'Mónica              es_ES    # ¡Hola!', 'Eddy (English (UK)) en_GB    # Hello', 'Amélie              fr_CA    # Bonjour', 'junk'].join('\n'), 'es-ES');
  assert.deepEqual(v.map((x) => x.id), ['Mónica', 'Daniel', 'Eddy (English (UK))', 'Amélie'], 'their language, then English, then the rest; no joke voices');
  assert.match(v[2].label, /^Eddy · /);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('macvoice tests: passed');
