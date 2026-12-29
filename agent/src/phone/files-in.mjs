// @ts-check
// What a phone sends along with a question. A photo goes to the AI with it and isn't kept. Anything else is saved in
// ~/Jarvis/Files/From phone: under a new name, for this user only, marked as from outside (so macOS checks it before it
// ever opens), and never opened by this. checkPhoneAction (safety.mjs) has said yes before.
import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const NAME = 120;

/** A file name that is only a name: no folders, nothing hidden, no signs that mislead. @param {unknown} name */
export function cleanName(name) {
  const last = String(name ?? '').normalize('NFC').split(/[/\\]/).pop() ?? '';
  const n = last.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/[:*?"<>|]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '');
  if (!n) return 'File';
  const ext = path.extname(n).slice(0, 12);
  return n.length <= NAME ? n : `${n.slice(0, NAME - ext.length)}${ext}`;
}

/** What kind of picture this is, by what is in it, or null. @param {Buffer} b */
export function pictureType(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

/** macOS's own mark for what came from somewhere else. @param {string} file @returns {Promise<void>} */
const quarantine = (file) => new Promise((resolve) => {
  if (process.platform !== 'darwin') return resolve();
  execFile('/usr/bin/xattr', ['-w', 'com.apple.quarantine', `0081;${Math.floor(Date.now() / 1000).toString(16)};Jarvis;`, file], () => resolve());
});

/**
 * photo: sent to be looked at. Resolves to the picture for the AI, or to where the file is now.
 * @param {{ name: string, data: Buffer, photo: boolean }} it
 * @param {{ dir: string, fit: (file: string) => Promise<unknown>, mark?: (file: string) => Promise<void> }} o  fit: makes a picture small enough (tools.mjs fitImage)
 * @returns {Promise<{ image?: { type: 'image', mediaType: string, data: string }, path?: string }>}
 */
export async function takeIn({ name, data, photo }, { dir, fit, mark = quarantine }) {
  const type = photo ? pictureType(data) : null;
  if (type) {
    const own = await fs.mkdtemp(path.join(os.tmpdir(), 'jarvis-photo-')), file = path.join(own, `photo.${type.split('/')[1]}`);
    try {
      await fs.writeFile(file, data, { mode: 0o600 });
      await fit(file);
      return { image: { type: 'image', mediaType: type, data: (await fs.readFile(file)).toString('base64') } };
    } finally { await fs.rm(own, { recursive: true, force: true }).catch(() => {}); }
  }
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  if (!(await fs.lstat(dir)).isDirectory()) throw new Error(`${dir} is not a folder`);
  const clean = cleanName(name), ext = path.extname(clean), stem = clean.slice(0, clean.length - ext.length);
  for (let n = 1; n < 1000; n++) {
    const file = path.join(dir, n === 1 ? clean : `${stem} ${n}${ext}`);
    let f;
    try { f = await fs.open(file, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600); } catch (/** @type {any} */ e) { if (e?.code === 'EEXIST') continue; throw e; }
    try { await f.writeFile(data); } finally { await f.close(); }
    await mark(file);
    return { path: file };
  }
  throw new Error('too many files with that name');
}
