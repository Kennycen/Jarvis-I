// @ts-check
// Spoken replies in the Mac's own voice: free, no key, no internet, nothing leaves the Mac. Each sentence is one run of
// /usr/bin/say into a sound file of its own (about half a second), two at a time and handed on in order. Same shape
// as GeminiVoice, so the speaker can use either.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sayable } from './openaivoice.mjs';

export const MAC_RATE = 24000;
export const MAC_DEFAULT_VOICE = 'Daniel'; // British, on every Mac: the closest to Jarvis
const SAY = '/usr/bin/say', AHEAD = 2;
// Sound effects and joke voices that nobody wants answers in.
const NOVELTY = new Set(['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Good News', 'Jester', 'Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox', 'Fred', 'Junior', 'Kathy', 'Ralph']);

/** The samples in a WAV file. say puts padding before them, so the chunks are walked. @param {Buffer} b */
export function wavData(b) {
  for (let i = 12; b.toString('latin1', 0, 4) === 'RIFF' && i + 8 <= b.length;) {
    const n = b.readUInt32LE(i + 4);
    if (b.toString('latin1', i, i + 4) === 'data') return b.subarray(i + 8, Math.min(b.length, i + 8 + (n & ~1)));
    i += 8 + n + (n % 2);
  }
  return Buffer.alloc(0);
}

/** The samples a second a WAV file has, or null. @param {Buffer} b */
export function wavRate(b) {
  for (let i = 12; b.toString('latin1', 0, 4) === 'RIFF' && i + 16 <= b.length;) {
    const n = b.readUInt32LE(i + 4);
    if (b.toString('latin1', i, i + 4) === 'fmt ') return b.readUInt32LE(i + 12) || null;
    i += 8 + n + (n % 2);
  }
  return null;
}

/**
 * The voices in `say -v ?`: the Mac's own language first, then English, then the rest.
 * @param {string} text @param {string} [lang] a locale like 'en-GB'
 */
export function parseVoices(text, lang = 'en-US') {
  const mine = lang.split(/[-_]/)[0], names = new Intl.DisplayNames(['en'], { type: 'language' });
  const rank = (/** @type {string} */ l) => (l.startsWith(mine) ? 0 : l.startsWith('en') ? 1 : 2);
  return text.split('\n').flatMap((line) => {
    const m = /^(\S.*?)\s+([a-z]{2,3}[_-][A-Za-z0-9_-]+)\s+#/.exec(line);
    if (!m || NOVELTY.has(m[1])) return [];
    let label = m[2];
    try { label = names.of(m[2].replace(/_/g, '-')) ?? label; } catch {}
    return [{ id: m[1], lang: m[2], label: `${m[1].replace(/\s*\(.*\)$/, '')} · ${label}` }];
  }).sort((a, b) => rank(a.lang) - rank(b.lang) || a.label.localeCompare(b.label));
}
/** @param {string} [lang] @returns {Promise<ReturnType<typeof parseVoices>>} */
export const macVoices = (lang) => new Promise((res) => { execFile(SAY, ['-v', '?'], { timeout: 8000, maxBuffer: 1 << 20 }, (e, out) => res(e ? [] : parseVoices(out, lang))); });

export class MacVoice {
  /** @param {any} o */
  constructor({ voice = MAC_DEFAULT_VOICE, say = SAY, onAudio, onEnd, onError, timeout = 30_000 }) {
    this.voice = voice; this.cmd = say; this.onAudio = onAudio; this.onEnd = onEnd; this.onError = onError; this.timeout = timeout;
    /** @type {{ text: string, child: any, pcm: Buffer | null, rate?: number | null, started: boolean }[]} */
    this.jobs = [];
    this.state = 'open'; this.heard = false;
    /** @type {string | null} */ this.dir = null;
    this.n = 0;
  }
  open() { return this; }
  /** @param {string} text */
  say(text) {
    if (this.state !== 'open') return;
    const clean = sayable(text).text.replace(/\[\[|\]\]/g, ' '); // [[…]] is a command to say, not words
    if (!/[\p{L}\p{N}]/u.test(clean)) return;
    this.jobs.push({ text: clean, child: null, pcm: null, started: false });
    this.pump();
  }
  end() { if (this.state === 'open') { this.state = 'ending'; this.drain(); } }
  abort() { this.close(); }

  pump() { for (const j of this.jobs.slice(0, AHEAD)) if (!j.started) this.run(j); }
  /** What makes the sound file; winvoice.mjs has Windows' way. @param {string} file */
  args(file) { return ['-v', this.voice, '-o', file, '--file-format=WAVE', `--data-format=LEI16@${MAC_RATE}`, '-f', '-']; }
  get name() { return 'Mac'; }
  /** @param {{ text: string, child: any, pcm: Buffer | null, rate?: number | null, started: boolean }} j */
  run(j) {
    j.started = true;
    try { this.dir ??= fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-say-')); } catch (e) { return this.fail(e); }
    const file = path.join(this.dir, `${this.n++}.wav`);
    // The words go in through standard input: they're never read as options, and don't show in the process list.
    const child = j.child = spawn(this.cmd, this.args(file), { stdio: ['pipe', 'ignore', 'pipe'], timeout: this.timeout, windowsHide: true });
    let said = '';
    child.stderr.on('data', (d) => { said += d; });
    child.stdin.on('error', () => {});
    child.on('error', (e) => this.fail(e));
    child.on('close', () => {
      j.child = null;
      if (this.state === 'done') return;
      let pcm = Buffer.alloc(0);
      try { const wav = fs.readFileSync(file); pcm = Buffer.from(wavData(wav)); j.rate = wavRate(wav); fs.rmSync(file, { force: true }); } catch {}
      if (!pcm.length) return this.fail(new Error(/not found/i.test(said) ? `the ${this.name} voice "${this.voice}" isn't installed any more. Pick another on the Speaking page` : `${this.name === 'Mac' ? 'the Mac' : this.name} made no sound file`));
      j.pcm = pcm;
      this.drain();
    });
    child.stdin.end(j.text);
  }
  drain() {
    while (this.state !== 'done' && this.jobs[0]?.pcm) { const j = this.jobs.shift(); this.heard = true; this.onAudio?.(j?.pcm, j?.rate ?? undefined); }
    if (this.state === 'done') return;
    this.pump();
    if (this.state === 'ending' && !this.jobs.length) { this.close(); this.onEnd?.(); }
  }
  close() {
    if (this.state === 'done') return;
    this.state = 'done';
    for (const j of this.jobs) j.child?.kill();
    this.jobs = [];
    if (this.dir) try { fs.rmSync(this.dir, { recursive: true, force: true }); } catch {}
  }
  /** @param {any} err */
  fail(err) {
    if (this.state === 'done') return;
    this.close();
    err.heard = this.heard;
    this.onError?.(err);
  }
}
