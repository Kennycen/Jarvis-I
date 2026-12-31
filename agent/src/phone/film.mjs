// @ts-check
// The live screen as video: `jarvis-hands stream` (native/macos/hands/stream.swift says what goes in and out) is kept open
// while a phone looks. Its pictures are passed on as they come and never written down. When it can't, or keeps stopping,
// `gone` says so and the phones get separate pictures again (eye.mjs).
import { spawn } from 'node:child_process';

const TRIES = 3, AGAIN_MS = 300;

/** @typedef {{ codec: string, desc: string, w: number, h: number, at: number[] }} Config
 *  @typedef {{ config?: Config, frame?: Buffer, held?: { why: string, text: string }, unsupported?: boolean, ended?: boolean }} Said
 *  @typedef {{ key: () => void, got: (n: number) => void, close: () => void }} Helper
 *  @typedef {{ config: (c: Config) => void, frame: (buf: Buffer, about: { n: number, key: boolean, at: number }) => void, held: (text: string, why: string) => void, gone: () => void }} To */

/** Takes the helper's output apart: feed it what comes in, `on` gets each message whole. @param {(kind: number, body: Buffer) => void} on */
export function unpack(on) {
  /** @type {Buffer[]} */ let parts = [];
  let have = 0;
  return (/** @type {Buffer} */ d) => {
    parts.push(d); have += d.length;
    while (have >= 4) {
      if (parts[0].length < 4) parts = [Buffer.concat(parts)];
      const size = parts[0].readUInt32BE(0);
      if (have < 4 + size) return;
      const all = parts.length > 1 ? Buffer.concat(parts) : parts[0], rest = all.subarray(4 + size);
      parts = rest.length ? [rest] : []; have = rest.length;
      if (size) on(all[4], all.subarray(4, 4 + size));
    }
  };
}

/** What a picture says about itself; the phone reads the same bytes (apps/phone/js/film.js). @param {Buffer} b */
export const aboutFrame = (b) => ({ key: b[0] === 2, n: b.readUInt32BE(1), at: b.readDoubleBE(5) });

/** open() for the real helper at this path (a .mjs one, a test's, runs on this Node). It reads Private mode's app from the
 *  environment when it starts, so a switch needs a new one. @param {string} file @returns {(on: (s: Said) => void) => Helper} */
export const filmHelper = (file) => (on) => {
  const [cmd, args] = file.endsWith('.mjs') ? [process.execPath, [file, 'stream']] : [file, ['stream']];
  const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'ignore'] });
  let over = false;
  const end = () => { if (!over) { over = true; on({ ended: true }); } };
  child.stdout.on('data', unpack((kind, body) => {
    if (kind) return on({ frame: body });
    let m; try { m = JSON.parse(body.toString('utf8', 1)); } catch { return; }
    if (m.codec) on({ config: m }); else if (m.held) on({ held: { why: String(m.held), text: String(m.text ?? '') } }); else on(m);
  }));
  child.stdin.on('error', () => {}); // it went away: 'close' follows
  child.on('error', end);
  child.on('close', end);
  return { key: () => { child.stdin.write('key\n'); }, got: (n) => { child.stdin.write(`got ${n}\n`); }, close: () => { child.stdin.end(); } };
};

/** @param {{ open: (on: (s: Said) => void) => Helper, againMs?: number }} o */
export function createPhoneFilm({ open, againMs = AGAIN_MS }) {
  /** @type {Helper | null} */ let helper = null;
  /** @type {To | null} */ let to = null;
  /** @type {number[] | null} */ let place = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */ let timer;
  let gen = 0, tries = 0;

  function shut() { clearTimeout(timer); gen++; const h = helper; helper = null; place = null; h?.close(); }
  function giveUp() { const t = to; to = null; shut(); t?.gone(); }
  function launch() {
    const g = ++gen;
    helper = open((s) => {
      if (g !== gen || !to) return; // one that was replaced isn't listened to any more
      if (s.frame) { tries = 0; return to.frame(s.frame, aboutFrame(s.frame)); }
      if (s.config) { place = Array.isArray(s.config.at) && s.config.at.length === 4 && s.config.at.every(Number.isFinite) ? s.config.at : null; return to.config(s.config); }
      if (s.unsupported) return giveUp();
      // No words for it: a permission is missing or it can't start. The other way knows what to say then.
      if (s.held) return s.held.text && s.held.why !== 'access' ? to.held(s.held.text, s.held.why) : giveUp();
      if (s.ended) { shut(); if (++tries > TRIES) return giveUp(); timer = setTimeout(launch, againMs); }
    });
  }
  return {
    /** Starts it; what comes goes to `t` until stop. @param {To} t */
    start(t) {
      shut(); to = t; tries = 0; launch();
      return { key: () => helper?.key(), got: (/** @type {number} */ n) => helper?.got(n), stop: () => { if (to === t) { to = null; shut(); } } };
    },
    /** Where the screen in the video is, in screen points; null while there is none. */
    bounds: () => place,
    /** What may be seen has changed: from here on only a helper that knows it. */
    restart() { if (to) { shut(); tries = 0; launch(); } },
    close() { to = null; shut(); },
  };
}
