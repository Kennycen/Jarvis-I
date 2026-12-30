// Macros: what a finished task leaves behind (names, never places or typed text), what can't be saved, the names, the
// limits, and "run <name>". Run: npm test -- macros
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MAX_MACROS, MAX_STEPS, createMacros, createRecorder, matchRun, nameFor, readsSecret, stepsOf, wordsOf } from '../../src/core/macros.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-macros-'));
const file = path.join(dir, 'macros.json');
/** A request and what was done for it → the task it leaves. */
function task(request, did, { ok = true } = {}) {
  const r = createRecorder();
  r.begin(request);
  for (const d of did) (d.tool ? r.other(d.tool, d.args) : r.did(d));
  return r.end({ ok });
}
const act = (app, ...steps) => ({ do: 'act', app, steps });
const open = (target, app) => ({ do: 'open', target, ...(app ? { app } : {}) });

// ---- What is kept, and how
{
  const t = task('open Mail and search for cats, by date', [
    { tool: 'take_screenshot' }, open('Mail'),
    act('Mail', { do: 'click_text', text: 'Search' }, { do: 'fill', field: 'Search', text: 'cats' }, { do: 'key', key: 'return' }),
    act('Mail', { do: 'click', id: 7, label: 'Newest' }, { do: 'choose', field: 'Sort', option: 'Date' }, { do: 'scroll', direction: 'down', amount: 3 }, { do: 'wait', seconds: 30 }),
  ]);
  assert.deepEqual(t.calls, [
    { do: 'open', target: 'Mail' },
    { do: 'act', app: 'Mail', steps: [{ do: 'click_text', text: 'Search' }, { do: 'fill', field: 'Search', words: [25, 4] }, { do: 'key', key: 'return' }] },
    { do: 'act', app: 'Mail', steps: [{ do: 'click_text', text: 'Newest' }, { do: 'choose', field: 'Sort', option: 'Date' }, { do: 'scroll', direction: 'down', amount: 3 }, { do: 'wait', seconds: 5 }] },
  ]);
  assert.equal(t.finish, null);
  assert.deepEqual(stepsOf(t.calls[1], t.request)[1], { do: 'fill', field: 'Search', text: 'cats' }, 'the words come from the request');
  assert.deepEqual(wordsOf(t), ['open Mail', 'click “Search”', 'fill in “Search”', 'press return', 'click “Newest”', 'choose “Date” in “Sort”', 'scroll down', 'wait']);
}
// A spot, an unnamed control, and words the user never said: the AI finishes from there. Nothing after it is kept.
for (const s of [{ do: 'drag', text: 'Card', to: { text: 'Done' } }, { do: 'click_at', x: 10, y: 20 }, { do: 'click', id: 3, label: '' }, { do: 'fill', field: 'Subject', text: 'Hello there' }, { do: 'type', text: 'something else' }, { do: 'key', key: 'x' }, { do: 'key', key: 'cmd+delete' },
  { do: 'fill', field: 'Search', text: 'cat' }, { do: 'fill', id: 4, text: 'cats' }, { do: 'focus', id: 2, label: 'Notes' }, { do: 'scroll', id: 4 }]) {
  const t = task('look for cats', [act('Safari', { do: 'click_text', text: 'Find' }, s, { do: 'click_text', text: 'After' }), open('Notes')]);
  assert.deepEqual(t.calls, [{ do: 'act', app: 'Safari', steps: [{ do: 'click_text', text: 'Find' }] }], JSON.stringify(s));
  assert.equal(t.finish, 'ai');
  assert.ok(!JSON.stringify(t).includes('Hello there') && !JSON.stringify(t).includes('something else'), 'typed text is never kept');
}
assert.equal(task('look', [act('Safari', { do: 'click_at', x: 1, y: 2 })]).why, 'nothing', 'nothing to repeat before the AI takes over');

// ---- What can't be one
const why = (...a) => task(...a).why;
const click = act('Mail', { do: 'click_text', text: 'Go' });
assert.equal(why('do it', []), 'nothing');
assert.equal(why('do it', [{ tool: 'web_search' }, { tool: 'draw', args: { beats: [{ marks: [{ kind: 'ring' }] }] } }]), 'nothing');
for (const tool of ['run_command', 'write_file', 'use_connection', 'send_agent', 'a_new_tool']) assert.equal(why('do it', [click, { tool }]), 'other', tool);
assert.equal(why('do it', [click, { tool: 'draw', args: { beats: [{ marks: [{ kind: 'type', text: 'x' }] }] } }]), 'other', 'typing from a drawing');
assert.equal(why('do it', [click, { tool: 'macro', args: { op: 'run' } }]), 'other', 'a macro inside a task');
assert.equal(task('do it', [click, { tool: 'macro', args: { op: 'list' } }]).why, undefined);
assert.equal(task('do it', [click, { tool: 'calendar', args: { do: 'list' } }]).why, undefined, 'an ability that only looked');
assert.equal(why('do it', [click, { tool: 'calendar', args: { do: 'add' } }]), 'other');
assert.equal(task('do it', [click, { tool: 'show_visual', args: { what: 'x' } }]).why, undefined, 'a visual only shows');
assert.equal(task('do it', [click, { tool: 'world_cameras', args: { place: 'x' } }]).why, undefined, 'so do the live cameras');
assert.equal(why('do it', [click, { do: 'broke' }]), 'halfway');
assert.equal(task('do it', [click], { ok: false }).why, 'failed');
assert.equal(why('do it', Array.from({ length: MAX_STEPS + 1 }, () => click)), 'long');
assert.equal(why('log in with password hunter2', [click]), 'secret');
assert.equal(why('do it', [act('Mail', { do: 'click_text', text: 'Code 482913' })]), 'secret');
for (const u of ['https://me:pw@site.com', 'https://site.com/?token=abc', 'https://site.com/cb#access_token=1', 'https://site.com/?x=sk-abcdefgh12345678', 'mailto:a@b.c?body=hi']) assert.equal(why('do it', [open(u)]), 'secret', u);
assert.equal(task('do it', [open('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit?tab=t.0')]).why, undefined, 'an ordinary long address');
assert.equal(createRecorder().end({ ok: true }), null, 'no request was being watched');
{ const r = createRecorder(); r.did(click); r.begin('x'); assert.equal(r.end({ ok: true }).why, 'nothing', 'what came before the request is not part of it'); }

for (const s of ['my password is x', 'mi contraseña', 'das Passwort', '密码', 'PIN 1234', 'api key', 'card 4111 1111 1111 1111', 'ghp_abcdefghij0123456789', 'the code is 482913']) assert.ok(readsSecret(s), s);
for (const s of ['open my mail', 'spin the wheel', 'call 555 0100', 'show code review', 'the year 2026', 'pinned notes', 'tokenise']) assert.ok(!readsSecret(s), s);

// A sign-in: the password field makes the whole task unfit, also when the AI has to finish it or the field has no name.
const login = 'open example.com and sign in as kenny with hunter2';
for (const did of [
  [act('Safari', { do: 'fill', field: 'Username', text: 'kenny' }, { do: 'fill', field: 'Password', text: 'hunter2' })],
  [act('Safari', { do: 'click_at', x: 1, y: 2 }, { do: 'fill', field: 'Password', text: 'hunter2' })],
  [act('Safari', { do: 'click_at', x: 1, y: 2 }), act('Safari', { do: 'set', id: 4, label: 'Your password', text: 'hunter2' })],
  [act('Safari', { do: 'click_at', x: 1, y: 2 }), open('https://example.com/?token=abc')],
  [{ do: 'secret' }, act('Safari', { do: 'fill', id: 4, text: 'hunter2' })], // the helper saw a password field
]) { const t = task(login, [open('Safari'), ...did]); assert.equal(t.why, 'secret', JSON.stringify(did)); assert.equal(t.request, ''); }
// A picker also takes typed words: only what they said themselves is kept, capitals or not.
{
  const t = task('fill in my details', [act('Safari', { do: 'click_text', text: 'Edit' }, { do: 'choose', field: 'Email', option: 'kenny.private@example.com' })]);
  assert.equal(t.finish, 'ai'); assert.ok(!JSON.stringify(t).includes('kenny.private'));
  assert.equal(task('set the look to dark', [act('Settings', { do: 'choose', field: 'Look', option: 'Dark' })]).calls[0].steps[0].option, 'Dark');
}
for (const u of ['https://s.com/?authToken=abc', 'https://s.com/?accessToken=1', 'https://s.com/?sessionId=1', 'https://s.com/?inviteCode=a', 'https://s.com/?ticket=a', 'https://s.com/#/reset?token=abc', 'https://s.com/reset-password/a8Kd92LmQ0',
  'https://s.com/magic-link/3f2a9c1e-77b1-4c2e-9f00-1234567890ab', 'https://hooks.slack.com/services/T01ABCDEF/B01ABCDEF/a8Kd92LmQ0xYz', 'https://discord.com/api/webhooks/123456789012345678/a8Kd92LmQ0xYz', 'https://s.com/#/invite/a8Kd92LmQ0']) assert.equal(why('do it', [open(u)]), 'secret', u);
for (const u of ['https://s.com/reset-your-router', 'https://docs.s.com/webhooks/getting-started', 'https://s.com/invite', 'https://s.com/auth/oauth2-setup', 'https://s.com/?q=cats&page=2', 'https://s.com/#/inbox?folder=new']) assert.equal(task('do it', [open(u)]).why, undefined, u);

// ---- Names and the file
const good = (request, ...more) => task(request, [open('Mail'), click, ...more]);
const macros = createMacros(file);
assert.deepEqual(macros.all(), []);
assert.equal(nameFor('Jarvis, please open Mail and show me the newest one, then do several other things for a long while'), 'open Mail and show me the newest one');
const m = await macros.save(good('open mail and go'), 'Morning mail');
assert.equal(m.name, 'Morning mail');
if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
assert.equal(createMacros(file).all()[0].request, 'open mail and go', 'read back from the file');
await assert.rejects(macros.save(good('x'), 'morning  MAIL!'), /already/);
await assert.rejects(macros.save(good('x'), '  !! '), /name/i);
await assert.rejects(macros.save(good('x'), 'a\nb'), /one line/);
await assert.rejects(macros.save(good('x'), 'x'.repeat(61)), /60/);
await assert.rejects(macros.save(good('x'), 'my password hunter2'), /secret/);
await assert.rejects(macros.save(task('x', []), 'Empty'), /nothing/i);
await assert.rejects(macros.save(null, 'Empty'), /nothing/i);
await macros.rename(m.id, 'Mail please');
await assert.rejects(macros.rename('nope', 'Other'), /no macro/i);
assert.equal(macros.find('mail PLEASE.').id, m.id);
await macros.ran(m.id);
assert.equal(macros.all()[0].runs, 1);

// "run <name>": the whole name or nothing.
const all = macros.all();
for (const s of ['run Mail please', 'Run mail please.', 'Jarvis, run my mail please', 'please run the macro mail please!', 'ejecuta mail please']) assert.equal(matchRun(s, all)?.id, m.id, s);
for (const s of ['mail please', 'run mail', 'run mail please and then stop', 'run', '', 'rerun mail please']) assert.equal(matchRun(s, all), null, s);

// Offered the second time the same steps are done, never after a no, and not for one step or a saved one.
const twice = (r) => good(r, act('Mail', { do: 'click_text', text: 'Twice' }));
assert.equal(await macros.worthOffering(twice('one way')), false);
assert.equal(await macros.worthOffering(twice('another way of saying it')), true, 'the steps count, not the words');
await macros.dontOffer(twice('one way'));
assert.equal(await macros.worthOffering(twice('one way')), false);
for (let i = 0; i < 3; i++) assert.equal(await macros.worthOffering(good('open mail and go')), false, 'saved already');
for (let i = 0; i < 3; i++) assert.equal(await macros.worthOffering(task('x', [open('Notes')])), false, 'one step is no work');
assert.ok(!fs.readFileSync(file, 'utf8').includes('Twice'), 'steps that were only seen are kept as a number');

assert.equal(await macros.remove(m.id), true);
assert.equal(await macros.remove(m.id), false);
for (let i = 0; i < MAX_MACROS; i++) await macros.save(good('x'), `Macro ${i}`);
await assert.rejects(macros.save(good('x'), 'One more'), /40/);

// A file changed by hand: what isn't a macro is left out, and a broken file is never written over.
const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
doc.macros = [doc.macros[0], { ...doc.macros[1], calls: [{ do: 'act', app: 'Mail', steps: [{ do: 'click_at', x: 1, y: 2 }] }] }, { ...doc.macros[2], calls: [{ do: 'run', cmd: 'rm' }] },
  { ...doc.macros[3], calls: [{ do: 'act', app: 'Mail', steps: [{ do: 'fill', field: 'Password', words: [0, 1] }] }] }, { ...doc.macros[4], calls: [{ do: 'act', app: 'Mail', confirmed: true, steps: [{ do: 'click_text', text: 'Send', confirmed: true, said: [{ kind: 'send', label: 'Send' }] }] }] }, 7, null];
fs.writeFileSync(file, JSON.stringify(doc));
const read = createMacros(file).all();
assert.deepEqual(read.map((x) => x.name), ['Macro 0', 'Macro 4']);
assert.ok(!JSON.stringify(read[1]).includes('confirmed') && !JSON.stringify(read[1]).includes('said'), 'a yes can\'t be written into the file');
fs.writeFileSync(file, '{ broken');
assert.deepEqual(createMacros(file).all(), []);
await assert.rejects(createMacros(file).save(good('x'), 'New'), /can't read/);
assert.equal(fs.readFileSync(file, 'utf8'), '{ broken');
{ // Waiting for words: kept when they said them; words that only stood on the screen become a plain wait.
  const r = createRecorder(); r.begin('Open Mail, wait for Newsletter and click Newest');
  r.did({ do: 'act', app: 'Mail', steps: [{ do: 'wait_for', text: 'Newsletter', seconds: 60 }, { do: 'wait_for', text: 'Hello Ken Private', seconds: 9 }, { do: 'click_text', text: 'Newest' }] });
  const t = r.end({ ok: true });
  assert.deepEqual(t.calls[0].steps, [{ do: 'wait_for', text: 'Newsletter', seconds: 10 }, { do: 'wait', seconds: 5 }, { do: 'click_text', text: 'Newest' }]);
  assert.deepEqual(wordsOf(t), ['wait for “Newsletter”', 'wait', 'click “Newest”']);
}
{ // A right click stays a right click, also after saving and loading.
  const r = createRecorder(); r.begin('Open the menu of Newest');
  r.did({ do: 'act', app: 'Mail', steps: [{ do: 'click_text', text: 'Newest', how: 'right' }, { do: 'click', id: 3, label: 'Open', how: 'double' }] });
  const t = r.end({ ok: true }), kept = [{ do: 'click_text', text: 'Newest', how: 'right' }, { do: 'click_text', text: 'Open', how: 'double' }];
  assert.deepEqual(t.calls[0].steps, kept);
  assert.deepEqual(wordsOf(t), ['right-click “Newest”', 'double-click “Open”']);
  const f = path.join(path.dirname(file), 'how.json');
  await createMacros(f).save(t, 'Menu');
  assert.deepEqual(createMacros(f).all()[0].calls[0].steps, kept);
}
console.log('macros ok');
