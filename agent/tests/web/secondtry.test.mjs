// A page that wouldn't load gets a second try through a reader service, unless its address looks private. The web is a fake.
// Run: npm test -- secondtry
import assert from 'node:assert/strict';
import { mayPass, withSecondTry } from '../../src/web/secondtry.mjs';

// Addresses that can be passed on, and ones that hold something of the user's.
for (const u of ['https://www.amazon.com/s?k=airpods', 'https://www.nytimes.com/2026/12/29/technology/a-long-story-about-something-new.html', 'https://a.example/']) assert.ok(mayPass(u), u);
for (const u of ['https://a.example/reset?token=abc', 'https://a.example/x?X-Amz-Signature=1', 'https://a.example/x?key=1', 'https://a.example/x?session_id=1', 'https://a.example/x?email=me%40b.example',
  'https://docs.google.com/document/d/1aBcD3fGhIjKlMnOpQrStUvWxYz012345/edit', 'https://a.example/share/3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b', 'https://a.example/i/9f86d081884c7d659a2feaa0c55ad015', `https://a.example/?d=${'x'.repeat(90)}`,
  'http://192.168.1.1/', 'http://localhost/', 'https://me:pw@a.example/', 'ftp://a.example/', 'not a link']) assert.ok(!mayPass(u), u);

const LONG = 'A useful line about the page you asked for. '.repeat(20).trim();
const reader = (body, title = 'Shop') => `Title: ${title}\n\nURL Source: https://a.example/p\n\nMarkdown Content:\n${body}`;
function make(first, second = reader(LONG), { status = 200, now = () => 0, guard = async () => null } = {}) {
  const asked = [], direct = [];
  const tool = withSecondTry({ name: 'web_fetch', description: 'd', parameters: {}, execute: async (a) => { direct.push(a); return typeof first === 'function' ? first(a) : first; } },
    { now, guard, fetchImpl: async (u) => { asked.push(String(u)); if (second instanceof Error) throw second; return new Response(second, { status }); } });
  return { tool, asked, direct, read: (a) => tool.execute({ url: 'https://a.example/p', ...a }, { signal: new AbortController().signal }) };
}
// A page that loads is left as it is.
{ const m = make(LONG); assert.equal(await m.read(), LONG); assert.equal(m.asked.length, 0); assert.equal(m.tool.name, 'web_fetch'); }
// Refused, or nearly empty: the reader's text instead.
for (const first of ['Error: HTTP 403 Forbidden', 'Error: HTTP 503 ', 'Error: HTTP 429 ', 'Excalidraw Whiteboard', 'Please enable JavaScript to continue. '.repeat(8)]) {
  const m = make(first), out = await m.read(); assert.match(out, /^# Shop/); assert.ok(out.includes(LONG)); assert.deepEqual(m.asked, ['https://r.jina.ai/https://a.example/p']);
}
// What a second try can't help: a page that isn't there, a blocked address, data, several pages at once.
for (const first of ['Error: HTTP 404 Not Found', 'Blocked for safety: no', '{"ok":true}', 'Error fetching https://a.example/p: getaddrinfo ENOTFOUND']) { const m = make(first); assert.equal(await m.read(), first); assert.equal(m.asked.length, 0); }
{ const m = make('Error: HTTP 403 '); await m.tool.execute({ urls: ['https://a.example/p'] }, {}); await m.read({ url: 'https://a.example/x?token=1' }); assert.equal(m.asked.length, 0); }
{ const m = make('Error: HTTP 403 ', undefined, { guard: async () => 'Blocked for safety: x' }); assert.equal(await m.read(), 'Error: HTTP 403 '); assert.equal(m.asked.length, 0); }
// The reader couldn't either: the first answer stays, never its error page as if it were the page.
for (const bad of [reader('You have been blocked by network security. '.repeat(20)).replace('Markdown Content', 'Warning: Target URL returned error 403: Forbidden\n\nMarkdown Content'), reader(LONG).replace('Markdown Content', 'Warning: This page maybe requiring CAPTCHA\n\nMarkdown Content'), reader('x'), new Error('down')]) assert.equal(await make('Error: HTTP 403 ', bad).read(), 'Error: HTTP 403 ');
assert.equal(await make('Error: HTTP 403 ', '{"code":451}', { status: 451 }).read(), 'Error: HTTP 403 ');
// A short page that is simply short stays.
assert.equal(await make('A short page.', reader('A short page, really.')).read(), 'A short page.');
// Pictures are dropped, long pages come in parts, and reading on doesn't ask again.
{
  const m = make('Error: HTTP 403 ', reader(`![Image 1](https://a.example/i.png)\n${'word '.repeat(3000)}`)), one = await m.read({ max_length: 5000 });
  assert.ok(!one.includes('i.png')); const at = Number(/Continue with offset: (\d+)/.exec(one)[1]); assert.equal(at, 5000);
  const two = await m.read({ max_length: 5000, offset: at }); assert.match(two, /^\[chars 5000/); assert.equal(m.asked.length, 1); assert.equal(m.direct.length, 1);
}
// Its limit is reached: it gets a minute's rest.
{ let at = 0; const m = make('Error: HTTP 403 ', 'slow down', { status: 429, now: () => at }); await m.read(); await m.read(); assert.equal(m.asked.length, 1); at = 61_000; await m.read(); assert.equal(m.asked.length, 2); }
// Websites that only show themselves to someone signed in: not passed on; it says how to read them instead.
for (const url of ['https://www.reddit.com/r/macapps/', 'https://x.com/github', 'https://www.instagram.com/x']) { const m = make('Reddit'), out = await m.read({ url }); assert.match(out, /^Error/); assert.match(out, /read_window/); assert.equal(m.asked.length, 0); }
{ const m = make(`${'But what is a neural network? '.repeat(6)}- YouTube Terms Privacy About Press Copyright Contact us Creators Advertise`), out = await m.read({ url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' }); assert.match(out, /^Error/); assert.match(out, /youtube[\s\S]*captions/); assert.equal(m.asked.length, 0); }
console.log('second try ok');
