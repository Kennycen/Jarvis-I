// @ts-check
// Who gets the video of the screen (film.mjs), and how fast it may go. Every phone says which picture it has shown; the
// next ones are only made once it has, so nothing queues up on the way. That is what keeps the delay short on slow Wi-Fi.
// One phone that hangs doesn't hold up the others: it is left out until it answers, and then starts with a whole picture.
const STUCK_MS = 2000, CHECK_MS = 500;

/** @typedef {{ sendBytes: (b: Buffer) => boolean, send: (m: any) => unknown }} Phone
 *  @typedef {{ needsKey: boolean, seen: number, stuck: boolean, waits: number }} Row  waits: since when a picture is on its way to it; 0: none is */

/** start: film.mjs' start. onGone(phones): no video any more; these were watching. log(o): how it went, once it stops.
 *  @param {{ start: ReturnType<typeof import('./film.mjs').createPhoneFilm>['start'], onGone: (phones: Phone[]) => void, log?: (o: Record<string, number | string>) => void, now?: () => number }} o */
export function createViewers({ start, onGone, log = () => {}, now = Date.now }) {
  /** @type {Map<Phone, Row>} */ const rows = new Map();
  /** @type {ReturnType<typeof start> | null} */ let film = null;
  /** @type {import('./film.mjs').Config | null} */ let config = null;
  /** @type {ReturnType<typeof setInterval> | undefined} */ let timer;
  /** @type {Map<number, number>} */ let shownAt = new Map(); // picture → when it was on the Mac's screen
  /** @type {number[]} */ let delays = [];
  let last = 0, told = 0, heldText = '', heldWhy = '', frames = 0, bytes = 0, from = 0;

  const reset = () => { last = told = 0; shownAt = new Map(); for (const r of rows.values()) Object.assign(r, { needsKey: true, seen: 0, stuck: false, waits: 0 }); };
  /** The helper hears of the picture that everyone who keeps up has shown. */
  function credit() {
    const n = Math.min(...[...rows.values()].filter((r) => !r.stuck).map((r) => r.seen));
    if (Number.isFinite(n) && n > told) { told = n; for (const k of shownAt.keys()) if (k <= n) shownAt.delete(k); film?.got(n); }
  }
  function begin() {
    reset(); config = null; heldText = heldWhy = ''; delays = []; frames = bytes = 0; from = now();
    timer = setInterval(() => {
      for (const r of rows.values()) if (!r.stuck && r.waits && now() - r.waits > STUCK_MS) { r.stuck = true; r.needsKey = true; }
      credit();
    }, CHECK_MS);
    timer.unref?.();
    film = start({
      config(c) { config = c; heldText = ''; reset(); for (const p of rows.keys()) p.send({ kind: 'video', ...c }); },
      frame(buf, { n, key, at }) {
        last = n; heldText = ''; frames++; shownAt.set(n, at);
        for (const [p, r] of rows) {
          if (r.stuck) continue;
          if ((r.needsKey && !key) || !p.sendBytes(buf)) { r.needsKey = true; r.seen = n; continue; } // it has nothing to build on
          if (r.needsKey) r.needsKey = false;
          bytes += buf.length; r.waits ||= now();
        }
        credit();
      },
      held(text, why) { heldWhy = why; if (text !== heldText) { heldText = text; for (const p of rows.keys()) p.send({ kind: 'notice', text }); } },
      gone() { const all = [...rows.keys()]; end(); rows.clear(); onGone(all); },
    });
  }
  function end() {
    clearInterval(timer);
    const f = film; film = null; config = null; f?.stop();
    if (!frames && !heldWhy) return;
    const d = delays.sort((a, b) => a - b), at = (/** @type {number} */ q) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * q))] ?? -1);
    // From the Mac's screen to the phone's and the word back: a little more than what they see.
    log({ frames, seconds: Math.round((now() - from) / 1000), kb: Math.round(bytes / 1024), ms: at(0.5), slow: at(0.95), ...(heldWhy ? { held: heldWhy } : {}) });
    frames = 0; heldWhy = '';
  }
  return {
    /** This phone wants it (again: from a whole picture). @param {Phone} p */
    add(p) {
      const fresh = !rows.has(p);
      rows.set(p, { needsKey: true, seen: last, stuck: false, waits: 0 });
      if (!film) return begin();
      if (config) p.send({ kind: 'video', ...config });
      if (heldText && fresh) p.send({ kind: 'notice', text: heldText });
      film.key(); credit();
    },
    /** @param {Phone} p */
    drop(p) { if (rows.delete(p) && film) { if (rows.size) credit(); else end(); } },
    /** This phone has shown picture n. @param {Phone} p @param {unknown} n */
    seen(p, n) {
      const r = rows.get(p);
      if (!r || !film || typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > last) return;
      const at = shownAt.get(n);
      if (at && delays.length < 5000) delays.push(now() - at);
      if (r.stuck) { r.stuck = false; r.needsKey = true; r.seen = last; r.waits = 0; film.key(); return credit(); }
      if (n > r.seen) r.seen = n;
      r.waits = r.seen < last ? now() : 0;
      credit();
    },
    has: (/** @type {Phone} */ p) => rows.has(p),
    close() { rows.clear(); if (film) end(); },
  };
}
