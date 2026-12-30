// The cameras' window: dead ones make room for the next, one can be made big or heard, and its keys and buttons. In a real
// browser, with stand-ins for the shell and for YouTube's player. Run: npm test -- livecams/page
import assert from 'node:assert/strict';
import { openPage } from '../visuals/chrome.mjs';

// The stand-in player: what it does is in the first letters of the camera's id.
const player = `<script>const id = location.hash.slice(1), tell = window.tell = (state) => parent.postMessage({ cam: id, state }, '*'); window.heard = [];
  addEventListener('message', (e) => heard.push(e.data)); if (id === 'hang' && !sessionStorage.hung) sessionStorage.hung = 1; else if (!id.startsWith('off')) setTimeout(() => tell(id.startsWith('rec') ? 'recording' : id.startsWith('blo') ? 'blocked' : 'playing'), 20);</script>`;
// What each probe starts with.
const HELP = `  const wait = (ok, ms = 6000) => new Promise((yes, no) => { const t0 = Date.now(), t = setInterval(() => { const v = ok(); if (v) { clearInterval(t); yes(v); } else if (Date.now() - t0 > ms) { clearInterval(t); no(new Error('waited for ' + ok)); } }, 15); });
  const $ = (q) => document.querySelector(q), all = (q) => [...document.querySelectorAll(q)], says = (what) => said.filter(([c, a]) => c === 'cams_say' && a.msg.what === what).map(([, a]) => a.msg), out = {};
  const seen = (e) => !!e && e.checkVisibility({ visibilityProperty: true }), cam = (id, name = id, tz = 'Asia/Tokyo') => ({ id, name, place: 'Tokyo, Japan', tz }), names = () => all('.cam').filter(seen).map((c) => c.querySelector('.name').firstChild?.textContent ?? '');
  const base = location.origin + '/player', heard = (i) => all('iframe')[i].contentWindow.heard;
  await wait(() => says('ready').length);`;
const look = (body) => openPage(`async () => {
${HELP}
${body}
  return out;
}`, { at: '/cams/index.html', extra: { '/player': player } });
const main = `  __cams({ do: 'open', finding: '<b>Tokyo</b>' }); out.finding = $('#finding').textContent; out.bold = all('#finding b').length;
  __cams({ do: 'show', id: 'r1', want: 4, player: base, cams: ['one', 'rec', 'blo', 'two', 'three', 'four', 'five'].map((n) => cam(n)) });
  out.connecting = $('.say').textContent;
  out.up = (await wait(() => says('settled').at(-1))).up; out.names = names(); out.told = says('cam').map((m) => [m.id, m.cam, m.ok, m.why ?? '']).sort();
  __cams({ do: 'idle' }); out.idle = seen($('#finding')); out.boxes = all('.cam').map((c) => { const f = c.querySelector('iframe').getBoundingClientRect(), b = c.querySelector('.bar').getBoundingClientRect(); return f.width >= 200 && f.height >= 200 && f.bottom <= b.top + 1; });
  out.time = $('.time').textContent; out.sandbox = $('iframe').getAttribute('sandbox'); out.title = $('#title').textContent;
  // Heard one at a time.
  const press = (i, n) => all('.cam')[i].querySelectorAll('button')[n].click();
  press(0, 0); press(1, 0); await wait(() => heard(1).length); out.sound = [[...heard(0)], [...heard(1)]]; press(1, 0); await wait(() => heard(1).length === 2); out.off = heard(1).at(-1);
  // Made big, and back with Esc; a second Esc closes.
  press(2, 1); await wait(() => heard(0).some((m) => m.play === false)); out.big = [names(), heard(2).some((m) => 'play' in m), all('.cam')[2].querySelectorAll('button')[1].getAttribute('aria-label')];
  const esc = () => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); esc(); out.back = [names().length, says('closed').length]; esc(); out.esc = says('closed').length;
  // Only its own players are listened to.
  postMessage({ cam: 'one', state: 'blocked' }, '*'); await new Promise((r) => setTimeout(r, 60)); out.outside = names();
  // One goes off while they watch: the next takes its place, and the agent hears it.
  const n = says('settled').length; all('iframe')[0].contentWindow.tell('blocked'); await wait(() => says('settled').length > n); out.later = names(); out.laterUp = says('settled').at(-1).up;
  // With none left, its place goes; when it was the big one, the others come back.
  press(3, 1); const gone = names()[0]; all('iframe')[3].contentWindow.tell('blocked'); await wait(() => all('.cam').length === 3); out.shrunk = [names().length, names().includes(gone), $('#wall').classList.contains('one')];
  // Fewer than wanted: more are given, and what stays empty goes.
  __cams({ do: 'show', id: 'r2', want: 2, player: base, cams: [cam('rec2')] }); await wait(() => says('settled').some((m) => m.id === 'r2')); out.none = says('settled').at(-1).up; out.empty = $('.say').textContent;
  __cams({ do: 'more', id: 'old', cams: [cam('x')] }); __cams({ do: 'more', id: 'r2', cams: [cam('late', 'Late', '')] }); await wait(() => says('settled').at(-1).up.length); __cams({ do: 'idle' }); out.more = names(); out.oneTitle = $('#title').textContent; out.noTime = $('.time').textContent;
  $('#others').click(); $('#full').click(); $('#close').click(); out.buttons = [says('others').length, says('full').length, says('closed').length]; out.labels = all('button').every((b) => b.getAttribute('aria-label'));
`;
const off = `  // One that gives no answer at all is off.
  const t0 = Date.now(); __cams({ do: 'show', id: 'r3', want: 1, player: base, cams: [cam('off'), cam('ok')] }); await wait(() => says('settled').at(-1).id === 'r3', 14000); out.offline = says('cam').find((m) => m.cam === 'off').why; out.after = Date.now() - t0;
`;
const slow = `  // One that hangs plays with a fresh player.
  __cams({ do: 'show', id: 'r5', want: 1, player: base, cams: [cam('hang')] }); await wait(() => says('settled').at(-1).id === 'r5', 9000); out.hang = says('settled').at(-1).up;
  // The last of several isn't waited for that long.
  const t1 = Date.now(); __cams({ do: 'show', id: 'r4', want: 2, player: base, cams: [cam('off2'), cam('ok2'), cam('ok3')] }); await wait(() => says('settled').at(-1).id === 'r4', 9000); out.hurry = [Date.now() - t1 < 7000, says('cam').find((m) => m.cam === 'off2').why, says('settled').at(-1).up.length];
`;
// Side by side: each waits for real time to pass.
const [r, r2, r3] = await Promise.all([main, off, slow].map(look));
if (!r) { console.log('livecams page skipped: no Chrome'); process.exit(0); }
assert.equal(r.finding, 'Looking for <b>Tokyo</b>…'); assert.equal(r.bold, 0, 'names are text'); assert.match(r.connecting, /Connecting to one/);
assert.deepEqual([...r.up].sort(), ['four', 'one', 'three', 'two']); assert.equal(r.names.length, 4);
assert.deepEqual(r.told, [['r1', 'blo', false, 'blocked'], ['r1', 'four', true, ''], ['r1', 'one', true, ''], ['r1', 'rec', false, 'recording'], ['r1', 'three', true, ''], ['r1', 'two', true, '']]);
assert.equal(r.idle, false); assert.deepEqual(r.boxes, [true, true, true, true], 'big enough for YouTube, with the name below'); assert.match(r.time, /\d/); assert.doesNotMatch(r.sandbox, /top-navigation/); assert.match(r.title, /around the world/);
assert.deepEqual(r.sound[0].map((m) => m.sound), [true, false]); assert.deepEqual(r.sound[1].map((m) => m.sound), [true]); assert.equal(r.off.sound, false);
assert.equal(r.big[0].length, 1); assert.equal(r.big[1], false, 'the big one goes on'); assert.equal(r.big[2], 'Show all'); assert.deepEqual(r.back, [4, 0]); assert.equal(r.esc, 1);
assert.deepEqual(r.outside, r.names); assert.ok(r.later.includes('five')); assert.equal(r.laterUp.length, 4);
assert.deepEqual(r.shrunk, [3, false, false]);
assert.deepEqual(r.none, []); assert.match(r.empty, /No camera/); assert.deepEqual(r.more, ['Late']); assert.equal(r.oneTitle, 'Late'); assert.equal(r.noTime, '');
assert.deepEqual(r.buttons, [1, 1, 2]); assert.ok(r.labels); assert.equal(r2.offline, 'offline'); assert.ok(r2.after < 13_000); assert.deepEqual(r3.hang, ['hang']); assert.deepEqual(r3.hurry, [true, 'slow', 2]);
console.log('livecams page ok');
