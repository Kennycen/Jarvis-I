// @ts-check
// The files Jarvis made (make_file): documents and pictures in its own folder, Jarvis/Files in the home folder. New files only,
// never over another one (safety.mjs checkMade). The overlay's card knows only its own part's id; the file behind it is
// looked up here by name, and a copy goes to Downloads when Download is clicked.
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { SAFE, checkMade } from '../safety/safety.mjs';

const KINDS = new Set(['pdf', 'png', 'jpg']);
const GONE = "That file isn't there any more. Ask me to make it again.";
/** @typedef {{ name: string, path: string, bytes: number, at: number }} Made
 *  @typedef {ReturnType<typeof createMadeFiles>} MadeFiles */

/** A plain file name from a title. @param {unknown} title */
export const fileTitle = (title) => String(title ?? '').normalize('NFC').replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 60).trim() || 'File';

/** Copies `from` into `dir` as "name.ext", or "name (2).ext" when that's taken. @param {string} from @param {string} dir @param {string} name @param {string} ext @param {(p: string) => void} [check] */
async function putNew(from, dir, name, ext, check = () => {}) {
  for (let i = 1; i < 200; i++) {
    const to = path.join(dir, `${name}${i > 1 ? ` (${i})` : ''}.${ext}`);
    check(to);
    try { await fs.copyFile(from, to, constants.COPYFILE_EXCL); return to; } catch (e) { if (/** @type {any} */ (e)?.code !== 'EEXIST') throw e; }
  }
  throw new Error('There are too many files with that name. Give it another title.');
}

/** @param {{ dir: string, downloads: string }} o */
export function createMadeFiles({ dir, downloads }) {
  /** @param {unknown} name @returns {Promise<Made>} */
  async function one(name) {
    const n = String(name ?? ''), p = path.join(dir, n), ext = path.extname(n).slice(1).toLowerCase();
    const s = n && path.basename(n) === n && KINDS.has(ext) ? await fs.lstat(p).catch(() => null) : null;
    if (!s?.isFile()) throw new Error(GONE);
    return { name: n, path: p, bytes: s.size, at: s.birthtimeMs || s.mtimeMs };
  }
  /** Newest first. @returns {Promise<Made[]>} */
  async function list() {
    const names = await fs.readdir(dir).catch(() => []), all = await Promise.all(names.map((n) => one(n).catch(() => null)));
    return all.filter((f) => f !== null).sort((a, b) => b.at - a.at);
  }
  return {
    dir, list,
    /** Keeps the finished file `from` under this title. @param {string} title @param {string} ext @param {string} from @returns {Promise<Made>} */
    async keep(title, ext, from) {
      if (!KINDS.has(ext)) throw new Error(`I can't make a ${ext} file.`);
      await fs.mkdir(dir, { recursive: true });
      if ((await fs.lstat(dir)).isSymbolicLink()) throw new Error(`${dir} leads to another place, so I didn't put the file there: I only use my own folder.`);
      const p = await putNew(from, dir, fileTitle(title), ext, (to) => { const v = checkMade(to, dir); if (v.level !== SAFE) throw new Error(v.reason); });
      return one(path.basename(p));
    },
    path: async (/** @type {unknown} */ name) => (await one(name)).path,
    /** The newest one whose name has these words, or null. @param {string} words */
    async find(words) {
      const want = fileTitle(words).toLowerCase(), all = await list();
      return all.find((f) => f.name.toLowerCase() === want || f.name.toLowerCase().replace(/\.\w+$/, '') === want) ?? all.find((f) => want.split(' ').every((w) => f.name.toLowerCase().includes(w))) ?? null;
    },
    /** A copy in Downloads; its path. @param {unknown} name */
    async download(name) { const f = await one(name), ext = path.extname(f.name); return putNew(f.path, downloads, f.name.slice(0, -ext.length), ext.slice(1)); },
  };
}
