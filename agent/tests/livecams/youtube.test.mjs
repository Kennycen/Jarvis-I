// What the live cameras ask YouTube: titles and channel feeds, through the address check. No network. Run: npm test -- livecams/youtube
import assert from 'node:assert/strict';
import { fromYouTube } from '../../src/livecams/youtube.mjs';

const asked = [], pages = { oembed: () => Response.json({ title: 'Venice live' }), feeds: () => new Response('<feed/>') };
const yt = fromYouTube({ guard: async () => null, fetch: async (u) => { asked.push(new URL(u)); return pages[asked.at(-1).pathname.split('/')[1]](); } });
assert.equal(await yt.title('abcdefghijk'), 'Venice live'); assert.equal(asked[0].origin, 'https://www.youtube.com'); assert.equal(asked[0].searchParams.get('url'), 'https://www.youtube.com/watch?v=abcdefghijk');
assert.equal(await yt.feed('UCx'), '<feed/>'); assert.equal(asked[1].pathname, '/feeds/videos.xml'); assert.equal(asked[1].searchParams.get('playlist_id'), 'UULVx', 'its live streams only');
pages.oembed = () => new Response('Unauthorized', { status: 401 }); pages.feeds = () => new Response('gone', { status: 404 });
assert.equal(await yt.title('abcdefghijk'), null, 'not to be shown here'); assert.equal(await yt.feed('UCz'), '');
{ // Without a list of live streams: its newest videos. A playlist as it is. Read again only after a while.
  let at = 0; const urls = [], y = fromYouTube({ now: () => at, guard: async () => null, fetch: async (u) => { urls.push(new URL(u).search); return u.includes('UULV') ? new Response('', { status: 404 }) : new Response('<feed/>'); } });
  assert.equal(await y.feed('UCy'), '<feed/>'); assert.deepEqual(urls, ['?playlist_id=UULVy', '?channel_id=UCy']); await y.feed('UCy'); assert.equal(urls.length, 2); at = 36e5; await y.feed('UCy'); assert.equal(urls.length, 4);
  await y.feed('PLabcdefghijkl'); assert.equal(urls.at(-1), '?playlist_id=PLabcdefghijkl');
}
const n = asked.length; await assert.rejects(fromYouTube({ guard: async () => 'Blocked for safety: x', fetch: async () => assert.fail('asked') }).title('abcdefghijk'), /Blocked/); assert.equal(asked.length, n);
console.log('livecams youtube ok');
