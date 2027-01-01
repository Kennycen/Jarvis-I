// @ts-check
// The shell's Mac-only modules stay out of code that Windows and Linux build too. A Mac can't notice that by itself: on
// 29 December 2026 the Windows version stopped compiling this way, and only a release build would have shown it. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SRC = new URL('../../../apps/desktop/src-tauri/src/', import.meta.url);
const read = (/** @type {string} */ f) => fs.readFileSync(new URL(f, SRC), 'utf8').replaceAll('\r\n', '\n');
const GATE = '#[cfg(target_os = "macos")]';

/** Lines that use one of `mods` by its full path, without the Mac's own mark on the line above. */
const strays = (/** @type {string} */ text, /** @type {string[]} */ mods) => text.split('\n').flatMap((line, i, all) =>
  !/^\s*\/\//.test(line) && mods.some((m) => line.includes(`crate::${m}::`)) && all[i - 1]?.trim() !== GATE ? [`${i + 1}: ${line.trim()}`] : []);

const mods = [...read('main.rs').matchAll(/#\[cfg\(target_os = "macos"\)\]\nmod (\w+);/g)].map((m) => m[1]);
assert.ok(mods.includes('fullscreen'), 'the Mac-only modules are found');
for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.rs') && !mods.includes(x.slice(0, -3)))) assert.deepEqual(strays(read(f), mods), [], `${f} uses a Mac-only module on every system`);

// And it catches what it should.
assert.equal(strays('b = match crate::above::middle(app) {', ['above']).length, 1);
assert.equal(strays(`${GATE}\n    crate::above::over(&w);`, ['above']).length, 0);
console.log('macmodules tests: passed');
