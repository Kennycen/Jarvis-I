// The panel's "What I can do" page: every row leads to a page that exists or has words to try, says what's missing
// before it can work, and shows only what this computer can do. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL(`../../../apps/desktop/${p}`, import.meta.url), 'utf8');
const window = {};
vm.runInNewContext(read('ui/panel/features.js'), { window });
const F = window.JarvisFeatures;
const panel = read('ui/panel/panel.js'), html = read('ui/panel/index.html');
const plain = (x) => JSON.parse(JSON.stringify(x));

const mac = { os: 'mac', snap: true, model: { id: 'x' }, mode: 'background', actions: true, voiceMode: 'classic', geminiKey: true, replies: 'voice', macros: { list: [], last: null },
  voice: { on: true, keys: '⌃⌥', wake: true, wakeWord: false }, private: { app: null, apps: [] }, phone: { enabled: false }, connections: [], outside: { on: false }, secondBrain: {} };
const win = { ...mac, os: 'win', snap: false, macros: null, private: null };
const rows = (s) => plain(F.features(s)).flatMap((g) => g.items);
const by = (s, id) => rows(s).find((x) => x.id === id);
// Words to try name apps the computer has, and no clicks at the pointer where the helper can't.
assert.equal(by(mac, 'quick').say, 'Open Safari'); assert.equal(by(win, 'quick').say, 'Open Notepad'); assert.ok(!/click/.test(by(win, 'quick').text));
assert.match(by(win, 'act').say, /^Open Notepad/); assert.ok(!/Safari|Notes and|Finder/.test(JSON.stringify(rows(win).map((x) => [x.say, x.text]))));

// Groups are the page's tabs, and each is short enough to read at a glance.
const groups = plain(F.features(mac));
assert.ok(groups.length >= 4 && groups.length <= 6);
for (const g of groups) { assert.ok(g.id && g.label); assert.ok(g.items.length >= 3 && g.items.length <= 9, `${g.label}: ${g.items.length}`); }
const ids = rows(mac).map((x) => x.id);
assert.equal(new Set(ids).size, ids.length, 'no row twice');

// Every row does something, and every page and tab it opens exists.
const pages = [...html.matchAll(/data-page="([a-z]+)"/g)].map((m) => m[1]);
const TABS = { abilities: ['skills', 'macros', 'connections', 'routines'], listening: ['talking', 'handsfree'], model: ['default', 'accounts', 'crew'], memory: ['facts', 'commits', 'notes'] };
for (const s of [mac, win, { ...mac, model: null, voice: null, geminiKey: false, actions: false }]) for (const x of rows(s)) {
  assert.ok(x.name && x.text, `${x.id} says what it is`);
  assert.ok(x.say || x.page || x.act || x.plain, `${x.id} leads somewhere`);
  if (x.page) assert.ok(pages.includes(x.page), `${x.id}: page ${x.page}`);
  if (x.tab) { assert.ok(TABS[x.page]?.includes(x.tab), `${x.id}: tab ${x.tab}`); assert.ok(panel.includes(`'${x.tab}'`), `${x.tab} is a tab in panel.js`); }
}

// Something is missing: the row says what, and its button goes there instead of to words that would fail.
assert.ok(by(mac, 'files').say && !by(mac, 'files').missing);
assert.match(by(mac, 'web').say, /news/); assert.ok(by({ ...mac, actions: false }, 'make').say, 'making a PDF works with file edits switched off');
assert.ok(!by(mac, 'transcribe').missing); assert.match(by({ ...win, geminiKey: false, openaiKey: false }, 'transcribe').missing, /key/); assert.ok(by(win, 'transcribe').say, 'a Gemini key does it there');
const off = by({ ...mac, actions: false }, 'files');
assert.match(off.missing, /Allow file edits/); assert.equal(off.page, 'general');
assert.match(by({ ...mac, mode: 'guide' }, 'act').missing, /Guide/); assert.equal(by({ ...mac, mode: 'guide' }, 'act').page, 'home');
assert.match(by({ ...mac, geminiKey: false }, 'live').missing, /key/i);
for (const x of rows({ ...mac, model: null })) if (x.say) assert.fail(`${x.id}: nothing to try with no AI connected`);
assert.equal(by({ ...mac, model: null }, 'weather').page, 'model');
// On already: said, so nobody switches it off by accident.
assert.match(by(mac, 'talk').text, /⌃⌥/); assert.match(by({ ...mac, phone: { enabled: true } }, 'phone').text, /^On/);

// Only what this computer can do.
for (const id of ['calendar', 'message', 'settings', 'private', 'area', 'macros']) { assert.ok(by(mac, id), `${id} on a Mac`); assert.ok(!by(win, id), `${id} not on Windows`); }
assert.ok(!by({ ...mac, voice: null }, 'talk'));
assert.doesNotMatch(JSON.stringify(rows(win)), /\bMac\b/);
// Sending always asks: said where people would worry about it.
assert.match(by(mac, 'message').text, /ask/i);

// A Live call that watches the screen says so, before anybody starts one.
assert.match(by({ ...mac, liveWatch: true }, 'live').text, /see your screen/); assert.doesNotMatch(by(mac, 'live').text, /see your screen/);
assert.equal(by({ ...mac, hidden: { apps: [], open: [] } }, 'hide').page, 'general'); assert.match(by({ ...mac, hidden: { apps: [{ id: 'a', name: 'A' }], open: [] } }, 'hide').text, /^1 app/); assert.ok(!by(win, 'hide'));
assert.equal(by({ ...mac, steadyPointer: false }, 'steady').page, 'general'); assert.match(by({ ...mac, steadyPointer: true }, 'steady').text, /^On/); assert.ok(!by(win, 'steady'));

// Finding: by its name, its words or what people call it; every word has to match; nothing found is an empty list.
assert.ok(rows(mac).some((r) => r.id === 'visual' && r.name === 'Explain it with a visual' && r.say === 'Show me how bubble sort works'), 'the visuals row');
assert.ok(rows(mac).some((r) => r.id === 'livecams' && r.say === 'Show me live footage around the world'), 'the live cameras row');
const find = (q, s = mac) => plain(F.find(F.features(s), q)).map((x) => x.id);
assert.ok(find('pdf').includes('files')); assert.ok(find('email').includes('message') || find('email').includes('connections'));
assert.ok(find('dark mode').includes('settings')); assert.ok(find('shortcut').includes('shortcuts')); assert.ok(find('quit').includes('quit'));
assert.deepEqual(find('zzzz'), []); assert.equal(find('  ').length, ids.length);
console.log('features tests: passed');
