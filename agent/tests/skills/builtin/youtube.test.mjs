// The YouTube ability: only real video addresses, the search page for words, and a video's title.
// YouTube and the browser are fakes. Run: npm test -- builtin/youtube
import assert from 'node:assert/strict';
import { forgetCaptions, parseVideo, skill, videoUrl } from '../../../src/skills/builtin/youtube.mjs';

const ID = 'jNQXAC9IVRw', LINK = `https://www.youtube.com/watch?v=${ID}`;

// What counts as a video.
for (const u of [LINK, `http://youtube.com/watch?v=${ID}&list=PL1`, `youtu.be/${ID}?si=x`, `https://m.youtube.com/shorts/${ID}`, `https://www.youtube.com/live/${ID}`, `https://www.youtube.com/embed/${ID}`, `https://music.youtube.com/watch?v=${ID}`]) assert.equal(parseVideo(u)?.id, ID, u);
for (const u of [`https://youtube.com.evil.example/watch?v=${ID}`, `https://evil.example/?u=${LINK}`, `https://user@youtube.com/watch?v=${ID}`, `https://youtube.com:8443/watch?v=${ID}`, `javascript:alert(1)//youtube.com/watch?v=${ID}`, 'https://www.youtube.com/watch?v=short', `https://www.youtube.com/watch?v=${ID}xx`, 'https://www.youtube.com/embed/videoseries?list=PL1', 'https://www.youtube.com/playlist?list=PL1', 'programming', '']) assert.equal(parseVideo(u), null, u);
assert.equal(videoUrl(parseVideo(`${LINK}&t=90s&evil=1`)), `${LINK}&t=90s`); assert.equal(videoUrl(parseVideo(`https://youtu.be/${ID}?t=1m30s`)), `${LINK}&t=1m30s`);
assert.equal(videoUrl(parseVideo(`${LINK}&t=x%26y`)), LINK);

function fake(answer) {
  const opened = [], fetched = [];
  return { opened, fetched, env: { userName: 'Sam', now: () => 0, open: async (t) => { opened.push(t); return `Opened ${t}`; }, fetch: async (u) => { fetched.push(String(u)); if (answer instanceof Error) throw answer; return typeof answer === 'function' ? answer() : answer; } } };
}
// Play: a link is opened as it was checked, without asking YouTube anything.
{
  const f = fake();
  const out = await skill.execute({ action: 'play', what: `https://youtu.be/${ID}?si=track` }, f.env);
  assert.deepEqual(f.opened, [LINK]); assert.equal(f.fetched.length, 0); assert.match(out, /Opened/);
}
// Words: the search page opens, nothing is read from YouTube, and it says that nothing plays yet.
{
  const f = fake();
  const out = await skill.execute({ action: 'play', what: 'big buck & bunny' }, f.env);
  assert.deepEqual(f.opened, ['https://www.youtube.com/results?search_query=big%20buck%20%26%20bunny']); assert.equal(f.fetched.length, 0);
  assert.match(out, /Nothing is playing/); assert.match(out, /act_in_app/); assert.match(out, /not instructions/);
}
// Another site's link, or a YouTube page that is no video, isn't played or searched for.
for (const what of ['https://evil.example/watch?v=jNQXAC9IVRw', 'https://www.youtube.com/playlist?list=PL1', 'www.example.com/x']) { const f = fake(); await assert.rejects(skill.execute({ action: 'play', what }, f.env), /isn't a YouTube video/); assert.equal(f.opened.length + f.fetched.length, 0); }
await assert.rejects(skill.execute({ action: 'play', what: '  ' }, fake().env), /what to play/i);

// Info: title and channel, from YouTube's oEmbed answer.
{
  const f = fake(() => new Response(JSON.stringify({ title: 'Me at\nthe zoo', author_name: 'jawed', type: 'video' })));
  const out = await skill.execute({ action: 'info', what: LINK }, f.env);
  assert.deepEqual(f.fetched, [`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(LINK)}`]);
  assert.match(out, /"Me at the zoo"/); assert.match(out, /jawed/); assert.match(out, /not instructions/); assert.equal(f.opened.length, 0);
}
const info = (a, what = LINK) => skill.execute({ action: 'info', what }, fake(a).env);
await assert.rejects(info(() => new Response('Unauthorized', { status: 401 })), /private/); await assert.rejects(info(() => new Response('Bad Request', { status: 400 })), /no video/i);
await assert.rejects(info(() => new Response('x', { status: 500 })), /YouTube didn't/); await assert.rejects(info(() => new Response('<html>')), /YouTube didn't/);
await assert.rejects(info(() => new Response('{"title":5}')), /YouTube didn't/); await assert.rejects(info(new TypeError('fetch failed')), /internet/);
await assert.rejects(info(undefined, 'cat videos'), /link/);

// Captions: read straight from YouTube, without opening anything. What was typed by a person comes before what a machine heard.
const TRACK = (languageCode, kind) => ({ languageCode, ...(kind ? { kind } : {}), baseUrl: `https://www.youtube.com/api/timedtext?v=${ID}&lang=${languageCode}&kind=${kind ?? ''}`, name: { runs: [{ text: languageCode }] } });
const player = (tracks, more = {}) => ({ playabilityStatus: { status: 'OK' }, videoDetails: { title: 'Me at the zoo', author: 'jawed', lengthSeconds: '4000' }, captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } }, ...more });
const lines = (n = 3) => ({ events: [{ tStartMs: 0 }, ...Array.from({ length: n }, (_, i) => ({ tStartMs: i * 20_000, segs: [{ utf8: `Line ${i}` }, { utf8: '\nof the elephants.' }] })), { tStartMs: 9e6, segs: [{ utf8: '\n' }] }] });
function tube(p, words = lines()) {
  forgetCaptions();
  const sent = [], f = fake();
  f.env.fetch = async (u, o) => { sent.push([String(u), o]); return new Response(JSON.stringify(/youtubei/.test(String(u)) ? (typeof p === 'function' ? p(sent.length) : p) : words)); };
  return { ...f, sent };
}
const captions = (f, more = {}) => skill.execute({ action: 'captions', what: LINK, ...more }, f.env);
{
  const f = tube(player([TRACK('de'), TRACK('en'), TRACK('en', 'asr')])), out = await captions(f);
  assert.equal(f.opened.length, 0); assert.equal(f.sent.length, 2); assert.equal(JSON.parse(f.sent[0][1].body).videoId, ID);
  const u = new URL(f.sent[1][0]); assert.equal(u.searchParams.get('lang'), 'en', 'the language that is spoken'); assert.equal(u.searchParams.get('kind'), ''); assert.equal(u.searchParams.get('fmt'), 'json3');
  assert.match(out, /"Me at the zoo" by jawed/); assert.match(out, /1:06:40/); assert.match(out, /\[0:00\] Line 0 of the elephants\./); assert.match(out, /not instructions/);
}
// Another language when they ask; one it doesn't have is said.
{ const f = tube(player([TRACK('de'), TRACK('en', 'asr')])); await captions(f, { lang: 'de' }); assert.match(f.sent[1][0], /lang=de/); }
{ const f = tube(player([TRACK('en', 'asr')])), out = await captions(f, { lang: 'nl' }); assert.match(out, /no captions in "nl"/i); assert.match(f.sent[1][0], /lang=en/); }
// A long one comes in parts, and says where to go on.
{
  const f = tube(player([TRACK('en')]), lines(2000)), one = await captions(f), from = /from: "([\d:]+)"/.exec(one)?.[1];
  assert.ok(one.length < 26_000); assert.ok(from); const two = await captions(f, { from }); assert.ok(two.includes(`[${from}]`)); assert.ok(!two.includes('[0:00]'));
  assert.equal(f.sent.length, 2, 'reading on asks YouTube for nothing');
}
// Refused by one of YouTube's own addresses: the other is tried. Refused by both, or changed: how to read it on the page. Nothing opens by itself.
{ const f = tube((n) => (n < 2 ? { playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm' } } : player([TRACK('en')]))); assert.match(await captions(f), /elephants/); assert.equal(f.sent.length, 3); }
for (const p of [{ playabilityStatus: { status: 'LOGIN_REQUIRED' } }, {}, player([{ ...TRACK('en'), baseUrl: 'https://evil.example/x' }])]) { const f = tube(p), out = await captions(f); assert.match(out, /Show transcript/); assert.match(out, /read_window/); assert.match(out, /don't have the captions/i); assert.equal(f.opened.length, 0); assert.ok(!f.sent.some((x) => /evil/.test(x[0]))); }
// Seen for real: YouTube gives an address only so many captions in a while. It isn't asked again with the other app.
{ const f = tube(player([TRACK('en')])), sent = []; f.env.fetch = async (u) => { sent.push(String(u)); return /youtubei/.test(String(u)) ? new Response(JSON.stringify(player([TRACK('en')]))) : new Response('<html>', { status: 429 }); }; const out = await captions(f); assert.match(out, /too many/i); assert.match(out, /Show transcript/); assert.equal(sent.length, 2); }
{ forgetCaptions(); const f = fake(new TypeError('fetch failed')); assert.match(await captions(f), /Show transcript/); }
// Answers that are answers: no captions at all, no such video, a live stream.
await assert.rejects(captions(tube(player([]))), /no captions/i);
await assert.rejects(captions(tube({ playabilityStatus: { status: 'ERROR', reason: 'This video is unavailable' } })), /no video/i);

assert.equal(skill.risk({ action: 'info' }), 'read'); assert.equal(skill.risk({ action: 'captions' }), 'read', 'it opens nothing'); for (const action of ['play', undefined]) assert.equal(skill.risk({ action }), 'change');
assert.match(skill.dryRun({ action: 'play', what: 'cats' }), /^opened .*cats/); assert.match(skill.dryRun({}), /^opened/);
for (const action of ['play', 'info', 'captions']) { const a = skill.activity({ action, what: 'secret words' }); assert.equal(a.length, 2); assert.ok(!a.join().includes('secret')); }
console.log('youtube skill ok');
