// Putting a finished file in an older one's place (platform/replacefile.mjs): on Windows another program can hold the old
// one for a moment, and what was being saved must not get lost over that. Run: npm test -- replacefile
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { replaceFile } from '../../src/platform/replacefile.mjs';

const busy = (times, code = 'EPERM') => { const f = async () => { if (f.n++ < times) throw Object.assign(new Error(code), { code }); }; f.n = 0; return f; };
{ const r = busy(3); await replaceFile('a', 'b', { platform: 'win32', rename: r }); assert.equal(r.n, 4, 'again until it is free'); }
{ const r = busy(99, 'EBUSY'); await assert.rejects(replaceFile('a', 'b', { platform: 'win32', rename: r, tries: 3 }), /EBUSY/); assert.equal(r.n, 3, 'not for ever'); }
{ const r = busy(1, 'ENOENT'); await assert.rejects(replaceFile('a', 'b', { platform: 'win32', rename: r }), /ENOENT/); assert.equal(r.n, 1, 'something else is wrong: waiting does not help'); }
{ const r = busy(1); await assert.rejects(replaceFile('a', 'b', { platform: 'darwin', rename: r }), /EPERM/); assert.equal(r.n, 1, 'on a Mac it is a real refusal'); }

// For real: the settings are saved while something has the old file open, and no half-made file stays behind.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-replace-'));
process.env.JARVIS_DATA_DIR = dir;
try {
  const { writeJson } = await import('../../src/memory/store.mjs'), file = path.join(dir, 'settings.json');
  await writeJson(file, { n: 1 });
  const fd = fs.openSync(file, 'r'); setTimeout(() => fs.closeSync(fd), 300);
  await writeJson(file, { n: 2 });
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).n, 2);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')), []);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('replace file tests: passed');
