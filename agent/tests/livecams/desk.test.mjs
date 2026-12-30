// From "show me the world live" to cameras in the window: which are tried, what happens to dead ones, the search when the
// list has none, what is remembered. The window, YouTube and the search are stand-ins. Run: npm test -- livecams/desk
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createCamsDesk } from '../../src/livecams/desk.mjs';

const saved = () => new Promise((yes) => { setTimeout(yes, 40); }); // it writes its file in the background
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cams-')); let files = 0;
const id = (s) => s.padEnd(11, '0'), cam = (s, place, country, more = {}) => ({ id: id(s), name: `${s} cam`, place, country, kind: 'city', tz: 'UTC', ...more });
const LIST = [cam('tok', 'Tokyo', 'Japan'), cam('ven', 'Venice', 'Italy'), cam('nyc', 'New York', 'United States'), cam('nam', 'Etosha', 'Namibia', { kind: 'animals' }), cam('syd', 'Sydney', 'Australia'), cam('par', 'Paris', 'France')];

/** A desk with a window in which the cameras in `dead` don't play. */
function start({ dead = {}, results = '', titles = {}, feeds = {}, cams = LIST, operators = [], file = path.join(dir, `${files++}.json`), auto = true, now = () => 1e12 } = {}) {
  const sent = [], asked = [], links = [];
  let run = null;
  const desk = createCamsDesk({
    cams, file, now, random: () => 0.3, waitMs: 400, operators, player: async () => 'http://127.0.0.1:1/x/', open: (u) => links.push(u),
    search: async (q) => { asked.push(q); if (results instanceof Error) throw results; return results; },
    title: async (v) => titles[v] ?? null, feed: async (c) => feeds[c] ?? '',
    send: (m) => {
      sent.push(m);
      if (m.do === 'show') run = { id: m.id, want: m.want, up: [], queue: [...m.cams] }; else if (m.do === 'more' && run) run.queue.push(...m.cams); else return;
      if (auto) setTimeout(() => play(run), 1);
    },
  });
  const play = (r) => {
    while (r.up.length < r.want && r.queue.length) { const c = r.queue.shift(), why = dead[c.id]; desk.onPage({ what: 'cam', id: r.id, cam: c.id, ok: !why, why }); if (!why) r.up.push(c.id); }
    desk.onPage({ what: 'settled', id: r.id, up: r.up });
  };
  return { desk, sent, asked, links, file, did: () => sent.map((m) => m.do), tried: () => sent.filter((m) => m.cams).flatMap((m) => m.cams.map((c) => c.id)) };
}

{ // Around the world: four, from different countries, and spare ones behind them.
  const t = start(), r = await t.desk.run({});
  assert.ok(r.ok); assert.equal(r.up.length, 4); assert.equal(new Set(r.up.map((c) => c.country)).size, 4);
  assert.deepEqual(t.did(), ['open', 'show', 'idle']); const show = t.sent[1]; assert.equal(show.want, 4); assert.ok(show.cams.length > 4); assert.match(show.player, /^http:\/\/127/);
  assert.deepEqual(Object.keys(show.cams[0]).sort(), ['id', 'name', 'place', 'tz']); assert.equal(t.asked.length, 0, 'no search'); assert.equal(t.desk.up.length, 4);
  // Others: new ones first.
  const before = r.up.map((c) => c.id), again = await t.desk.another(); assert.ok(again.ok); assert.equal(again.up.filter((c) => !before.includes(c.id)).length, 2, 'the two that were not shown yet come first');
  assert.ok(t.desk.close()); assert.equal(t.sent.at(-1).do, 'close'); assert.equal(t.desk.close(), false); assert.equal(t.desk.up.length, 0);
}
{ // A place in the list: that one, without a search. How many is theirs to say.
  const t = start(), r = await t.desk.run({ place: 'Venice', country: 'Italy' });
  assert.deepEqual(r.up.map((c) => c.id), [id('ven')]); assert.equal(t.sent[1].want, 1); assert.equal(t.asked.length, 0);
  const want = () => t.sent.findLast((m) => m.do === 'show').want;
  await t.desk.run({ many: 9 }); assert.equal(want(), 4); await t.desk.run({ many: 2, kind: 'city' }); assert.equal(want(), 2);
}
{ // One that is dead is left out, and not tried first the next time.
  const t = start({ dead: { [id('tok')]: 'recording', [id('ven')]: 'offline' } }), r = await t.desk.run({ many: 4 }); assert.equal(r.up.length, 4); assert.ok(!r.up.some((c) => [id('tok'), id('ven')].includes(c.id)));
  await saved();
  const later = start({ file: t.file }); await later.desk.run({}); assert.deepEqual(later.tried().slice(-2).sort(), [id('tok'), id('ven')], 'last');
  const longer = start({ file: t.file, now: () => 1e12 + 5 * 864e5 }); await longer.desk.run({}); assert.ok(!longer.tried().slice(-2).includes(id('tok')) || !longer.tried().slice(-2).includes(id('ven')), 'like the others again days later');
}
{ // Not in the list: a search. Blocked ones have no title, and one about something else is left out. What works is remembered.
  const results = `[a](https://www.youtube.com/watch?v=${id('kyo')}) [b](https://www.youtube.com/watch?v=${id('poker')}) [c](https://www.youtube.com/watch?v=${id('shut')})`;
  const t = start({ results, titles: { [id('kyo')]: '🔴 Kyoto Live Cam 24/7', [id('poker')]: 'Poker final table' } }), r = await t.desk.run({ place: 'Kyoto', country: 'Japan' });
  assert.ok(r.ok); assert.deepEqual(r.up, [{ id: id('kyo'), name: 'Kyoto Live Cam 24/7', place: 'Kyoto', country: 'Japan', kind: '', found: true }]);
  assert.match(t.asked[0], /Kyoto.*Japan.*live/i); assert.deepEqual(t.tried(), [id('kyo')]);
  await saved(); const next = start({ file: t.file }); const r2 = await next.desk.run({ place: 'Kyoto' }); assert.ok(r2.ok); assert.equal(next.asked.length, 0, 'known now');
  const gone = start({ file: t.file, dead: { [id('kyo')]: 'recording' } }); assert.equal((await gone.desk.run({ place: 'Kyoto' })).instead, 'country');
  await saved(); const after = start({ file: t.file }); await after.desk.run({ place: 'Kyoto' }); assert.ok(!after.tried().includes(id('kyo')), 'forgotten when it is only a recording');
}
{ // The camera got a new address: its channel's feed has it.
  const ch = `UC${'x'.repeat(22)}`, cams = [cam('old', 'Oslo', 'Norway', { channel: ch })];
  const t = start({ cams, dead: { [id('old')]: 'recording' }, feeds: { [ch]: `<entry><yt:videoId>${id('new')}</yt:videoId><title>LIVE Oslo cam</title></entry>` }, titles: { [id('new')]: 'LIVE Oslo cam' } });
  const r = await t.desk.run({ place: 'Oslo' }); assert.ok(r.ok); assert.equal(r.up[0].id, id('new'));
}
{ // Nothing of that place: another one of the country, and it says so. Nothing there either: the window goes.
  const t = start({ results: 'No search results' }), r = await t.desk.run({ place: 'Atlantis', country: 'Italy' });
  assert.ok(r.ok); assert.equal(r.up[0].id, id('ven')); assert.equal(r.instead, 'country');
  const far = start(), none = await far.desk.run({ place: 'Atlantis', country: 'Greece' }); assert.equal(none.why, 'none'); assert.ok(none.near.includes('Italy') && none.near.includes('Japan'), 'where there are cameras'); assert.equal(far.sent.at(-1).do, 'close');
  assert.equal((await start({ results: new Error('no engine') }).desk.run({ place: 'Atlantis' })).why, 'none');
  const net = start({ dead: Object.fromEntries(LIST.map((c) => [c.id, 'net'])) }); assert.equal((await net.desk.run({})).why, 'net');
  assert.ok(!fs.existsSync(net.file), 'no internet says nothing about the cameras');
}
{ // What the operators of cameras have live now comes before a search. Only titles that name the place, unless all of the operator's are there.
  const far = `UC${'f'.repeat(22)}`, city = `UC${'c'.repeat(22)}`, abroad = `UC${'a'.repeat(22)}`, entry = (s, title) => `<entry><yt:videoId>${id(s)}</yt:videoId><title>${title}</title></entry>`;
  const operators = [{ channel: far, name: 'World' }, { channel: city, name: 'City', place: 'Rotterdam', country: 'Netherlands' }, { channel: abroad, name: 'Abroad', country: 'Spain' }];
  const feeds = { [far]: entry('dub', 'Live cam Dublin, Ireland') + entry('gal', 'Live cam Galway'), [city]: entry('hof', 'Live Stream - Hofplein'), [abroad]: entry('no', 'Dublin live cam') };
  const titles = { [id('dub')]: 'Live cam Dublin, Ireland', [id('hof')]: 'Live Stream - Hofplein', [id('gal')]: 'Live cam Galway', [id('no')]: 'Dublin live cam' };
  let t = start({ operators, feeds, titles }), r = await t.desk.run({ place: 'Dublin', country: 'Ireland' }); assert.ok(r.ok); assert.deepEqual(t.tried(), [id('dub')]); assert.equal(t.asked.length, 0); assert.equal(r.instead, undefined);
  t = start({ operators, feeds, titles }); r = await t.desk.run({ place: 'Rotterdam', country: 'Holland' }); assert.ok(r.ok); assert.equal(r.up[0].name, 'Hofplein'); assert.equal(r.up[0].place, 'Rotterdam');
}
{ // Another one of a sight that has only one: the others of its city, without a search, then around again. Never the one that is up.
  const cams = [cam('tsq', 'New York', 'United States', { name: 'Times Square' }), cam('her', 'New York', 'United States', { name: 'Herald Square' }), cam('bro', 'New York', 'United States', { name: 'Brooklyn Bridge' }), cam('chi', 'Chicago', 'United States')];
  const t = start({ cams }), first = await t.desk.run({ place: 'Times Square', country: 'United States' }); assert.equal(first.up[0].id, id('tsq')); assert.equal(first.instead, undefined);
  const got = []; for (let i = 0; i < 4; i++) { const r = await t.desk.another(); assert.ok(r.ok); got.push(r.up[0].id); if (i < 2) assert.equal(r.instead, 'city'); }
  assert.deepEqual(got.slice(0, 2).sort(), [id('bro'), id('her')]); assert.equal(got[2], id('tsq')); assert.notEqual(got[3], got[2]); assert.equal(t.asked.length, 0);
  const park = await start({ cams }).desk.run({ place: 'Central Park, New York', country: 'United States' }); assert.equal(park.instead, 'city'); assert.equal(park.up[0].place, 'New York');
}
{ // A place without one: the search isn't made again the same day. One that failed says nothing about the place.
  const t = start({ results: 'No search results' }); await t.desk.run({ place: 'Milan', country: 'Italy' }); await t.desk.run({ place: 'milan', country: 'Italy' }); assert.equal(t.asked.length, 1);
  await saved(); const next = start({ file: t.file }); assert.equal((await next.desk.run({ place: 'Milan', country: 'Italy' })).instead, 'country'); assert.equal(next.asked.length, 0);
  const later = start({ file: t.file, now: () => 1e12 + 2 * 864e5 }); await later.desk.run({ place: 'Milan', country: 'Italy' }); assert.equal(later.asked.length, 1);
  const ended = start({ results: `[a](https://youtu.be/${id('was')})`, titles: { [id('was')]: 'Milan live cam' }, dead: { [id('was')]: 'recording' } }); // it found one, but that has ended
  assert.equal((await ended.desk.run({ place: 'Milan', country: 'Italy' })).instead, 'country'); await ended.desk.run({ place: 'Milan', country: 'Italy' }); assert.equal(ended.asked.length, 1);
  const off = start({ results: new Error('no engine') }); await off.desk.run({ place: 'Milan', country: 'Italy' }); await off.desk.run({ place: 'Milan', country: 'Italy' }); assert.equal(off.asked.length, 2);
}
{ // Links they gave: only YouTube's.
  const t = start({ titles: { [id('mine')]: 'My street' } }), r = await t.desk.run({ links: [`https://youtu.be/${id('mine')}`, 'https://evil.example/x'] });
  assert.ok(r.ok); assert.deepEqual(t.tried(), [id('mine')]); assert.equal(r.up[0].name, 'My street');
  assert.equal((await start().desk.run({ links: ['https://evil.example/x'] })).why, 'link');
}
{ // Closed by them, stopped, replaced by another request, or a window that never answers.
  const t = start({ auto: false }); let p = t.desk.run({}); await new Promise((r) => { setTimeout(r, 5); }); t.desk.onPage({ what: 'closed' }); assert.equal((await p).why, 'closed'); assert.equal(t.desk.up.length, 0);
  const stop = new AbortController(); p = t.desk.run({}, { signal: stop.signal }); await new Promise((r) => { setTimeout(r, 5); }); stop.abort(); assert.equal((await p).why, 'stopped'); assert.equal(t.sent.at(-1).do, 'close');
  p = t.desk.run({}); await new Promise((r) => { setTimeout(r, 5); }); const q = t.desk.run({ place: 'Tokyo' }); assert.equal((await p).why, 'replaced'); assert.equal((await q).why, 'none', 'the window never answered');
  const w = start({ auto: false }); p = w.desk.run({}); w.desk.onPage({ what: 'window', error: 'x' }); assert.equal((await p).why, 'window');
}
{ // The buttons: others without the AI, and "watch on YouTube" only to YouTube.
  const t = start(); await t.desk.run({ place: 'Tokyo' }); const n = t.sent.length; t.desk.onPage({ what: 'others' }); await new Promise((r) => { setTimeout(r, 30); });
  assert.ok(t.sent.length > n);
  t.desk.onPage({ what: 'link', url: `https://www.youtube.com/watch?v=${id('tok')}` }); t.desk.onPage({ what: 'link', url: 'https://evil.example/' }); t.desk.onPage({ what: 'link', url: 'file:///etc/passwd' });
  assert.deepEqual(t.links, [`https://www.youtube.com/watch?v=${id('tok')}`]);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log('livecams desk ok');
