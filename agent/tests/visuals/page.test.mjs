// The visual's window: its header, "Drawing…", the swap from the old one to the new, and its keys and buttons. In a real
// browser, with a stand-in for the shell. Run: npm test -- visuals/page
import assert from 'node:assert/strict';
import { openPage } from './chrome.mjs';

const r = await openPage(`async () => {
  const wait = (ok, ms = 6000) => new Promise((yes, no) => { const t0 = Date.now(), t = setInterval(() => { const v = ok(); if (v) { clearInterval(t); yes(v); } else if (Date.now() - t0 > ms) { clearInterval(t); no(new Error('waited for ' + ok)); } }, 15); });
  const $ = (q) => document.querySelector(q), says = (what) => said.filter(([c, a]) => c === 'visual_say' && a.msg.what === what).map(([, a]) => a.msg), out = {};
  const seen = (e) => !!e && e.checkVisibility({ visibilityProperty: true }), frames = () => [...document.querySelectorAll('iframe')];
  await wait(() => says('ready').length);
  __visual({ do: 'open', drawing: 'bubble <b>sort</b>' });
  out.drawing = $('#drawing').textContent; out.seen = seen($('#drawing')); out.live = $('#drawing').getAttribute('role'); out.html = document.querySelectorAll('#drawing b, #title b').length;
  __visual({ do: 'load', id: 'a', title: '<img src=x>', program: "k.cells([1, 2]); k.step('One.');", lang: 'en' });
  await wait(() => says('checked').length);
  out.first = says('checked')[0]; out.before = seen(frames()[0]); out.still = seen($('#drawing'));
  __visual({ do: 'show', id: 'a' });
  out.after = seen(frames()[0]); out.gone = !seen($('#drawing')); out.title = $('#title').textContent; out.imgs = document.images.length;
  // A change: the old one stays until the new one is shown.
  __visual({ do: 'open', drawing: 'slower' });
  out.small = seen($('#drawing')) && seen(frames()[0]) && $('#drawing').getBoundingClientRect().height < 40;
  __visual({ do: 'load', id: 'b', title: 'Second', program: 'k.text(2);', lang: 'ar' });
  await wait(() => says('checked').length === 2);
  out.both = [frames().length, seen(frames()[0]), seen(frames()[1]), $('#title').textContent];
  __visual({ do: 'show', id: 'b' });
  out.swapped = [frames().length, seen(frames()[0]), $('#title').textContent, $('#title').dir];
  __visual({ do: 'open', drawing: 'x' }); __visual({ do: 'idle' }); out.idle = [seen($('#drawing')), $('#title').textContent];
  // Fonts travel with it, since the frame can't fetch them.
  out.fonts = ['Saira', 'Martian Mono', 'Jarvis Arabic'].filter((f) => !frames()[0].srcdoc.includes('font-family:"' + f + '"')); out.data = frames()[0].srcdoc.includes('src:url(data:font/woff2;base64,');
  out.buttons = [...document.querySelectorAll('header button')].map((b) => b.getAttribute('aria-label'));
  $('#full').click(); out.full = says('full').length;
  const down = (e, q) => q.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, detail: 1, ...e }));
  down({}, $('#close')); out.noDrag = said.filter(([c]) => c === 'drag_window').length; down({}, $('#title')); out.drag = said.filter(([c]) => c === 'drag_window').length;
  dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); out.esc = says('closed').length;
  $('#close').click(); out.closed = says('closed').length;
  // Esc inside the sealed frame, and only from the one on show.
  dispatchEvent(new MessageEvent('message', { source: frames()[0].contentWindow, data: { esc: true } })); out.inside = says('closed').length;
  dispatchEvent(new MessageEvent('message', { source: window, data: { esc: true } })); out.outside = says('closed').length;
  // The old one put back (desk.mjs): shown without waiting for its check.
  __visual({ do: 'load', id: 'c', title: 'Back', program: 'k.text(3);', lang: 'en' }); __visual({ do: 'show', id: 'c' });
  await wait(() => says('checked').length === 3); out.back = [frames().length, seen(frames()[0]), $('#title').textContent];
  return out;
}`);
if (!r) { console.log('visual page tests: skipped, no Chrome'); process.exit(0); }

assert.match(r.drawing, /Drawing.*bubble <b>sort<\/b>/); assert.equal(r.seen, true); assert.equal(r.live, 'status'); assert.equal(r.html, 0, 'words are never read as HTML');
assert.deepEqual(r.first, { what: 'checked', id: 'a', problems: [] }); assert.equal(r.before, false, 'not seen before it is shown'); assert.equal(r.still, true);
assert.deepEqual([r.after, r.gone, r.title, r.imgs], [true, true, '<img src=x>', 0]);
assert.equal(r.small, true, 'a change says it is being drawn without covering the old one');
assert.deepEqual(r.both, [2, true, false, '<img src=x>']); assert.deepEqual(r.swapped, [1, true, 'Second', 'auto']); assert.deepEqual(r.idle, [false, 'Second']);
assert.deepEqual(r.fonts, []); assert.equal(r.data, true);
assert.deepEqual(r.buttons, ['Full screen', 'Close']); assert.equal(r.full, 1); assert.deepEqual([r.noDrag, r.drag], [0, 1]);
assert.deepEqual([r.esc, r.closed, r.inside, r.outside], [1, 2, 3, 3]);
assert.deepEqual(r.back, [1, true, 'Back']);
console.log('visual page tests: passed');
