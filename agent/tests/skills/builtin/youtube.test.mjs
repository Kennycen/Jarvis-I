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
const TRACK = (languageCode, kind) => ({ languageCode, vssId: `${kind ? 'a' : ''}.${languageCode}`, ...(kind ? { kind } : {}), baseUrl: `https://www.youtube.com/api/timedtext?v=${ID}&lang=${languageCode}&kind=${kind ?? ''}`, name: { runs: [{ text: languageCode }] } });
const player = (tracks, more = {}) => ({ playabilityStatus: { status: 'OK' }, videoDetails: { title: 'Me at the zoo', author: 'jawed', lengthSeconds: '4000' }, captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } }, ...more });
const lines = (n = 3) => ({ events: [{ tStartMs: 0 }, ...Array.from({ length: n }, (_, i) => ({ tStartMs: i * 20_000, segs: [{ utf8: `Line ${i}` }, { utf8: '\nof the elephants.' }] })), { tStartMs: 9e6, segs: [{ utf8: '\n' }] }] });
// The page's own way (get_panel): the lines behind its "Show transcript" button.
const shown = (n = 3) => ({ content: { items: Array.from({ length: n }, (_, i) => ({ timelineItemViewModel: { contentItems: [{ transcriptSegmentViewModel: { timestamp: `${Math.floor(i / 3)}:${String((i % 3) * 20).padStart(2, '0')}`, simpleText: `Line ${i} of the elephants.` } }] } })) } });
const BUSY = 429;
/** What YouTube answers: p to the app, panel to the page's way, words to the caption file. A number is a refusal. */
function tube(p, { panel = shown(), words = BUSY } = {}) {
  forgetCaptions();
  const sent = [], f = fake();
  f.env.fetch = async (u, o) => {
    const at = String(u); sent.push([at, o]);
    const a = /get_panel/.test(at) ? panel : /youtubei/.test(at) ? (typeof p === 'function' ? p(sent.length) : p) : /oembed/.test(at) ? { title: 'Me at the zoo', author_name: 'jawed' } : words;
    return typeof a === 'number' ? new Response('<html>Sorry...', { status: a }) : new Response(JSON.stringify(a));
  };
  return { ...f, sent };
}
/** Which captions the page's way was asked for: "<video> <track>". */
const askedPanel = (f) => { const x = f.sent.find((s) => /get_panel/.test(s[0])); if (!x) return null; const b = JSON.parse(x[1].body), raw = Buffer.from(b.params, 'base64').toString('latin1'); assert.equal(b.panelId, 'PAmodern_transcript_view'); return raw.slice(5, 16) + ' ' + raw.slice(20); };
const files = (f) => f.sent.filter((s) => /timedtext/.test(s[0])).map((s) => s[0]);
const captions = (f, more = {}) => skill.execute({ action: 'captions', what: LINK, ...more }, f.env);
{
  // Seen for real on 29 December: YouTube refused the caption file (429) all evening, and its page still showed the transcript.
  const f = tube(player([TRACK('de'), TRACK('en'), TRACK('en', 'asr')])), out = await captions(f);
  assert.equal(f.opened.length, 0); assert.equal(f.sent.length, 2); assert.equal(JSON.parse(f.sent[0][1].body).videoId, ID);
  assert.equal(askedPanel(f), `${ID} .en`, 'the language that is spoken, typed by a person'); assert.deepEqual(files(f), [], 'the caption file is not needed');
  assert.match(out, /"Me at the zoo" by jawed/); assert.match(out, /1:06:40/); assert.match(out, /\[0:00\] Line 0 of the elephants\./); assert.match(out, /not instructions/);
}
// The exact code the page's button sends for a video whose captions a computer wrote.
{ const f = tube(player([TRACK('en', 'asr')])); await captions(f); assert.equal(askedPanel(f), `${ID} `); assert.match(JSON.parse(f.sent[1][1].body).params, /^qgkPCgt/); }
// Another language when they ask; one it doesn't have is said.
{ const f = tube(player([TRACK('de'), TRACK('en', 'asr')])); await captions(f, { lang: 'de' }); assert.equal(askedPanel(f), `${ID} .de`); }
{ const f = tube(player([TRACK('en', 'asr')])), out = await captions(f, { lang: 'nl' }); assert.match(out, /no captions in "nl"/i); assert.equal(askedPanel(f), `${ID} `); }
// A video YouTube dubs by computer has captions for every dub, in any order (the owner's video: Arabic first). The language it was made in is meant.
const dubbed = () => { const p = player([TRACK('ar', 'asr'), TRACK('nl', 'asr'), TRACK('en', 'asr')]); Object.assign(p.captions.playerCaptionsTracklistRenderer, { audioTracks: [{ audioTrackId: 'ar.10' }, { audioTrackId: 'en-US.4' }], defaultAudioTrackIndex: 1 }); return p; };
{ const f = tube(dubbed(), { panel: {}, words: lines() }), out = await captions(f); assert.match(files(f)[0], /lang=en/); assert.match(out, /elephants/); }
// A dub's own words are only in the caption file: the page's way always gives the language it was made in, and that is said.
{ const f = tube(dubbed(), { words: lines() }), out = await captions(f, { lang: 'nl' }); assert.match(files(f)[0], /lang=nl/); assert.equal(askedPanel(f), null); assert.ok(!/no captions in/i.test(out)); }
{ const f = tube(dubbed()), out = await captions(f, { lang: 'nl' }); assert.equal(askedPanel(f), `${ID} `); assert.match(out, /no captions in "nl".*"en"/i); }
// The page's way gives nothing: the caption file.
{ const f = tube(player([TRACK('en')]), { panel: {}, words: lines() }); assert.match(await captions(f), /\[0:00\] Line 0 of the elephants\./); assert.match(files(f)[0], /fmt=json3/); }
// A long one comes in parts, and says where to go on.
{
  const f = tube(player([TRACK('en')]), { panel: shown(2000) }), one = await captions(f), from = /from: "([\d:]+)"/.exec(one)?.[1];
  assert.ok(one.length < 26_000); assert.ok(from); const two = await captions(f, { from }); assert.ok(two.includes(`[${from}]`)); assert.ok(!two.includes('[0:00]'));
  assert.equal(f.sent.length, 2, 'reading on asks YouTube for nothing');
}
// Refused as one app: asked as the other. Refused as both, or too busy for them: the page's way needs neither.
const NO = { playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm' } };
{ const f = tube((n) => (n < 2 ? NO : player([TRACK('en')]))); assert.match(await captions(f), /elephants/); assert.equal(f.sent.length, 3); }
for (const p of [NO, {}, BUSY]) { const f = tube(p), out = await captions(f); assert.match(out, /"Me at the zoo" by jawed/); assert.match(out, /elephants/); assert.equal(askedPanel(f), `${ID} `); }
// Nothing works: how to read it on the page, once. "...more" was wrong there: Jarvis then clicked "More actions". Nothing opens by itself.
for (const p of [NO, {}, player([{ ...TRACK('en'), baseUrl: 'https://evil.example/x' }])]) { const f = tube(p, { panel: {} }), out = await captions(f); assert.match(out, /Show transcript/); assert.match(out, /read_window/); assert.match(out, /don't have the captions/i); assert.match(out, /scroll/); assert.match(out, /not "More actions"/); assert.match(out, /once/); assert.ok(!out.includes('"...more"')); assert.equal(f.opened.length, 0); assert.ok(!f.sent.some((x) => /evil/.test(x[0]))); }
{ const f = tube(player([TRACK('en')]), { panel: BUSY }), out = await captions(f); assert.match(out, /too many/i); assert.equal(f.sent.length, 3, 'and it does not go on asking'); }
{ forgetCaptions(); const f = fake(new TypeError('fetch failed')); assert.match(await captions(f), /Show transcript/); }
// Answers that are answers: no captions at all, no such video, a live stream.
await assert.rejects(captions(tube(player([]))), /no captions/i);
await assert.rejects(captions(tube({ playabilityStatus: { status: 'ERROR', reason: 'This video is unavailable' } })), /no video/i);

assert.equal(skill.risk({ action: 'info' }), 'read'); assert.equal(skill.risk({ action: 'captions' }), 'read', 'it opens nothing'); for (const action of ['play', undefined]) assert.equal(skill.risk({ action }), 'change');
assert.match(skill.dryRun({ action: 'play', what: 'cats' }), /^opened .*cats/); assert.match(skill.dryRun({}), /^opened/);
for (const action of ['play', 'info', 'captions']) { const a = skill.activity({ action, what: 'secret words' }); assert.equal(a.length, 2); assert.ok(!a.join().includes('secret')); }
console.log('youtube skill ok');
