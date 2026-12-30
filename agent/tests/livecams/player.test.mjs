// The small page the YouTube player lives in: only this computer, only with the code, and only YouTube may run in it.
// Run: npm test -- livecams/player
import assert from 'node:assert/strict';
import http from 'node:http';
import { createPlayer } from '../../src/livecams/player.mjs';

const player = createPlayer(), url = await player.url(), u = new URL(url);
assert.equal(await player.url(), url, 'one for as long as Jarvis runs'); assert.equal(u.hostname, '127.0.0.1'); assert.match(u.pathname, /^\/[0-9a-f]{32}\/$/);
const get = (path, headers = {}, method = 'GET') => new Promise((yes, no) => { http.request({ host: '127.0.0.1', port: u.port, path, method, headers: { host: u.host, ...headers } }, (r) => { let b = ''; r.on('data', (d) => { b += d; }).on('end', () => yes({ status: r.statusCode, headers: r.headers, body: b })); }).on('error', no).end(); });
const page = await get(u.pathname), csp = page.headers['content-security-policy'];
assert.equal(page.status, 200); assert.match(page.body, /youtube\.com\/iframe_api/); assert.match(page.body, /youtube-nocookie\.com/, 'no cookies until they press play there');
// YouTube shows nothing without knowing which page asks (error 153).
assert.equal(page.headers['referrer-policy'], 'strict-origin-when-cross-origin');
assert.match(csp, /default-src 'none'/); assert.match(csp, /frame-src https:\/\/www\.youtube-nocookie\.com/); assert.doesNotMatch(csp, /\*|connect-src/);
assert.match(csp, /script-src 'nonce-[0-9a-f]+' https:\/\/www\.youtube\.com/); assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
for (const [path, h] of [['/', {}], ['/0/', {}], [`${u.pathname}x`, {}], [u.pathname, { host: `evil.example:${u.port}` }]]) assert.ok((await get(path, h)).status >= 400, `${path} ${JSON.stringify(h)}`);
assert.ok((await get(u.pathname, {}, 'POST')).status >= 400);
{ // The page's own script with a stand-in for YouTube's player: one that starts 12 hours ago isn't shown as live, but moved on.
  const script = /<script nonce="[^"]+">([\s\S]*?)<\/script>/.exec(page.body)[1], told = [], every = []; let made, now = 100, info = { mediaReferenceTime: Date.now() / 1000 - 43_200 }, live = true, sought = [];
  const p = { playerInfo: info, getPlayerState: () => 1, getCurrentTime: () => now, getDuration: () => (live ? 0 : 60), getVideoData: () => ({ isLive: live }), seekTo: (t) => { sought.push(t); p.playerInfo = { mediaReferenceTime: Date.now() / 1000 - 20 }; }, mute() {}, playVideo() {} };
  const YT = { Player: function (_, o) { made = o; return p; } }, win = {}, doc = { createElement: () => ({}), head: { append() {} } };
  const load = (id) => { told.length = 0; new Function('location', 'parent', 'document', 'window', 'YT', 'addEventListener', 'setInterval', 'setTimeout', script)({ hash: `#${id}` }, { postMessage: (m) => told.push(m.state) }, doc, win, YT, () => {}, (f) => every.push(f), (f) => f()); win.onYouTubeIframeAPIReady(); };
  load('abcdefghijk'); made.events.onReady(); made.events.onStateChange({ data: 1 }); assert.deepEqual(told, [], 'not live yet'); assert.ok(Math.abs(sought[0] - 43_300) < 2, `${sought[0]}`);
  every[0](); every[0](); assert.deepEqual(told, ['playing']); assert.equal(sought.length, 1);
  p.playerInfo = {}; load('abcdefghijk'); made.events.onStateChange({ data: 1 }); assert.deepEqual(told, ['playing'], 'without the time it is taken at its word');
  live = false; load('abcdefghijk'); made.events.onReady(); assert.deepEqual(told, ['recording']); made.events.onError(); assert.equal(told.at(-1), 'blocked');
  load('not an id'); assert.deepEqual(told, ['blocked']);
}
await player.close();
console.log('livecams player ok');
