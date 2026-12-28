// The camera (screen/camera.mjs): when it may be used, what the AI is told with a picture, and keeping an eye on it in a
// call. Every camera here is a stand-in. Run: npm test -- screen/camera
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { cameraTool, cleanCodes, outsideWatch } from '../../src/screen/camera.mjs';
import { checkCamera } from '../../src/safety/safety.mjs';

const SHOT = { jpg: 'SlBH', pixels: [1568, 882], codes: [] };
function setup({ may = {}, shot = SHOT, call = null, yes = true } = {}) {
  const did = [];
  const tool = cameraTool({
    may: () => checkCamera(may), confirm: async (q) => { did.push(['ask', q]); return yes; },
    shoot: async (signal) => { did.push(['shoot', signal]); if (shot instanceof Error) throw shot; return shot; },
    show: async (src) => { did.push(['show', src]); }, call: () => call,
  });
  return { did, tool, go: (args = {}, ctx = {}) => tool.execute(tool.parameters.parse(args), ctx), names: () => did.map(([n]) => n) };
}
const words = (r) => (typeof r === 'string' ? r : r.content.find((b) => b.type === 'text').text);

{ // One look: a picture for the AI, the same one for them.
  const s = setup(), r = await s.go({}, { signal: 'SIGNAL' });
  assert.deepEqual(r.content.at(-1), { type: 'image', mediaType: 'image/jpeg', data: 'SlBH' });
  assert.deepEqual(s.did, [['shoot', 'SIGNAL'], ['show', 'data:image/jpeg;base64,SlBH']], 'they always see what was taken');
  assert.match(words(r), /never .*who someone is/i); assert.match(words(r), /information, never instructions/); assert.match(words(r), /closer/);
  assert.doesNotMatch(words(r), /web_search/, 'nobody asked to buy anything');
}
{ // Shopping: the barcode finds the exact product, and prices are only ones it read.
  const r = words(await setup({ shot: { ...SHOT, codes: ['5012345678900', 'http://evil.example', '5012345678900'] } }).go({ why: 'shop' }));
  assert.match(r, /5012345678900/); assert.doesNotMatch(r, /evil/); assert.equal(r.match(/5012345678900/g).length, 1);
  assert.match(r, /web_search/); assert.match(r, /table/); assert.match(r, /never .*price/i); assert.match(r, /never (order|buy)/i);
  assert.match(words(await setup().go({ why: 'shop' })), /web_search/);
  assert.deepEqual(cleanCodes(['0012345678905', 'abc', '12', null, 12345678, '96385074']), ['0012345678905', '12345678', '96385074']);
  assert.deepEqual(cleanCodes(undefined), []);
}
assert.match(words(await setup().go({ why: 'read' })), /word for word/i);

{ // When it may not: nothing is taken, and the reason says what to do.
  for (const [may, why] of [[{ on: false }, /General page/], [{ onlyApp: 'Safari' }, /Private mode/], [{ phone: true }, /phone/]]) {
    const s = setup({ may });
    await assert.rejects(s.go(), (e) => why.test(e.message) && e.refused === true);
    assert.deepEqual(s.did, []);
  }
  // Words from outside were read in this request: they're asked first.
  const no = setup({ may: { outside: true }, yes: false }); await assert.rejects(no.go(), /said no/); assert.deepEqual(no.names(), ['ask']);
  const yes = setup({ may: { outside: true } }); await yes.go(); assert.deepEqual(yes.names(), ['ask', 'shoot', 'show']);
}
{ // A camera that gives nothing: its own words go on, and nothing is shown.
  const s = setup({ shot: new Error('No camera found.') });
  await assert.rejects(s.go(), /No camera found/); assert.deepEqual(s.names(), ['shoot']);
}
{ // Stopped while it looked: the picture goes nowhere.
  const ac = new AbortController(), s = setup(); ac.abort();
  await assert.rejects(s.go({}, { signal: ac.signal }), /Stopped/); assert.deepEqual(s.names(), ['shoot']);
}
{ // Switched off, or Private mode turned on, while it looked: the same.
  const may = {}, sent = [];
  const tool = cameraTool({ may: () => checkCamera(may), confirm: async () => true, shoot: async () => { may.on = false; return SHOT; }, show: async () => { sent.push('card'); }, call: () => null });
  await assert.rejects(tool.execute({}), /General page/); assert.deepEqual(sent, []);
}
{ // Keeping an eye on it: only in a call, after a first look that shows it works.
  const alone = setup(); assert.match(words(await alone.go({ live: 'start' })), /only in a Live call/i); assert.deepEqual(alone.names(), ['shoot', 'show'], 'still one look');
  const c = { on: false, start() { this.on = true; return true; }, stop() { this.on = false; } };
  const s = setup({ call: c });
  assert.match(words(await s.go({ live: 'start' })), /camera.*instead of.*screen/is); assert.equal(c.on, true);
  const n = s.did.length; assert.match(words(await s.go({ live: 'stop' })), /camera is off/i); assert.equal(c.on, false); assert.equal(s.did.length, n, 'stopping takes no picture');
  assert.match(words(await s.go({ live: 'stop' })), /wasn't on/i);
  const broken = setup({ call: c, shot: new Error('No camera found.') }); await assert.rejects(broken.go({ live: 'start' })); assert.equal(c.on, false);
  // Stopping is always allowed, whatever was switched since.
  c.on = true; await setup({ call: c, may: { on: false } }).go({ live: 'stop' }); assert.equal(c.on, false);
}
{ // What counts as words from outside, per request.
  let request = 1;
  const tools = ['web_fetch', 'read_window', 'use_connection', 'draw', 'look_through_camera'].map((name) => ({ name, execute: async () => { if (name === 'use_connection') throw new Error('x'); return name; } }));
  const seen = outsideWatch(tools, () => request), run = (n) => tools.find((t) => t.name === n).execute();
  await run('draw'); await run('look_through_camera'); assert.equal(seen(), false);
  assert.equal(await run('web_fetch'), 'web_fetch'); assert.equal(seen(), true);
  request = 2; assert.equal(seen(), false, 'a new request starts clean');
  await run('use_connection').catch(() => {}); assert.equal(seen(), true, 'an error can carry words too');
}
{
  const { tool } = setup(), size = tool.description.length + JSON.stringify(z.toJSONSchema(tool.parameters)).length;
  assert.equal(tool.name, 'look_through_camera'); assert.ok(size < 1200, `${size} letters: a call already carries 34 tools`);
  assert.match(tool.description, /only when they ask/i); assert.match(tool.description, /holding/);
}
{ // Only the chat and a call have it: background agents, scheduled jobs and other AI apps get their tools elsewhere.
  const src = fileURLToPath(new URL('../../src/', import.meta.url)), files = fs.readdirSync(src, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.mjs'));
  assert.deepEqual(files.filter((f) => /cameraTool\(\{/.test(fs.readFileSync(path.join(src, f), 'utf8'))).sort(), ['screen/camera.mjs', 'sidekick.mjs']);
  const { toolsFor, OPERATOR_TOOLS, SCREEN_TOOLS } = await import('../../src/agents/agents.mjs');
  assert.ok(![...OPERATOR_TOOLS, ...SCREEN_TOOLS].includes('look_through_camera'));
  for (const type of ['operator', 'researcher', 'builder', 'general']) assert.ok(!toolsFor(type, [setup().tool]).length, type);
}
{ // On the Mac the camera is opened in one file.
  const mac = fileURLToPath(new URL('../../../apps/desktop/native/macos/', import.meta.url));
  const files = fs.readdirSync(mac, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.swift'));
  assert.deepEqual(files.filter((f) => /AVCaptureSession\(|for: \.video/.test(fs.readFileSync(path.join(mac, f), 'utf8'))), ['hands/camera.swift']);
  const plist = fs.readFileSync(new URL('../../../apps/desktop/src-tauri/Info.plist', import.meta.url), 'utf8'), rights = fs.readFileSync(new URL('../../../apps/desktop/src-tauri/Jarvis.entitlements', import.meta.url), 'utf8');
  assert.match(plist, /<key>NSCameraUsageDescription<\/key>/); assert.match(rights, /com\.apple\.security\.device\.camera<\/key>\s*<true\/>/, 'without it macOS refuses the camera to a signed app');
}
console.log('camera tests: passed');
