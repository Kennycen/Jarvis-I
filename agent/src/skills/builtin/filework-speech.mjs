// @ts-check
// work_on_file: what is said in a recording. macOS turns any sound or video into plain 16 kHz speech; it is cut into pieces of a few
// minutes at quiet moments, so no word is cut in two, and each piece goes to the recognition (on a Mac: its own, nothing leaves it).
import fs from 'node:fs/promises';
import path from 'node:path';
import { speechWav } from './filework-mac.mjs';

/** @typedef {import('../builtin.mjs').SkillEnv} Env */

const PIECE = 300, SEEK = 15, AT_ONCE = 2;
export const LONGEST = 2 * 3600;
/** What a service can take as it is, where nothing can be converted. @type {Record<string, string>} */
const MIME = { wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', flac: 'audio/flac', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm' };
const MOST = 18 * 1024 ** 2;
export const NOBODY = "Turning speech into text isn't available on this computer yet. Add a Gemini or OpenAI key in Jarvis (Settings → Model) and I can do it with that.";

/** A 16-bit WAV in pieces of at most `piece` seconds, each a WAV of its own, cut where the last `seek` seconds are quietest.
 *  @param {Buffer} buf @param {number} [piece] @param {number} [seek] @returns {{ at: number, wav: Buffer }[]} at: seconds */
export function wavParts(buf, piece = PIECE, seek = SEEK) {
  let fmt = null, data = null;
  if (buf.toString('latin1', 0, 4) !== 'RIFF') throw new Error('not a WAV file');
  for (let p = 12; p + 8 <= buf.length && !data;) {
    const id = buf.toString('latin1', p, p + 4), size = buf.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = buf.subarray(p + 8, p + 8 + size);
    if (id === 'data') data = buf.subarray(p + 8, Math.min(buf.length, p + 8 + size));
    p += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('not a WAV file');
  const frame = fmt.readUInt16LE(12), rate = fmt.readUInt32LE(4), bytes = frame * rate, step = Math.round(rate / 10) * frame, out = [];
  for (let from = 0; from < data.length;) {
    let to = Math.min(data.length, from + piece * bytes);
    if (to < data.length) {
      let quiet = Infinity, best = to;
      for (let p = to - seek * bytes; p + step <= to; p += step) {
        let sum = 0;
        for (let i = p; i < p + step - 1; i += frame * 4) sum += Math.abs(data.readInt16LE(i));
        if (sum < quiet) { quiet = sum; best = p + Math.floor(step / frame / 2) * frame; }
      }
      to = best;
    }
    const pcm = data.subarray(from, to), head = Buffer.alloc(44);
    head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); fmt.copy(head, 20, 0, 16); head.writeUInt16LE(1, 20); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
    out.push({ at: from / bytes, wav: Buffer.concat([head, pcm]) });
    from = to;
  }
  return out;
}

/** The last few recordings, in memory only: reading on in a long one must not listen to it all again. @type {Map<string, string>} */
const known = new Map();
/** The words in a recording, with the time at the start of each piece. '' when there are none.
 *  @param {{ path: string, ext: string, size: number, changed: Date }} s @param {Env} env @param {{ lang?: string, work: string, clock: (secs: number) => string }} o */
export async function wordsIn(s, env, { lang = '', work, clock }) {
  if (!env.words) throw new Error(NOBODY);
  const key = `${s.path}|${s.size}|${s.changed.getTime()}|${lang}`, had = known.get(key);
  if (had !== undefined) return had;
  const words = env.words, o = lang ? { lang } : {};
  let text = '';
  if (env.platform !== 'darwin') {
    if (!MIME[s.ext]) throw new Error(`I can't listen to .${s.ext} files on this computer. Save it as .mp3 or .m4a first.`);
    if (s.size > MOST) throw new Error('This recording is too long for me on this computer. Cut it into shorter pieces first.');
    text = (await words(await fs.readFile(s.path), { ...o, mime: MIME[s.ext] })).trim();
  } else {
    const plain = path.join(work, 'speech.wav');
    await speechWav(env, s.path, plain);
    const parts = wavParts(await fs.readFile(plain)), said = parts.map(() => '');
    let next = 0;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (next < parts.length) { const i = next++; if (env.signal?.aborted) throw new Error('Stopped.'); said[i] = (await words(parts[i].wav, { ...o, mime: 'audio/wav' })).trim(); }
    }));
    text = said.map((t, i) => (t && parts.length > 1 ? `[${clock(parts[i].at)}]\n${t}` : t)).filter(Boolean).join('\n\n');
  }
  known.set(key, text);
  for (const k of [...known.keys()].slice(0, -4)) known.delete(k);
  return text;
}
