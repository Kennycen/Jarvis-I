// @ts-check
// Past chats for the phone: a saved session as what was said, without what the app added to it. Everything is in a
// throwaway home folder, made here, so no real chat is ever read or cleared. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-phonechats-')));
process.env.HOME = TMP; process.env.USERPROFILE = TMP; process.env.JARVIS_DATA_DIR = path.join(TMP, 'data');
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const S = await import('../../src/memory/store.mjs');
assert.ok(S.DIR.startsWith(TMP + path.sep), `the chats must be the test's own: ${S.DIR}`); // before anything is written or cleared
const { chatItems, listChats, readChat } = await import('../../src/phone/chats.mjs');
const { findChats } = await import('../../src/phone/findchats.mjs');

const dir = path.join(S.DIR, 'sessions');
const STAMP = 'Sun, 27 Dec 2026, 12:28:44 PM America/New_York', STAMP2 = 'Sun, 27 Dec 2026, 12:31:01 PM America/New_York';
const said = (/** @type {any[]} */ items) => items.map((i) => [i.kind, i.text]);
const text = (/** @type {string} */ t) => [{ type: 'text', text: t }];
/** @param {string} id @param {any[]} messages @param {object} [more] */
const chat = (id, messages, more = {}) => ({ version: 1, id, startedAt: 1, lastActiveAt: 2, provider: 'p', model: 'm', messages, ...more });

// ---------- what was said, and nothing else ----------
{
  const items = chatItems(chat('20261227-122844-aaaaaa', [
    { role: 'user', content: `[${STAMP}] check my email\n(The user's list changed: SECRET NOTE)\n(Sent from their phone: SECRET)` },
    { role: 'assistant', content: [{ type: 'thinking', thinking: 'SECRET' }, { type: 'text', text: 'On it.' }, { type: 'tool_call', id: 't', name: 'read_window', args: { target: 'SECRET' } }] },
    { role: 'tool', content: [{ type: 'tool_result', toolCallId: 't', content: 'SECRET' }] },
    { role: 'assistant', content: text('[warm] You have **two** new emails. [hype]') },
  ]));
  assert.deepEqual(said(items), [['you', 'check my email'], ['agent', 'You have **two** new emails.']]);
  assert.equal(new Set(items.map((i) => i.id)).size, 2);
  assert.equal(items[1].final, true, 'an answer that is whole');
}
// Their own line may start with a bracket. From now on the length of their words is kept; before, the first such line ends it.
{
  const own = 'Buy these:\n(two of each)\n[urgent]', m = [{ role: 'user', content: `[${STAMP}] ${own}\n(SECRET)` }];
  assert.deepEqual(said(chatItems(chat('20261227-122844-aaaaab', m, { words: { [STAMP]: [own.length] } }))), [['you', own]]);
  assert.deepEqual(said(chatItems(chat('20261227-122844-aaaaab', m))), [['you', 'Buy these:']]);
}
// Two messages in one second share a stamp: neither shows a piece of what the app added.
assert.deepEqual(said(chatItems(chat('20261227-122844-aaaaae', ['and more', 'wait for me'].map((t) => ({ role: 'user', content: `[${STAMP}] ${t}\n(SECRET)` })), { words: { [STAMP]: [8, 11] } }))), [['you', 'and more'], ['you', 'wait for me']]);
// A picture they sent, a mic that opened by itself, what the app asks by itself, and a summary.
{
  const items = chatItems(chat('20261227-122844-aaaaac', [
    { role: 'user', content: `${S.SUMMARY_HEAD}\nSECRET` },
    { role: 'user', content: [{ type: 'text', text: `[${STAMP}] what is this?\n(Attached: the area of the screen I selected.)` }, { type: 'text', text: '[A screenshot was here SECRET]' }] },
    { role: 'assistant', content: 'A lamp.' },
    { role: 'user', content: `(The mic opened by itself SECRET)\n[${STAMP2}] thanks` },
    { role: 'assistant', content: text('Any time.') },
    { role: 'user', content: `[${STAMP2}] (Your agents finished: SECRET)` },
    { role: 'assistant', content: text('The report is ready.') },
    { role: 'assistant', content: [{ type: 'tool_call', id: 'x', name: 'plan', args: {} }] },
  ]));
  assert.deepEqual(said(items), [['you', 'what is this?'], ['agent', 'A lamp.'], ['you', 'thanks'], ['agent', 'Any time.'], ['agent', 'The report is ready.']]);
  assert.ok(!JSON.stringify(items).includes('SECRET'));
}
// The turns a summary replaced come first.
assert.deepEqual(said(chatItems(chat('20261227-122844-aaaaad', [{ role: 'user', content: `[${STAMP2}] second` }]), [{ role: 'user', content: `[${STAMP}] first` }])), [['you', 'first'], ['you', 'second']]);

// ---------- the list, and one of them ----------
const one = (/** @type {string} */ id, /** @type {string} */ t, /** @type {number} */ at, more = {}) => S.saveSession(chat(id, [{ role: 'user', content: `[${STAMP}] ${t}` }, { role: 'assistant', content: text(`about ${t}`) }], { lastActiveAt: at, ...more }));
await one('20260101-000000-aaaaaa', 'the oldest', 5000);
await one('20260201-000000-bbbbbb', 'the middle one', 3000);
await one('20260301-000000-cccccc', 'getting to know you', 9000, { kind: 'intro' });
await S.saveSession(chat('20260401-000000-dddddd', [], { calls: [{ at: 1, text: 'SECRET' }] }));
fs.writeFileSync(path.join(dir, '20260201-000000-bbbbbb.folded.jsonl'), `${JSON.stringify({ at: 1, role: 'user', content: `[${STAMP}] long ago` })}\nnot json\n`);
{
  const live = chat('20260601-000000-ffffff', [{ role: 'user', content: `[${STAMP}] still in memory` }], { lastActiveAt: 4000 });
  const list = await listChats({ now: live });
  assert.deepEqual(list.map((c) => c.title), ['the oldest', 'still in memory', 'long ago'], 'used last comes first; no "Get to know me", no empty ones');
  assert.deepEqual(list.map((c) => !!c.now), [false, true, false]);
  assert.ok(list[2].items.some((i) => /about the middle one/.test(i.text)), 'words to find it by');
  assert.ok(!JSON.stringify(list).includes('SECRET'));

  const r = await readChat('20260201-000000-bbbbbb');
  assert.deepEqual(said(r?.items ?? []), [['you', 'long ago'], ['you', 'the middle one'], ['agent', 'about the middle one']]);
  assert.equal(r?.title, 'long ago'); assert.equal(r?.at, 3000);
  for (const id of ['../memory', '20260301-000000-cccccc', '20990101-000000-zzzzzz', '', null]) assert.equal(await readChat(/** @type {any} */ (id)), null, String(id));
}
// Carried on with an old one: after a restart it is that one that goes on, and clearing old ones keeps it.
{
  const now = Date.now();
  await one('20260101-000000-aaaaaa', 'the oldest, used just now', now);
  assert.equal((await S.loadLatestSession())?.id, '20260101-000000-aaaaaa');
  for (let i = 0; i < 65; i++) await one(`20260701-0000${String(i).padStart(2, '0')}-gggggg`, `filler ${i}`, now - 5000 - i);
  await S.pruneSessions();
  assert.ok(fs.existsSync(path.join(dir, '20260101-000000-aaaaaa.json')), 'the one in use stays');
  assert.ok(!fs.existsSync(path.join(dir, '20260201-000000-bbbbbb.json')) && !fs.existsSync(path.join(dir, '20260201-000000-bbbbbb.folded.jsonl')), 'the ones not used for longest go');
}
// ---------- finding one: by any words said in it, however long it is ----------
{
  const row = (/** @type {string} */ id, /** @type {string[]} */ ...texts) => ({ id, title: texts[0], at: 1, items: texts.map((t, i) => ({ kind: /** @type {const} */ ('you'), id: `${id}.${i}`, text: t })) });
  const rows = [row('a', 'Good morning', 'x '.repeat(9000), 'Then I opened **Microsoft Outlook** for you'), row('b', 'Un café à Paris', 'mail and calendar'), row('c', 'nothing here')];
  const find = (/** @type {string} */ q) => findChats(rows, q);
  assert.deepEqual(find('outlook').map((c) => [c.id, c.hit?.id]), [['a', 'a.2']], 'far into a long chat');
  assert.match(find('outlook')[0].hit?.text ?? '', /opened Microsoft Outlook for you/); assert.ok((find('outlook')[0].hit?.text ?? '').length < 140);
  assert.deepEqual(find('  CAFE ').map((c) => c.id), ['b'], 'without the accent'); assert.deepEqual(find('café').map((c) => c.id), ['b']);
  assert.deepEqual(find('calendar paris').map((c) => c.id), ['b'], 'words from different messages, in any order');
  assert.deepEqual(find('outlook paris'), []); assert.deepEqual(find('(').length, 0, 'not a pattern');
  assert.deepEqual(find('').map((c) => c.id), ['a', 'b', 'c']); assert.ok(find('').every((c) => !('items' in c) && !('hit' in c)), 'the words stay here');
}

// ---------- deleting one ----------
{
  const id = '20260801-000000-hhhhhh', other = '20260802-000000-iiiiii', file = path.join(dir, `${id}.json`);
  await one(id, 'delete me', 1); await one(other, 'keep me', 1); await S.archiveFolded(id, [{ role: 'user', content: 'older words' }]);
  const late = S.saveSession(chat(id, [{ role: 'user', content: 'still being written' }]));
  assert.equal(await S.deleteSession(id), true); await late;
  assert.equal(fs.existsSync(file), false); assert.equal(fs.existsSync(path.join(dir, `${id}.folded.jsonl`)), false, 'the older turns too');
  // What was still at work on it (a summary, a last answer) doesn't bring it back.
  await S.saveSession(chat(id, [{ role: 'user', content: 'back again' }])); await S.archiveFolded(id, [{ role: 'user', content: 'back again' }]);
  assert.equal(fs.readdirSync(dir).some((n) => n.includes(id)), false);
  for (const bad of ['../memory', '', null, `${other}/../x`]) assert.equal(await S.deleteSession(/** @type {any} */ (bad)), false);
  assert.ok(fs.existsSync(path.join(dir, `${other}.json`)));
}
console.log('phone chats ok');
