// @ts-check
// work_on_file: what is in a zip or tar archive, and unpacking it into a new folder. Node alone, so it is the same on every
// computer. Archives come from strangers: a name that leaves the folder stops everything, links are left out, the count and
// the unpacked size have limits that are kept while unpacking (whatever the archive says about itself), and nothing that comes
// out can be run. The zip and tar formats are from their public descriptions (PKWARE's APPNOTE, POSIX pax, GNU tar).
import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import zlib from 'node:zlib';

export const MAX_FILES = 5000, MAX_BYTES = 1024 ** 3;

/** @typedef {{ name: string, dir: boolean, size: number, from: string, start: number, packed: number, method: number, crc?: number, locked?: boolean, local?: boolean }} Entry
 *  from, start, packed: where its bytes are. method: 0 as is, 8 deflate. local: start is at a zip entry's own header.
 *  @typedef {{ entries: Entry[], links: number, bytes: number, maxBytes: number }} Archive  links: how many were left out. */

const damaged = () => new Error('This archive is damaged or not complete, so I stopped. Download it again, or ask for a new copy.');
const outside = () => new Error("This archive tries to put files outside its own folder. That isn't safe, so I didn't touch it.");
const tooBig = (/** @type {number} */ max) => new Error(`What's in this archive is too big for me to unpack (more than ${Math.max(1, Math.round(max / 1024 ** 2)).toLocaleString('en-US')} MB). Open it in the Finder or your file manager instead, if you trust it.`);

/** A name from an archive as a path inside a folder, or null when it isn't one (.., a full path, too long). @param {string} raw */
export function safeName(raw) {
  const s = raw.replace(/\\/g, '/');
  if (s.startsWith('/') || /^[a-z]:/i.test(s)) return null;
  const parts = s.split('/').map((p) => p.replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, '_').trim()).filter((p) => p && p !== '.');
  if (parts.length > 40 || parts.some((p) => p === '..' || Buffer.byteLength(p) > 250)) return null;
  return (process.platform === 'win32' ? parts.map((p) => p.replace(/[<>:"|?*]/g, '_').replace(/\.+$/, '_')) : parts).join('/');
}
/** What a Mac adds to archives for itself. @param {string} name */
const macExtra = (name) => /(^|\/)(__MACOSX(\/|$)|\.DS_Store$|\._[^/]*$)/.test(name);

/** Reads a piece of a file; a file that ends before it is damaged. @param {fs.FileHandle} h @param {number} at @param {number} n */
async function piece(h, at, n) {
  const b = Buffer.alloc(n), { bytesRead } = await h.read(b, 0, n, at);
  if (bytesRead !== n) throw damaged();
  return b;
}
const nameOf = (/** @type {Buffer} */ b) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return b.toString('latin1'); } };

/** Collects entries and keeps the limits. @param {number} maxFiles @param {number} maxBytes */
function collector(maxFiles, maxBytes) {
  /** @type {Archive} */
  const a = { entries: [], links: 0, bytes: 0, maxBytes };
  let seen = 0;
  /** @param {string} raw @param {'file' | 'dir' | 'link'} kind @param {Omit<Entry, 'name' | 'dir'>} rest */
  const add = (raw, kind, rest) => {
    if (++seen > maxFiles * 2) throw new Error(`This archive has more than ${maxFiles.toLocaleString('en-US')} files, which is more than I unpack.`);
    const name = safeName(raw);
    if (name === null) throw outside();
    if (!name || macExtra(name)) return;
    if (kind === 'link') { a.links++; return; }
    if (a.entries.push({ ...rest, name, dir: kind === 'dir' }) > maxFiles) throw new Error(`This archive has more than ${maxFiles.toLocaleString('en-US')} files, which is more than I unpack.`);
    a.bytes += rest.size;
    if (a.bytes > maxBytes) throw tooBig(maxBytes);
  };
  return { a, add };
}

/** The list at the end of a zip. @param {string} file @param {{ maxFiles?: number, maxBytes?: number }} [o] @returns {Promise<Archive>} */
export async function readZip(file, { maxFiles = MAX_FILES, maxBytes = MAX_BYTES } = {}) {
  const h = await fs.open(file, 'r');
  try {
    const { size } = await h.stat(), n = Math.min(size, 65_557), tail = await piece(h, size - n, n), end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (end < 0 || end + 22 > n) throw new Error("This isn't a zip file, or it is damaged. Download it again, or ask for a new copy.");
    let count = tail.readUInt16LE(end + 10), length = tail.readUInt32LE(end + 12), at = tail.readUInt32LE(end + 16);
    if ((count === 0xffff || length === 0xffffffff || at === 0xffffffff) && end >= 20 && tail.readUInt32LE(end - 20) === 0x07064b50) { // zip64
      const big = await piece(h, Number(tail.readBigUInt64LE(end - 12)), 56);
      if (big.readUInt32LE(0) !== 0x06064b50) throw damaged();
      count = Number(big.readBigUInt64LE(32)); length = Number(big.readBigUInt64LE(40)); at = Number(big.readBigUInt64LE(48));
    }
    if (count > maxFiles * 2) throw new Error(`This archive has more than ${maxFiles.toLocaleString('en-US')} files, which is more than I unpack.`);
    if (length > 32 << 20 || at + length > size) throw damaged();
    const list = await piece(h, at, length), { a, add } = collector(maxFiles, maxBytes);
    for (let p = 0, i = 0; i < count; i++) {
      if (p + 46 > length || list.readUInt32LE(p) !== 0x02014b50) throw damaged();
      const nameLen = list.readUInt16LE(p + 28), extraLen = list.readUInt16LE(p + 30), next = p + 46 + nameLen + extraLen + list.readUInt16LE(p + 32);
      if (next > length) throw damaged();
      let bytes = list.readUInt32LE(p + 24), packed = list.readUInt32LE(p + 20), start = list.readUInt32LE(p + 42);
      const extra = list.subarray(p + 46 + nameLen, p + 46 + nameLen + extraLen);
      for (let e = 0; e + 4 <= extra.length;) {
        const id = extra.readUInt16LE(e), len = extra.readUInt16LE(e + 2);
        if (id === 1) {
          let q = e + 4;
          const big = () => { if (q + 8 > extra.length) throw damaged(); q += 8; return Number(extra.readBigUInt64LE(q - 8)); };
          if (bytes === 0xffffffff) bytes = big();
          if (packed === 0xffffffff) packed = big();
          if (start === 0xffffffff) start = big();
        }
        e += 4 + len;
      }
      const raw = nameOf(list.subarray(p + 46, p + 46 + nameLen)), type = (list.readUInt32LE(p + 38) >>> 16) & 0o170000;
      add(raw, type === 0o120000 ? 'link' : /[/\\]$/.test(raw) || type === 0o040000 ? 'dir' : 'file',
        { size: bytes, from: file, start, packed, method: list.readUInt16LE(p + 10), crc: list.readUInt32LE(p + 16), locked: !!(list.readUInt16LE(p + 8) & 1), local: true });
      p = next;
    }
    return a;
  } finally { await h.close(); }
}

/** A number in a tar header: octal, or binary when the first bit is set. @param {Buffer} b */
function tarNumber(b) {
  if (b[0] & 0x80) { let n = b[0] & 0x7f; for (const x of b.subarray(1)) n = n * 256 + x; return n; }
  const s = b.toString('latin1').replace(/\0.*$/s, '').trim();
  return s ? (/^[0-7]+$/.test(s) ? parseInt(s, 8) : NaN) : 0;
}
/** The files in a tar, or null when it isn't one. @param {string} file @param {{ maxFiles?: number, maxBytes?: number }} [o] @returns {Promise<Archive | null>} */
async function readTar(file, { maxFiles = MAX_FILES, maxBytes = MAX_BYTES } = {}) {
  const h = await fs.open(file, 'r');
  try {
    const { size } = await h.stat(), { a, add } = collector(maxFiles, maxBytes);
    if (size < 512) return null;
    let long = '', longSize = -1;
    for (let at = 0, first = true; at + 512 <= size; first = false) {
      const b = await piece(h, at, 512);
      if (b.every((x) => x === 0)) { if (first) return null; break; }
      const sum = b.reduce((n, x, i) => n + (i >= 148 && i < 156 ? 32 : x), 0);
      if (sum !== tarNumber(b.subarray(148, 156))) { if (first) return null; throw damaged(); }
      const type = String.fromCharCode(b[156]), text = (/** @type {number} */ from, /** @type {number} */ n) => { const s = b.subarray(from, from + n), z = s.indexOf(0); return nameOf(z < 0 ? s : s.subarray(0, z)); };
      const bytes = longSize >= 0 && !/[xgLK]/.test(type) ? longSize : tarNumber(b.subarray(124, 136));
      if (!Number.isSafeInteger(bytes) || bytes < 0) throw damaged();
      const start = at + 512;
      if (start + bytes > size && !/[12]/.test(type)) throw damaged();
      if (/[xgLK]/.test(type)) {
        if (bytes > 1 << 20) throw damaged();
        const body = await piece(h, start, bytes);
        if (type === 'L') long = nameOf(body).replace(/\0.*$/s, '');
        if (type === 'x') {
          for (let p = 0; p < body.length;) {
            const len = Number(/^\d{1,7} /.exec(body.toString('latin1', p, p + 9))?.[0]);
            if (!len || p + len > body.length) throw damaged();
            const [, key, value] = /^\d+ ([^=]+)=(.*)\n$/s.exec(nameOf(body.subarray(p, p + len))) ?? [];
            if (key === 'path') long = value;
            if (key === 'size') longSize = Number(value);
            p += len;
          }
        }
        at = start + Math.ceil(bytes / 512) * 512;
        continue;
      }
      const prefix = b.toString('latin1', 257, 262) === 'ustar' && b[263] === 48 ? text(345, 155) : '';
      const name = long || (prefix ? `${prefix}/${text(0, 100)}` : text(0, 100));
      long = ''; longSize = -1;
      const isLink = type === '1' || type === '2';
      if (type === '5' || (/[0\0]/.test(type) && name.endsWith('/'))) add(name, 'dir', { size: 0, from: file, start, packed: 0, method: 0 });
      else if (isLink) add(name, 'link', { size: 0, from: file, start, packed: 0, method: 0 });
      else if (/[0\0 7]/.test(type)) add(name, 'file', { size: bytes, from: file, start, packed: bytes, method: 0 });
      at = isLink ? start : start + Math.ceil(bytes / 512) * 512; // anything else (a device, a pipe) is passed over
    }
    return a;
  } finally { await h.close(); }
}

/** Lets through at most max bytes. @param {number} max @param {() => Error} why @param {(b: Buffer) => void} [each] */
const limit = (max, why, each) => { let n = 0; return new Transform({ transform(b, _e, done) { n += b.length; if (n > max) done(why()); else { each?.(b); done(null, b); } } }); };

/** What is in an archive (.zip, .tar, .tar.gz, .tgz, .gz). work: an own empty folder for what has to be unzipped first.
 *  @param {string} file @param {string} work @param {{ maxFiles?: number, maxBytes?: number, signal?: AbortSignal }} [o] @returns {Promise<Archive>} */
export async function openArchive(file, work, o = {}) {
  const h = await fs.open(file, 'r'), head = Buffer.alloc(4);
  try { await h.read(head, 0, 4, 0); } finally { await h.close(); }
  if (/\.zip$/i.test(file) || head.readUInt32LE(0) === 0x04034b50) return readZip(file, o);
  const max = o.maxBytes ?? MAX_BYTES;
  let tar = file;
  if (head[0] === 0x1f && head[1] === 0x8b) {
    tar = path.join(work, 'unzipped');
    await fs.rm(tar, { force: true });
    try { await pipeline(createReadStream(file), zlib.createGunzip(), limit(max * 1.1, () => tooBig(max)), createWriteStream(tar, { flags: 'wx' }), { signal: o.signal }); }
    catch (e) { throw /** @type {any} */ (e).code?.startsWith?.('Z_') ? damaged() : e; }
  }
  const a = await readTar(tar, o);
  if (a) return a;
  if (tar === file) throw new Error("This isn't an archive I can read, or it is damaged. I can open .zip, .tar, .tar.gz and .gz.");
  const { size } = await fs.stat(tar), name = safeName(path.basename(file).replace(/\.t?gz$/i, '')) || 'file';
  return { entries: [{ name, dir: false, size, from: tar, start: 0, packed: size, method: 0 }], links: 0, bytes: size, maxBytes: max };
}

/** Where a zip entry's bytes begin: after its own header. @param {Entry} e */
async function startOf(e) {
  if (!e.local) return e.start;
  const h = await fs.open(e.from, 'r');
  try {
    const b = await piece(h, e.start, 30);
    if (b.readUInt32LE(0) !== 0x04034b50) throw damaged();
    return e.start + 30 + b.readUInt16LE(26) + b.readUInt16LE(28);
  } finally { await h.close(); }
}
const canOpen = (/** @type {Entry} */ e) => {
  if (e.locked) throw new Error('This archive is locked with a password, and I can\'t open those. Open it in the Finder or your file manager and type the password there.');
  if (e.method !== 0 && e.method !== 8) throw new Error("This archive is packed in a way I can't read. Try opening it in the Finder or your file manager.");
};

/** One small entry, in memory (a part of a Word file). @param {Entry} e @param {number} max @returns {Promise<Buffer>} */
export async function readEntry(e, max) {
  canOpen(e);
  const big = () => new Error('This file is too big inside for me to read. Save a smaller part of it as its own file and try that.');
  if (e.size > max || e.packed > max) throw big();
  const start = await startOf(e), h = await fs.open(e.from, 'r');
  try {
    const b = await piece(h, start, e.packed);
    return e.method === 8 ? zlib.inflateRawSync(b, { maxOutputLength: max }) : b;
  } catch (err) {
    const code = /** @type {any} */ (err).code;
    throw code === 'ERR_BUFFER_TOO_LARGE' ? big() : code?.startsWith?.('Z_') ? damaged() : err;
  } finally { await h.close(); }
}

/** Unpacks into a folder it makes itself; when something is wrong the folder is taken away again. mayWrite is asked for the folder
 *  and for every file: what it refuses is left out and named. mark: called with the folder before it counts as done.
 *  @param {Archive} a @param {string} to a folder that isn't there yet
 *  @param {{ mayWrite: (p: string) => Promise<string>, signal?: AbortSignal, mark?: (dir: string) => Promise<void> }} o
 *  @returns {Promise<{ files: number, bytes: number, skipped: string[], dir: string }>} */
export async function unpack(a, to, { mayWrite, signal, mark }) {
  a.entries.forEach(canOpen);
  const root = path.resolve(await mayWrite(to)), room = await fs.statfs(path.dirname(root)).catch(() => null);
  if (room && room.bavail * room.bsize < a.bytes + 200 * 1024 ** 2) throw new Error('There isn\'t enough free space on this disk to unpack it. Free up some space first.');
  await fs.mkdir(root); // fails when it is there already
  /** @type {Map<string, 'file' | 'dir'>} */
  const made = new Map([['', 'dir']]);
  const key = (/** @type {string} */ s) => s.normalize('NFC').toLowerCase();
  /** @type {string[]} */
  const skipped = [];
  let files = 0, bytes = 0;
  try {
    for (const e of a.entries) {
      if (signal?.aborted) throw new Error('Stopped.');
      const parts = e.name.split('/'), folders = parts.slice(0, e.dir ? undefined : -1);
      if (folders.some((_, i) => made.get(key(folders.slice(0, i + 1).join('/'))) === 'file') || (!e.dir && made.has(key(e.name)))) { skipped.push(e.name); continue; }
      const full = path.join(root, ...parts);
      if (!full.startsWith(root + path.sep)) throw outside();
      try { if (path.resolve(await mayWrite(full)) !== full) throw new Error('not that place'); } catch { skipped.push(e.name); continue; }
      await fs.mkdir(path.join(root, ...folders), { recursive: true });
      folders.forEach((_, i) => made.set(key(folders.slice(0, i + 1).join('/')), 'dir'));
      if (e.dir) continue;
      made.set(key(e.name), 'file');
      let crc = 0;
      const start = await startOf(e), left = a.maxBytes - bytes;
      const steps = e.packed ? [createReadStream(e.from, { start, end: start + e.packed - 1 }), ...(e.method === 8 ? [zlib.createInflateRaw()] : []), limit(Math.min(left, e.size), damaged, (b) => { crc = zlib.crc32(b, crc); bytes += b.length; })] : [];
      const out = createWriteStream(full, { flags: 'wx', mode: 0o644 });
      if (steps.length) await pipeline([...steps, out], { signal });
      else await new Promise((ok, no) => out.on('error', no).end(() => ok(null)));
      if ((e.crc !== undefined && crc !== e.crc) || (await fs.stat(full)).size !== e.size) throw damaged();
      files++;
    }
    await checkFolder(root, files, bytes);
    await mark?.(root);
  } catch (err) {
    await fs.rm(root, { recursive: true, force: true });
    throw /** @type {any} */ (err).code?.startsWith?.('Z_') ? damaged() : err;
  }
  return { files, bytes, skipped, dir: root };
}

/** What is really there afterwards: plain files and folders only, as many as were written. @param {string} root @param {number} files @param {number} bytes */
async function checkFolder(root, files, bytes) {
  let n = 0, size = 0;
  for (const d of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (d.isDirectory()) continue;
    if (!d.isFile()) throw outside();
    n++; size += (await fs.lstat(path.join(d.parentPath, d.name))).size;
  }
  if (n !== files || size !== bytes) throw damaged();
}
