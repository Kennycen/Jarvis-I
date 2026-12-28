// @ts-check
// Puts a finished file in the place of an older one. On Windows that is refused for as long as another program has the
// old one open (a virus scanner, OneDrive, an editor), usually for some milliseconds: it is tried again for a few seconds
// there, because giving up at once would lose what was being saved. Elsewhere it works the first time or not at all.
import fs from 'node:fs/promises';

const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']);
const TRIES = 12; // 20, 40, 80, 160, 320 ms, then every half second: about 3.6 s in all

/**
 * @param {string} from @param {string} to
 * @param {{ platform?: string, tries?: number, rename?: (from: string, to: string) => Promise<void> }} [o]
 */
export async function replaceFile(from, to, { platform = process.platform, tries = TRIES, rename = fs.rename } = {}) {
  for (let n = 1; ; n++) {
    try { return await rename(from, to); } catch (e) {
      if (platform !== 'win32' || n >= tries || !BUSY.has(/** @type {any} */ (e)?.code)) throw e;
      await new Promise((r) => { setTimeout(r, Math.min(500, 10 * 2 ** n)); });
    }
  }
}
