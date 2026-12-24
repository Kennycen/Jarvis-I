// Finding a Mac app by the name people use for it ("Outlook" for "Microsoft Outlook"). Run: npm test -- macapps
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listApps, pickApp } from '../../src/platform/macapps.mjs';

const APPS = ['Microsoft Outlook', 'Microsoft Word', 'Microsoft Excel', 'Google Chrome', 'Google Chrome Canary', 'Visual Studio Code', 'Visual Studio', 'zoom.us', 'Notes', 'Notes Plus', 'Adobe Photoshop 2027', 'Adobe Photoshop Uninstaller', 'Blue Mail', 'Spark Mail', 'Éditeur'];
const one = (n) => pickApp(APPS, n).app;
assert.equal(one('Outlook'), 'Microsoft Outlook');
assert.equal(one('outlook app'), 'Microsoft Outlook', '"app" is not part of a name');
assert.equal(one('Outlook.app'), 'Microsoft Outlook');
assert.equal(one('chrome'), 'Google Chrome', 'the one with the fewest other words');
assert.equal(one('notes'), 'Notes', 'the whole name first');
assert.equal(one('studio code'), 'Visual Studio Code');
assert.equal(one('photoshop'), 'Adobe Photoshop 2027', 'never an uninstaller nobody asked for');
assert.equal(one('zoom'), 'zoom.us');
assert.equal(one('editeur'), 'Éditeur');
assert.equal(one('Out'), null, 'part of a word is a guess');
assert.deepEqual(pickApp(APPS, 'mail'), { app: null, several: ['Blue Mail', 'Spark Mail'] }, 'two as good: neither is picked');
for (const n of ['', '  ', 'app', '???']) assert.deepEqual(pickApp(APPS, n), { app: null, several: [] });

// The folders apps live in, and one folder down (Adobe keeps each app in its own). Folders that aren't there are fine.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apps-'));
for (const d of ['One.app/Contents', 'Suite/Two.app', 'Suite/Deep/Three.app', 'Not an app']) fs.mkdirSync(path.join(dir, d), { recursive: true });
fs.writeFileSync(path.join(dir, 'file.txt'), '');
assert.deepEqual((await listApps([dir, path.join(dir, 'gone')])).sort(), ['One', 'Two']);
fs.rmSync(dir, { recursive: true, force: true });
console.log('mac apps: ok');
