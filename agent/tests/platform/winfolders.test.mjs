// Where Windows keeps the Desktop, Documents and the rest: OneDrive moves them (platform/winfolders.mjs).
// No system calls: the registry's answer is a stand-in. Run: npm test -- winfolders
import assert from 'node:assert/strict';
import { foldersLine, movedFolders, realFolder } from '../../src/platform/winfolders.mjs';

const home = 'C:\\Users\\kim';
const REG = `\r\nHKEY_CURRENT_USER\\Software\\...\\User Shell Folders\r\n    Desktop    REG_EXPAND_SZ    C:\\Users\\kim\\OneDrive\\Desktop\r\n    Personal    REG_EXPAND_SZ    %OneDrive%\\Documents\r\n`
  + '    My Pictures    REG_EXPAND_SZ    %USERPROFILE%\\Pictures\r\n    My Video    REG_EXPAND_SZ    %NOPE%\\Videos\r\n    {374DE290-123F-4565-9164-39C4925E467B}    REG_EXPAND_SZ    D:\\Down loads\r\n    Startup    REG_EXPAND_SZ    C:\\x\r\n\r\n';
const o = { platform: 'win32', env: { OneDrive: 'E:\\OneDrive - Acme' } };
const moved = movedFolders(home, { ...o, run: () => REG });
assert.deepEqual(moved, { Desktop: 'C:\\Users\\kim\\OneDrive\\Desktop', Documents: 'E:\\OneDrive - Acme\\Documents', Downloads: 'D:\\Down loads' }, 'only the ones that moved, and only what can be read');
assert.deepEqual(movedFolders(home, { ...o, run: () => { throw new Error('no reg'); } }), {});
assert.deepEqual(movedFolders('/Users/kim', { platform: 'darwin', run: () => REG }), {});

assert.equal(realFolder('~/Desktop', moved, 'win32'), 'C:\\Users\\kim\\OneDrive\\Desktop');
assert.equal(realFolder('~/Pictures', moved, 'win32'), '~/Pictures'); assert.equal(realFolder('~/Movies', moved, 'win32'), '~/Videos');
for (const t of ['Notepad', 'https://example.org', '~/Desktop/plan.txt', '~/']) assert.equal(realFolder(t, moved, 'win32'), t);
assert.equal(realFolder('~/Movies', {}, 'darwin'), '~/Movies');

assert.equal(foldersLine({}), ''); assert.match(foldersLine(moved), /Desktop is C:\\Users\\kim\\OneDrive\\Desktop; Documents is E:/);
console.log('winfolders tests: passed');
