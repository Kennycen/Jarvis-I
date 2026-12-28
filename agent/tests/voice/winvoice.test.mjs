// Windows' own voices (voice/winvoice.mjs): the list from the voice helper, which one is picked first, and how the
// helper is asked. On a PC where the helper is built, it also speaks for real. Run: npm test -- winvoice
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseOutput } from '../../src/voice/output.mjs';
import { wavRate } from '../../src/voice/macvoice.mjs';
import { WIN_RATE, WinVoice, parseWinVoices, winDefault, winVoices } from '../../src/voice/winvoice.mjs';

const said = (voices, usual = 'Microsoft Zira') => JSON.stringify({ type: 'voices', usual, voices: voices.map(([name, lang, male]) => ({ id: `Microsoft ${name}`, lang, male })) });
const us = [['Zira', 'en-US', false], ['David', 'en-US', true], ['Mark', 'en-US', true]], uk = ['George', 'en-GB', true], de = [['Katja', 'de-DE', false], ['Stefan', 'de-DE', true]];
const list = parseWinVoices(`a note\n${said([...us, ...de, uk])}\r\n`, 'de-DE');
assert.deepEqual(list.map((v) => v.id), ['Katja', 'Stefan', 'David', 'George', 'Mark', 'Zira'].map((n) => `Microsoft ${n}`), 'their language, then English');
assert.equal(list[0].label, 'Katja · German (Germany)');
for (const v of list) assert.deepEqual(parseOutput(`output:mac:${v.id}`), { mode: 'voice', tts: 'mac', voice: v.id }, 'can be picked on the Speaking page');
assert.deepEqual(parseWinVoices('no such thing'), []); assert.deepEqual(parseWinVoices('{}'), []); assert.deepEqual(await winVoices(''), []);

// The first pick: closest to Jarvis, in a language they speak.
assert.equal(winDefault(parseWinVoices(said([...us, uk])), 'en-US'), 'Microsoft George');
assert.equal(winDefault(parseWinVoices(said(us)), 'en-US'), 'Microsoft David');
assert.equal(winDefault(list, 'de-DE'), 'Microsoft Stefan');
assert.equal(winDefault(parseWinVoices(said([us[0]])), 'fr-FR'), 'Microsoft Zira'); assert.equal(winDefault([], 'en-US'), '');

// The words never go in as options, and no voice named means Windows' usual one.
assert.deepEqual(new WinVoice({ voice: 'Microsoft Zira', say: 'x' }).args('f.wav'), ['--say', 'f.wav', '--voice', 'Microsoft Zira']);
assert.deepEqual(new WinVoice({ say: 'x' }).args('f.wav'), ['--say', 'f.wav']);
{ const b = Buffer.alloc(44); b.write('RIFF', 0, 'latin1'); b.write('fmt ', 12, 'latin1'); b.writeUInt32LE(16, 16); b.writeUInt32LE(22050, 24); assert.equal(wavRate(b), 22050); assert.equal(wavRate(Buffer.from('junk')), null); }

const helper = fileURLToPath(new URL('../../../apps/desktop/src-tauri/binaries/jarvis-voice-x86_64-pc-windows-msvc.exe', import.meta.url));
const real = process.platform === 'win32' && fs.existsSync(helper) ? await winVoices(helper) : [];
if (!real.length) console.log('speaking for real: skipped, no helper or no voices here');
else {
  const speak = (voice, lines) => new Promise((res) => {
    const got = { bytes: 0, rates: new Set(), error: null };
    const v = new WinVoice({ voice, say: helper, onAudio: (b, rate) => { got.bytes += b.length; got.rates.add(rate); }, onEnd: () => res(got), onError: (e) => { got.error = e; res(got); } }).open();
    for (const l of lines) v.say(l); v.end();
  });
  const one = await speak(winDefault(real), ['Good evening, sir.']), two = await speak(winDefault(real), ['Good evening, sir.', 'Grüße: “ça va”, --voice x.']);
  assert.equal(one.error, null); assert.ok(one.bytes > WIN_RATE / 2, `${one.bytes} bytes`); assert.ok(two.bytes > one.bytes);
  assert.ok([...two.rates].every((r) => r >= 8000 && r <= 48000), [...two.rates].join());
  assert.match(String((await speak('Microsoft Nobody', ['Hello.'])).error?.message), /the Windows voice "Microsoft Nobody" isn't installed any more\. Pick another/);
}
console.log('winvoice tests: passed');
