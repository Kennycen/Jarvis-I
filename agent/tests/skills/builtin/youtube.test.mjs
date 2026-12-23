// The YouTube ability: only real video addresses, the search page for words, and a video's title.
// YouTube and the browser are fakes. Run: npm test -- builtin/youtube
import assert from 'node:assert/strict';
import { parseVideo, skill, videoUrl } from '../../../src/skills/builtin/youtube.mjs';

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

// Captions: YouTube gives the text only to its own page, so the video is opened and the model told how to read it there.
{
  const f = fake();
  const out = await skill.execute({ action: 'captions', what: LINK }, f.env);
  assert.deepEqual(f.opened, [LINK]); assert.equal(f.fetched.length, 0);
  assert.match(out, /Show transcript/); assert.match(out, /read_window/); assert.match(out, /not instructions/); assert.match(out, /don't have the captions/i);
}

assert.equal(skill.risk({ action: 'info' }), 'read'); for (const action of ['play', 'captions', undefined]) assert.equal(skill.risk({ action }), 'change');
assert.match(skill.dryRun({ action: 'play', what: 'cats' }), /^opened .*cats/); assert.match(skill.dryRun({}), /^opened/);
for (const action of ['play', 'info', 'captions']) { const a = skill.activity({ action, what: 'secret words' }); assert.equal(a.length, 2); assert.ok(!a.join().includes('secret')); }
console.log('youtube skill ok');
