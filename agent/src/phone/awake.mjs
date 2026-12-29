// @ts-check
// The Mac doesn't fall asleep by itself while a phone is connected, and its screen stays on while a phone looks at it:
// a dark screen locks, and then nothing can be shown or worked. Both end a little after the phone leaves, and with
// Jarvis itself (caffeinate -w). Closing the lid or choosing Sleep still puts it to sleep.
import { spawn } from 'node:child_process';

const LINGER_MS = 2 * 60_000; // a phone that locks for a moment comes back to the same Mac

/** @typedef {{ kill(): unknown }} Running */
/** @param {{ screen: boolean }} o @returns {Running | null} */
function caffeinate({ screen }) {
  if (process.platform !== 'darwin') return null;
  const p = spawn('/usr/bin/caffeinate', [screen ? '-di' : '-i', '-w', String(process.pid)], { stdio: 'ignore' });
  p.on('error', () => {}); p.unref();
  return p;
}

/** @param {{ run?: (o: { screen: boolean }) => Running | null, lingerMs?: number }} [o] */
export function createAwake({ run = caffeinate, lingerMs = LINGER_MS } = {}) {
  /** @type {Running | null} */ let on = null;
  /** @type {NodeJS.Timeout | undefined} */ let later;
  let level = 0, want = 0; // 0 nothing, 1 the Mac, 2 its screen too
  /** @param {number} to */
  const set = (to) => {
    clearTimeout(later); later = undefined;
    if (to === level) return;
    const before = on;
    level = to; on = to ? run({ screen: to === 2 }) : null;
    before?.kill();
  };
  return {
    /** How many phones are connected, and whether one is looking at the screen. @param {number} n */
    phones(n, looking = false) {
      const to = !n ? 0 : looking ? 2 : 1;
      if (to >= level) set(to); else if (!later) { later = setTimeout(() => set(want), lingerMs); later.unref?.(); }
      want = to;
    },
    stop() { want = 0; set(0); },
  };
}
