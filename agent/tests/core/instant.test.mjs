// Instant commands (instant.mjs): what counts as one, and what goes to the model. The cases come from Freefall's
// tests/test_instant*.py (MIT, see instant.mjs). Run: npm test -- instant
import assert from 'node:assert/strict';
import { isBrowser, isHarmless, keyCombo, matchInstant as m, saidOf } from '../../src/core/instant.mjs';

const scroll = (amount) => ({ kind: 'scroll', amount }), pages = (n) => ({ kind: 'scroll', pages: n });
const key = (k, nav) => ({ kind: 'key', key: k, ...(nav ? { nav } : {}) }), open = (target) => ({ kind: 'open', target }), type = (text) => ({ kind: 'type', text }), click = { kind: 'click' };

for (const [text, want] of [
  ['scroll down', scroll(3)], ['Scroll up 5', scroll(-5)], ['scroll down by 2 notches', scroll(2)], ['scroll down a bit', scroll(1)], ['scroll up a lot', scroll(-8)], ['please scroll down.', scroll(3)], ['Hey Jarvis, scroll down please', scroll(3)],
  ['Scroll down a full page', pages(1)], ['scroll down a page', pages(1)], ['scroll up one whole screen', pages(-1)], ['scroll down 2 pages', pages(2)], ['scroll down three pages', pages(3)], ['scroll up half a page', pages(-0.5)],
  ['page down', pages(1)], ['Page up.', pages(-1)], ['Another page, please', pages(1)], ['one more page', pages(1)],
  ['next tab', key('ctrl+tab', true)], ['go to the previous tab', key('ctrl+shift+tab', true)], ['zoom in', key('cmd+=', true)], ['zoom out', key('cmd+-', true)],
  ['press cmd+t', key('cmd+t')], ['press\tcmd+t', key('cmd+t')], ['press\u00a0cmd+t', key('cmd+t')], ['press command shift t', key('cmd+shift+t')], ['press return', key('return')], ['press the escape key', key('escape')], ['press the down arrow', key('down')],
  ['click', click], ['click here', click], ['Click.', click], ['double click', { kind: 'click', how: 'double' }], ['Double-click here.', { kind: 'click', how: 'double' }],
  ['right click', { kind: 'click', how: 'right' }], ['right-click', { kind: 'click', how: 'right' }],
  ['type hello world', type('hello world')], ['type "see you at 5, ok"', type('see you at 5, ok')], ['type\thello', type('hello')], ['type “hola”', type('hola')],
  ['open Safari', open('Safari')], ['open\u00a0Safari', open('Safari')], ['Open the Notes app.', open('Notes')], ['open System Settings', open('System Settings')], ['open the Downloads folder', open('~/Downloads')], ['open Downloads', open('~/Downloads')],
  ['open music', open('music')], ['open the music folder', open('~/Music')], ['open ~/Projects', open('~/Projects')], ['Open Amazon.com.', open('https://Amazon.com')], ['open https://example.org/a?b=1', open('https://example.org/a?b=1')], ['open bbc.co.uk/news', open('https://bbc.co.uk/news')],
  // Spanish
  ['desplázate hacia abajo', scroll(3)], ['desliza arriba un poco', scroll(-1)], ['siguiente pestaña', key('ctrl+tab', true)], ['pestaña anterior', key('ctrl+shift+tab', true)], ['deshacer', key('cmd+z')], ['abre Safari', open('Safari')], ['acercar', key('cmd+=', true)],
  ['undo', key('cmd+z')],
]) assert.deepEqual(m(text), want, text);

for (const text of [
  'find the cheapest flight to Lisbon', 'open settings and turn on dark mode', 'open the file in Preview', 'type a reply to Anna', 'type thanks, see you then', 'type 2 diabetes', 'press the blue button', 'press on', 'scroll down and click buy', 'scroll down 500',
  'scroll down 0', 'scroll down 40 pages', 'click the Send button', 'double click it', 'right click the file', 'left click', 'again', 'a little more', 'another', 'another one', '', '   ', 'type', 'open', 'press', 'open it', 'open a new window', 'open the bank folder', 'open the latest invoice from Bob', 'go to the next page of results', 'another tab',
  'type out the email', 'type up a summary', 'type your answer', 'type it again', 'type what I said', 'type his address', 'type something funny', 'type both names', 'Type checking is failing',
  'click it', 'click that', 'click there', 'undo that', 'adelante', 'avanzar',
  'forward', 'what is a scroll', 'back up my files', "undo last night's changes", 'search "undo"', 'open mailto:a@b.c', 'open file:///etc/passwd', 'open javascript:alert(1)', 'scroll\ndown', 'open budget.csv and sum it', 'abre la puerta y luego ciérrala', null, 7, 'x'.repeat(5000),
]) assert.equal(m(text), null, `to the model: ${String(text).slice(0, 40)}`);

// Said politely, or with "up" (Freefall's pull request #2765). "Thank you!" keeps its mark; a dictated full stop goes.
for (const [text, want] of [
  ['open up Chrome', open('Chrome')], ['Can you open up Google Chrome', open('Google Chrome')], ['please open up the Downloads folder.', open('~/Downloads')], ['Open up Amazon.com.', open('https://Amazon.com')],
  ['open Upwork', open('Upwork')], ['open Up Next', open('Up Next')], ['Can you scroll down?', scroll(3)], ['Could you scroll down a bit ?', scroll(1)], ['Could you please undo?', key('cmd+z')], ['Hey Jarvis, can you zoom in, please?', key('cmd+=', true)],
  ['type Thank you!', type('Thank you!')], ['type wait...', type('wait...')], ['type git add .', type('git add .')], ['type cd ..', type('cd ..')], ['Type hello world.', type('hello world')], ['type "Thank you".', type('Thank you')], ['type "today\'s date"', type("today's date")],
]) assert.deepEqual(m(text), want, text);
for (const text of ['open it up', 'Open it up.', 'open up', "type today's date", 'type today’s date', 'type current time', 'Can you open bookmarks and sort them?', 'scroll down?']) assert.equal(m(text), null, `to the model: ${text}`);

// "Again" repeats a scroll of the last 15 seconds, "a little more" half of it, never less than one line.
{
  const last = { at: 100_000, scroll: scroll(4) }, at = (s) => ({ last, now: 100_000 + s * 1000 });
  assert.deepEqual(m('again', at(14.9)), scroll(4));
  assert.deepEqual(m('a little more', at(1)), scroll(2));
  assert.deepEqual(m('un poco más', at(1)), scroll(2));
  assert.deepEqual(m('another one', at(1)), scroll(4));
  assert.equal(m('again', at(15.1)), null);
  assert.equal(m('again', at(-1)), null, 'a clock that went back');
  assert.deepEqual(m('another page', { last: { at: 0, scroll: pages(-1) }, now: 5000 }), pages(-1), 'the same way as before');
  assert.deepEqual(m('another page', { last: { at: 0, scroll: pages(-1) }, now: 30_000 }), pages(1));
  assert.deepEqual(m('a bit more', { last: { at: 0, scroll: scroll(-1) }, now: 1 }), scroll(-1));
}

// Browser shortcuts only in a browser: cmd+r in Xcode runs the project.
for (const [text, mac, other] of [['go back', 'cmd+[', 'alt+left'], ['go forward', 'cmd+]', 'alt+right'], ['reload', 'cmd+r', 'ctrl+r'], ['new tab', 'cmd+t', 'ctrl+t'], ['open a new tab', 'cmd+t', 'ctrl+t'], ['find on this page', 'cmd+f', 'ctrl+f'], ['atra\u0301s', 'cmd+[', 'alt+left'], ['nueva pestaña', 'cmd+t', 'ctrl+t']]) {
  assert.deepEqual(m(text, { app: 'Safari' }), key(mac), text);
  assert.deepEqual(m(text, { app: 'chrome.exe', mac: false }), key(other), text);
  for (const app of ['Xcode', 'Mail', '', undefined]) assert.equal(m(text, { app }), null, `${text} in ${app}`);
}
assert.deepEqual(m('zoom in', { mac: false }), key('ctrl+=', true));
for (const a of ['Safari', 'Google Chrome Canary', 'Arc', 'Firefox Developer Edition', 'msedge.exe']) assert.ok(isBrowser(a), a);
for (const a of ['Safari Books'.slice(7), 'Chromatic', 'Notes', null]) assert.ok(!isBrowser(a), String(a));

// Keys: one real key, known modifiers, each once.
assert.equal(keyCombo('command option page down'), 'cmd+opt+pagedown');
for (const bad of ['', 'cmd', 'cmd cmd t', 'a b', 'blue button', 'ctrl alt shift cmd x y']) assert.equal(keyCombo(bad), null, bad);

// Before the keys are let go: only what moves the view.
for (const t of ['scroll down', 'next tab', 'zoom out', 'page up']) assert.ok(isHarmless(m(t)), t);
// "Go to" and a site known by name is as clear as "open"; anything else after it is for the model.
for (const [t, target] of [['go to YouTube', 'YouTube'], ['Take me to Gmail.', 'Gmail'], ['Jarvis, go to Google Maps', 'Google Maps']]) assert.deepEqual(m(t), open(target), t);
for (const t of ['go to sleep', 'go to the inbox', 'go to X', 'go to YouTube and play jazz']) assert.equal(m(t), null, t);
for (const t of ['click', 'double click', 'right click', 'type hi', 'press cmd+w', 'press return', 'open Notes', 'undo', 'nothing']) assert.ok(!isHarmless(m(t)), t);

assert.equal(saidOf(m('scroll up')), 'Scrolled up.');
assert.equal(saidOf(m('open www.example.com')), 'Opening example.com.');
assert.equal(saidOf(m('open Downloads')), 'Opening Downloads.');
assert.ok(!saidOf(m('type secret')).includes('secret'), 'what was typed is never repeated');

// Long runs of spaces don't slow it down.
{ const gap = ' '.repeat(1900), t = performance.now(); for (const x of [`type "A${gap}B"`, `press ctrl${gap}t`, `open Notes${gap}and type hello`, `scroll down,${gap}please continue`]) m(x); assert.ok(performance.now() - t < 100); }
// "Next page" is always a page down; "another page" repeats the last scroll.
{ const up = { last: { at: 1000, scroll: { kind: 'scroll', amount: -3 } }, now: 2000 }; assert.deepEqual(m('next page', up), { kind: 'scroll', pages: 1 }); assert.deepEqual(m('another page', up), { kind: 'scroll', amount: -3 }); }
console.log('instant tests: passed');
