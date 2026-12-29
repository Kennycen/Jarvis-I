// The files Jarvis made: kept in its own folder, never over another one, copied to Downloads only when asked.
// Run: npm test -- madefiles
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createMadeFiles } from '../../src/screen/madefiles.mjs';

const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'jarvis-made-'))), dir = path.join(root, 'Jarvis', 'Files'), downloads = path.join(root, 'Downloads');
await fs.mkdir(downloads, { recursive: true });
const src = path.join(root, 'work.pdf'); await fs.writeFile(src, '%PDF-1.4 one');
const made = createMadeFiles({ dir, downloads });

assert.deepEqual(await made.list(), [], 'no folder yet: nothing made');
const a = await made.keep('News: today / "now"', 'pdf', src);
assert.equal(a.name, 'News today now.pdf'); assert.equal(await fs.readFile(path.join(dir, a.name), 'utf8'), '%PDF-1.4 one'); assert.equal(a.bytes, 12);
const b = await made.keep('News: today / "now"', 'pdf', src);
assert.equal(b.name, 'News today now (2).pdf', 'the first one stays');
assert.equal((await made.keep('../../.zshrc', 'png', src)).name, 'zshrc.png'); assert.equal((await made.keep('  ', 'png', src)).name, 'File.png');
await assert.rejects(made.keep('x', 'command', src), /can't make/);
assert.equal((await made.list())[0].name, 'File.png', 'newest first');

// Only its own files, by name: no path, no link that leads out.
await fs.writeFile(path.join(root, 'secret.pdf'), 'secret'); await fs.symlink(path.join(root, 'secret.pdf'), path.join(dir, 'link.pdf'));
for (const n of ['../secret.pdf', path.join(root, 'secret.pdf'), 'link.pdf', '', 'gone.pdf', '..', null]) await assert.rejects(made.path(n), /isn't there any more/, String(n));
assert.ok(!(await made.list()).some((f) => f.name === 'link.pdf'));
assert.equal(await made.path(a.name), path.join(dir, a.name));
assert.equal((await made.find('news today')).name.startsWith('News today'), true); assert.equal(await made.find('holiday'), null);

const d = await made.download(a.name);
assert.equal(d, path.join(downloads, a.name)); assert.equal(await made.download(a.name), path.join(downloads, 'News today now (2).pdf'), 'never over a file that is there');
// A folder that is a link to somewhere else is not used.
const out = path.join(root, 'out'); await fs.mkdir(out); await fs.symlink(out, path.join(root, 'Linked'));
await assert.rejects(createMadeFiles({ dir: path.join(root, 'Linked'), downloads }).keep('x', 'pdf', src), /own folder/);
assert.deepEqual(await fs.readdir(out), []);
await fs.rm(root, { recursive: true });
console.log('made files ok');
