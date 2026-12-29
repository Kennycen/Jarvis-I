// The card for a meeting that starts soon (overlay/meeting-card.js) and its setting: what it says, that a title is only ever
// text, that a button sends a number and never a link, and where it's loaded. Run: npm test -- ui/meetingcard
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL(`../../../apps/desktop/ui/${p}`, import.meta.url), 'utf8');
const card = read('overlay/meeting-card.js'), host = read('overlay/host.js'), home = read('overlay/agent-home.js'), html = read('desktop.html'), panel = read('panel/panel.js');

const window = { Jarvis: {} };
vm.runInNewContext(card, { window });
assert.equal(window.Jarvis.meetingWords({ title: 'Design review', when: '14:00', place: 'Room 2' }), 'Design review, 14:00, Room 2');
assert.equal(window.Jarvis.meetingWords({ title: 'Dentist', when: '14:00', place: '' }), 'Dentist, 14:00');

// Someone else wrote the title: it goes in as text.
assert.doesNotMatch(card, /innerHTML|insertAdjacentHTML|outerHTML/);
// Usable with a keyboard, a screen reader and right-to-left words; movement comes from .ah, which has its reduced version.
assert.match(card, /b\.type = 'button'; b\.setAttribute\('aria-label', label\)/); assert.match(card, /aria-live', 'polite'/); assert.match(card, /title\.dir = 'auto'/); assert.match(card, /mk\('bdi'/);
assert.doesNotMatch(card, /@keyframes|animation:|transition:/);
assert.match(card, /do: 'join', id: i\.id/); assert.doesNotMatch(card, /https?:|\.link\b|href/);
assert.match(host, /m\.kind === 'meeting'\)[^\n]*send\(\{ type: 'meeting', \.\.\.x \}\)[^\n]*meetingCard\?\.set\(m\)/);
const at = (f) => { const i = html.indexOf(`overlay/${f}.js"`); assert.ok(i > 0, f); return i; };
assert.ok(at('meeting-card') < at('agent-home')); assert.match(home, /col\.append\(R\.meetingCard\.el\);\s+if \(R\.steps\)/, 'on top'); assert.match(home, /R\.meetingCard\?\.rect\(\)/, 'clicks reach it');

// The setting: the switch, the minutes only while it's on, and what to do without permission.
assert.match(panel, /toggle\('Meeting alerts'/); assert.match(panel, /mt\?\.on \? el[^\n]*meetinglead:/); assert.match(panel, /mt\?\.denied \? el[^\n]*role: 'status'[^\n]*System Settings[^\n]*calendaraccess/);
const F = {}; vm.runInNewContext(read('panel/features.js'), { window: F });
const row = (meetings) => F.JarvisFeatures.features({ os: 'mac', snap: true, model: { id: 'x' }, mode: 'background', actions: true, voiceMode: 'classic', geminiKey: true, replies: 'voice', macros: { list: [], last: null }, voice: { on: true, keys: '⌃⌥', wake: true, wakeWord: false }, private: { app: null, apps: [] }, phone: { enabled: false }, connections: [], outside: { on: false }, secondBrain: {}, meetings }).flatMap((g) => g.items).find((x) => x.id === 'meetings');
assert.match(row({ on: true, lead: 15 }).text, /^On\. I tell you 15 minutes before\.$/); assert.match(row({ on: false, lead: 10 }).text, /^Off\./); assert.equal(row(null), undefined, 'only where it works');
// Asked about it, Jarvis knows where it is, and doesn't offer it where it doesn't work.
const { aboutJarvis } = await import('../../src/core/about.mjs');
const man = (mac) => aboutJarvis({ name: 'R', looks: ['A', 'B'], mac, linux: false, snap: true, pointer: true, voice: true, hotkeys: true, wake: true });
assert.match(man(true), /Routines \([^)]*Meeting Alerts: [^)]*off until they switch it on/); assert.doesNotMatch(man(false), /Meeting Alerts/);
console.log('meetingcard tests: passed');
