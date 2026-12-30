// What the live cameras ask YouTube: titles and channel feeds, through the address check. No network. Run: npm test -- livecams/youtube
import assert from 'node:assert/strict';
import { fromYouTube } from '../../src/livecams/youtube.mjs';

const asked = [], pages = { oembed: () => Response.json({ title: 'Venice live' }), feeds: () => new Response('<feed/>') };
const yt = fromYouTube({ guard: async () => null, fetch: async (u) => { asked.push(new URL(u)); return pages[asked.at(-1).pathname.split('/')[1]](); } });
assert.equal(await yt.title('abcdefghijk'), 'Venice live'); assert.equal(asked[0].origin, 'https://www.youtube.com'); assert.equal(asked[0].searchParams.get('url'), 'https://www.youtube.com/watch?v=abcdefghijk');
assert.equal(await yt.feed('UCx'), '<feed/>'); assert.equal(asked[1].pathname, '/feeds/videos.xml'); assert.equal(asked[1].searchParams.get('channel_id'), 'UCx');
pages.oembed = () => new Response('Unauthorized', { status: 401 }); pages.feeds = () => new Response('gone', { status: 404 });
assert.equal(await yt.title('abcdefghijk'), null, 'not to be shown here'); assert.equal(await yt.feed('UCx'), '');
const n = asked.length; await assert.rejects(fromYouTube({ guard: async () => 'Blocked for safety: x', fetch: async () => assert.fail('asked') }).title('abcdefghijk'), /Blocked/); assert.equal(asked.length, n);
console.log('livecams youtube ok');
