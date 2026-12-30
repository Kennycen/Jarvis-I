// Which live cameras to try: the built-in list, matching what they asked, a mix for "around the world", and what can be
// used from a search or a channel's feed. Run: npm test -- livecams/find
import assert from 'node:assert/strict';
import { CAMS, KINDS } from '../../src/livecams/list.mjs';
import { OPERATORS } from '../../src/livecams/channels.mjs';
import { dark, feedCams, idsIn, linkId, looksLive, matching, mixed, nameOf, nearby, theirs } from '../../src/livecams/find.mjs';

// The list: every camera has what the window shows, once.
assert.ok(CAMS.length >= 30, `${CAMS.length} cameras`); assert.equal(new Set(CAMS.map((c) => c.id)).size, CAMS.length, 'none twice');
for (const c of CAMS) {
  assert.match(c.id, /^[\w-]{11}$/, c.name); assert.ok(c.name && c.name.length <= 48, c.id); assert.ok(KINDS.includes(c.kind), c.name);
  if (c.tz) assert.doesNotThrow(() => new Intl.DateTimeFormat('en', { timeZone: c.tz }), c.name); else assert.ok(!c.place || !c.country, `${c.name} has no time zone`);
  if (c.channel) assert.match(c.channel, /^UC[\w-]{22}$/, c.name);
}
assert.ok(new Set(CAMS.map((c) => c.country)).size >= 14, 'from all over'); for (const k of KINDS) assert.ok(CAMS.some((c) => c.kind === k), k);

const names = (l) => l.map((c) => c.id), A = { id: 'aaaaaaaaaaa', name: 'Rialto Bridge', place: 'Venice', country: 'Italy', kind: 'city' }, B = { id: 'bbbbbbbbbbb', name: 'Venice Beach', place: 'Los Angeles', country: 'United States', kind: 'beach' },
  C = { id: 'ccccccccccc', name: 'Trevi Fountain', place: 'Rome', country: 'Italy', kind: 'city' }, D = { id: 'ddddddddddd', name: 'Praia Central', place: 'Balneário Camboriú', country: 'Brazil', kind: 'beach' }, all = [B, A, C, D];
assert.deepEqual(names(matching(all, { place: 'Venice', country: 'Italy' })), [A.id], 'the one in Italy, not the beach');
assert.deepEqual(names(matching(all, { place: 'venice' })), [A.id, B.id], 'a place before a name that only has the word');
assert.deepEqual(names(matching(all, { place: 'Balneario Camboriu' })), [D.id], 'without its accents');
assert.deepEqual(names(matching(all, { country: 'italy' })), [A.id, C.id]);
for (const country of ['USA', 'the United States', 'America', 'US']) assert.deepEqual(names(matching(all, { country })), [B.id], country);
assert.deepEqual(names(matching(all, { place: 'Italy' })), [A.id, C.id], 'a country given as the place');
assert.deepEqual(names(matching(all, { place: 'Kyoto', country: 'Italy' })), []); assert.deepEqual(names(matching(all, { place: 'Rom' })), [], 'whole words only');
assert.deepEqual(names(matching(all, { place: 'the beach in Los Angeles' })), [B.id], 'small words and the kind do not count');
assert.deepEqual(names(matching(all, { kind: 'beach' })), [B.id, D.id]);

{ // Around the world: another country each time, as long as there are.
  let n = 0; const rnd = () => { n = (n * 7 + 3) % 11; return n / 11; };
  const got = mixed([A, C, { ...C, id: 'eeeeeeeeeee' }, B, D], rnd, 0);
  assert.equal(new Set(got.slice(0, 3).map((c) => c.country)).size, 3); assert.equal(got.length, 5, 'the rest come after, to stand in');
  assert.notDeepEqual(names(mixed(CAMS, () => 0.1, 0)).slice(0, 4), names(mixed(CAMS, () => 0.8, 0)).slice(0, 4), 'not the same four each time');
}

// From a search: only YouTube addresses, and what a title says.
assert.equal(linkId('https://www.youtube.com/watch?v=dfVK7ld38Ys'), 'dfVK7ld38Ys'); assert.equal(linkId('https://evil.example/watch?v=dfVK7ld38Ys'), null);
const found = idsIn('1. [Kyoto](https://www.youtube.com/watch?v=dfVK7ld38Ys)\n2. [x](https://www.youtube.com/live/nviU2HYj-Jc?si=1) [y](https://youtu.be/dfVK7ld38Ys) https://evil.example/watch?v=xxxxxxxxxxx\n[c](https://www.youtube.com/channel/UCMpn1qLudF-zb4M4bqxLIbw/live)');
assert.deepEqual(found, { videos: ['dfVK7ld38Ys', 'nviU2HYj-Jc'], channels: ['UCMpn1qLudF-zb4M4bqxLIbw'] });
assert.deepEqual(idsIn('[a](https://www.youtube.com/playlist?list=PLZW-4VlpeOpqKsakdS6I1Si6C2Bw9aPa7) https://evil.example/?list=PLZW-4VlpeOpqKsakdS6I1Si6C2Bw9aPa7').channels, ['PLZW-4VlpeOpqKsakdS6I1Si6C2Bw9aPa7']);
{ // The nearest instead, and whose stream is of the place.
  const near = (w) => { const n = nearby(CAMS, w); return [n.city.length, new Set(n.country.map((c) => c.country))]; };
  assert.deepEqual(near({ place: 'Amsterdam', country: 'Netherlands' }), [0, new Set(['Netherlands'])]); assert.deepEqual(near({ place: 'Atlantis' }), [0, new Set()]);
  const t = nearby(CAMS, { place: 'Times Square', country: 'United States' }); assert.ok(t.city.length >= 3 && t.city.every((c) => c.place === 'New York' && c.name !== 'Times Square')); assert.ok(!t.country.some((c) => c.place === 'New York'));
  assert.ok(nearby(CAMS, { place: 'Paris', country: 'United States' }).city.length === 0, 'the one in Texas');
  assert.ok(theirs('Live: Times Square in 4K', { channel: '', name: '' }, { place: 'Times Square, New York' })); assert.ok(!theirs('Live: Herald Square', { channel: '', name: '' }, { place: 'Times Square' })); assert.ok(theirs('Webcam Albi', { channel: '', name: '', country: 'France' }, { country: 'France' }));
}
for (const op of OPERATORS) assert.match(op.channel, /^UC[\w-]{22}$/); assert.equal(new Set(OPERATORS.map((o) => o.channel)).size, OPERATORS.length);
const kyoto = { place: 'Kyoto', country: 'Japan' };
for (const t of ['Kyoto Live Cam 24/7', '🔴 LIVE: Kyoto station, Japan', '京都 ライブカメラ']) assert.ok(looksLive(t, kyoto), t);
for (const t of ['Kyoto walking tour 4K', 'Osaka live cam 24/7', 'Kyoto live music radio 24/7', 'BREAKING NEWS live Kyoto', 'Kyoto live cam (archive)', 'Kyoto timelapse cam', '']) assert.ok(!looksLive(t, kyoto), t);
assert.ok(looksLive('Live webcam', {}), 'nothing asked for by name');
assert.equal(nameOf('🔴 4k Venice Italy Live Cam - Rialto Bridge Live Streaming from Palazzo Bembo - Live Webcam - ライブカメラ'), '4k Venice Italy Live Cam');
assert.equal(nameOf('🔴【LIVE】 24/7'), '24/7'); assert.equal(nameOf('🔴'), 'Live camera'); assert.ok(nameOf('x'.repeat(300)).length <= 60); assert.doesNotMatch(nameOf('a\u202Eb\nc'), /[\u202E\n]/);

// A channel's feed: its live streams, by title.
const feed = '<feed><title>Ch</title><entry><yt:videoId>aT1adgYSfbc</yt:videoId><title>LIVE West End Eagle Nest &amp; Cam</title></entry><entry><yt:videoId>zzzzzzzzzzz</yt:videoId><title>2026 Highlights</title></entry><entry><yt:videoId>bad id</yt:videoId><title>LIVE cam</title></entry></feed>';
assert.deepEqual(feedCams(feed), [{ id: 'aT1adgYSfbc', title: 'LIVE West End Eagle Nest & Cam' }]); assert.deepEqual(feedCams('<html>'), []);
for (const t of ['Venice Beach LIVE CAM | Boardwalk, Plaza', 'Vancouver LIVE Cam | Instant Replay to 12 hours']) assert.ok(looksLive(t, {}), t);
for (const t of ['Live walking tour of Rome', 'Tokyo live cam replay']) assert.ok(!looksLive(t, {}), t);
{ // Night: a beach is dark, a city isn't, and light ones come first, still from another country each time.
  const noon = Date.UTC(2026, 11, 29, 12), c = (id, country, kind, tz, more) => ({ id, name: id, place: '', country, kind, tz, ...more });
  assert.ok(dark(c('a', 'A', 'beach', 'Pacific/Honolulu'), noon)); assert.ok(!dark(c('a', 'A', 'beach', 'Europe/Rome'), noon)); assert.ok(!dark(c('a', 'A', 'city', 'Pacific/Honolulu'), noon)); assert.ok(!dark(c('a', 'A', 'nature', 'Pacific/Honolulu', { night: true }), noon)); assert.ok(!dark(c('a', 'A', 'nature', ''), noon));
  const list = [c('hon', 'US', 'beach', 'Pacific/Honolulu'), c('rome', 'Italy', 'beach', 'Europe/Rome'), c('alps', 'Italy', 'nature', 'Europe/Rome'), c('fiji', 'Fiji', 'nature', 'Pacific/Fiji'), c('mia', 'US', 'beach', 'America/New_York')];
  for (const r of [0, 0.4, 0.99]) { const got = mixed(list, () => r, noon); assert.deepEqual(got.slice(0, 2).map((x) => x.country).sort(), ['Italy', 'US'], 'light first'); assert.equal(got[2].id, 'fiji'); assert.equal(got.length, 5); }
}
console.log('livecams find ok');
