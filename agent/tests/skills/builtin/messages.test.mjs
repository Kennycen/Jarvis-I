// send_message: the right person or nobody, at most one send, and never "sent" without seeing it. With a stand-in chat app
// that answers like the hands helper (controls, find-text): no real app is opened, read or typed in. Run: npm test -- builtin/messages
import assert from 'node:assert/strict';
import { composerOf, createSendMessage, oneLine, rowsNamed, same, searchFieldOf, showsText, skill } from '../../../src/skills/builtin/messages.mjs';

// ---------- comparing names and text ----------
assert.ok(same('\u200eAna  Smith', 'ana smith')); assert.ok(!same('Ana', 'Ana Smith')); assert.ok(!same('José', 'Jose')); assert.ok(!same('', ''));
assert.equal(oneLine('  hi\nthere\t you \u202e'), 'hi there you');
assert.ok(showsText('hello', 'hello')); assert.ok(!showsText('hell', 'hello')); assert.ok(showsText('x'.repeat(80), 'x'.repeat(200))); assert.ok(!showsText('', 'hello'));
assert.ok(showsText('it’s “ok”', 'it\'s "ok"'), 'curly quotes are the app\'s doing');

const WIN = { id: 7, app: 'WhatsApp', title: '', bounds: [100, 50, 1000, 700] };
const ui = (controls) => ({ window: WIN, controls: controls.map((c, i) => ({ id: i + 1, label: '', ...c })) });
const BOX = { role: 'text area', label: 'Compose message', bounds: [480, 700, 520, 36] };
const SEARCH = { role: 'text field', label: 'Search', bounds: [120, 90, 260, 30] };
assert.equal(composerOf(ui([SEARCH, BOX])).label, 'Compose message');
assert.equal(composerOf(ui([SEARCH])), null, 'no chat open');
assert.equal(composerOf(ui([BOX, { ...BOX, bounds: [120, 702, 260, 30] }])), null, 'two boxes at the bottom: can\'t tell');
assert.equal(searchFieldOf(ui([BOX, SEARCH])).label, 'Search');
assert.equal(searchFieldOf(ui([BOX, { role: 'text field', label: 'Search', bounds: [700, 90, 200, 30] }])), null, 'searching inside the chat is something else');
{
  const hit = (text, y, h = 60) => ({ text, bounds: [110, y, 300, h] });
  assert.equal(rowsNamed([hit('Ana Smith, see you, 10:32', 200), { text: 'Ana Smith', bounds: [160, 210, 80, 16] }], 'Ana Smith').length, 1, 'a row and the name in it are one');
  assert.equal(rowsNamed([hit('Ana Smith, hi', 200), hit('Ana Smith, yo', 270)], 'Ana Smith').length, 2);
  assert.equal(rowsNamed([hit('Ana Smithson, hi', 200), hit('Bob, ask Ana Smith', 270)], 'Ana Smith').length, 0);
}

// ---------- a stand-in chat app ----------
function chatApp(o = {}) {
  const s = {
    app: 'WhatsApp', bundle: 'net.whatsapp.WhatsApp', titled: false, people: ['Ana Smith', 'Bob'], open: 'Bob', draft: '', search: '', hasSearch: true, posted: [], calls: [], sends: 0, focused: false,
    front: true, onClick: null, onType: null, onSend: 'post', installed: true, hits: null, ...o,
  };
  const [wx, wy, ww, wh] = WIN.bounds;
  const box = () => ({ role: 'text area', label: 'Compose message', bounds: [480, 700, 520, 36], ...(s.draft ? { value: s.draft.slice(0, 80) } : {}), ...(s.focused ? { focused: true } : {}) });
  const read = () => ({ window: { ...WIN, app: s.app }, controls: [...(s.hasSearch ? [{ ...SEARCH, ...(s.search ? { value: s.search } : {}) }] : []), ...(s.open ? [box()] : [])].map((c, i) => ({ id: i + 1, ...c })), texts: [] });
  const shown = () => s.people.filter((p) => p.toLowerCase().includes(s.search.toLowerCase()));
  const find = (q, every) => {
    const all = [
      ...(s.mentions ?? []),
      ...(s.open ? [{ text: s.open, bounds: [520, wy + 20, 90, 18] }] : []),
      ...(s.search ? [{ text: s.search, bounds: SEARCH.bounds }] : []),
      ...shown().map((p, i) => ({ text: `${p}, last words, 10:32`, bounds: [wx + 10, 180 + i * 70, 340, 64] })),
      ...s.posted.map((m, i) => ({ text: `Your message, ${m}, 10:33`, bounds: [700, 300 + i * 40, 250, 30] })),
      ...(s.draft ? [{ text: s.draft, bounds: [480, 700, 520, 36] }] : []),
    ];
    // As the helper: the exact ones first, then the smaller ones, 8 at most unless all are asked for; texts cut at 80.
    const rank = (m) => [m.text.toLowerCase() === q.toLowerCase() ? 0 : 1, m.bounds[2] * m.bounds[3]];
    return { ok: true, matches: all.filter((m) => m.text.toLowerCase().includes(q.toLowerCase())).sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1]).slice(0, every === 'all' ? 200 : 8).map((m) => ({ ...m, text: m.text.slice(0, 80) })) };
  };
  assert.ok(ww && wh);
  let now = 0;
  const env = {
    platform: 'darwin', userName: 'Sam', now: () => (now += 100), signal: undefined,
    open: async (t) => { s.calls.push(['open', t]); if (!s.installed) throw new Error(`There's no app called "${t}" on this Mac.`); return `Opened ${t}.`; },
    look: async () => 'read',
    hands: async (what, target, q, every) => {
      if (what === 'front') return s.front ? { app: s.app, bundle: s.bundle, title: s.titled ? s.open || s.app : s.app } : { app: 'Finder', bundle: 'com.apple.finder' };
      if (what === 'ui') return read();
      if (what === 'find-text') return find(q, every);
      throw new Error(`not expected: ${what} ${target}`);
    },
    act: async (target, steps, opts = {}) => {
      s.calls.push(['act', target, steps, opts]);
      for (const st of steps) {
        const c = st.id != null ? read().controls[st.id - 1] : null;
        if (st.do === 'fill' && c?.label === 'Search') s.search = st.text;
        else if (st.do === 'fill') { s.draft = st.text; s.focused = true; s.onType?.(s); }
        else if (st.do === 'focus') s.focused = !s.noFocus;
        else if (st.do === 'click_text') { const p = s.people.find((n) => st.text.startsWith(n)); s.open = p ?? s.open; s.onClick?.(s); }
        else if (st.do === 'key' && st.key === 'return') {
          assert.equal(opts.approved, 'send', 'the yes goes with the call that sends');
          s.onReturn?.(s);
          // The helper compares the whole box and the window's name right before it presses the key.
          if (st.expect.text !== s.draft || (st.expect.title ?? s.open) !== s.open) throw new Error("Step 1: what's in the text box or which chat is open isn't what the user said yes to, so nothing was pressed.");
          s.sends++;
          if (s.onSend === 'throw') { s.posted.push(s.draft); s.draft = ''; throw new Error('hands helper failed'); }
          if (s.onSend === 'post') s.posted.push(s.draft);
          if (s.onSend !== 'nothing') s.draft = '';
        } else throw new Error(`not expected: ${JSON.stringify(st)}`);
      }
      return 'ok';
    },
  };
  return { s, env };
}
const tool = createSendMessage(async () => {});
const ANA = { app: 'whatsapp', to: 'Ana Smith', message: 'See you at 8' };
const send = (o, args = ANA) => { const a = chatApp(o); return tool.execute(tool.parameters.parse(args), a.env).then((said) => ({ said, s: a.s }), (err) => ({ err, s: a.s })); };
const approvals = (s) => s.calls.filter((c) => c[0] === 'act' && c[3].approved);
const typed = (s) => s.calls.some((c) => c[0] === 'act' && c[2].some((x) => x.do === 'fill' && x.text === ANA.message));

{ // Found through the search, opened, typed, sent once.
  const { said, s, err } = await send();
  assert.ok(!err, err?.message); assert.match(said, /^Sent to Ana Smith in WhatsApp/); assert.deepEqual(s.posted, ['See you at 8']); assert.equal(s.sends, 1);
  assert.equal(approvals(s).length, 1, 'only the call that sends carries the yes'); assert.equal(s.search, '', 'the search is cleared again');
}
{ // Messages: the window is named after the open chat.
  const { said, s } = await send({ app: 'Nachrichten', bundle: 'com.apple.MobileSMS', titled: true }, { ...ANA, app: 'messages' });
  assert.match(said, /^Sent to Ana Smith in Messages/); assert.equal(s.calls[0][1], 'Messages'); assert.equal(s.calls.find((c) => c[0] === 'act')[1], 'Nachrichten', 'by the name it has on this Mac');
}
{ // Messages says another chat is open than the header seems to: stop.
  const { err, s } = await send({ bundle: 'com.apple.MobileSMS', titled: true, onClick: (x) => { x.open = 'Ana Smith & Bob'; } }, { ...ANA, app: 'messages' });
  assert.match(err.message, /Nothing was sent/); assert.equal(s.sends, 0); assert.ok(!typed(s));
}
{ // Two people of that name.
  const { err, s } = await send({ people: ['Ana Smith', 'Ana Smith', 'Bob'] });
  assert.match(err.message, /2 .*"Ana Smith"/); assert.match(err.message, /chat_open/); assert.equal(s.sends, 0); assert.ok(!typed(s));
}
{ // They opened the right one themselves.
  const { said, s } = await send({ people: ['Ana Smith', 'Ana Smith'], open: 'Ana Smith' }, { ...ANA, chat_open: true });
  assert.match(said, /^Sent/); assert.ok(!s.calls.some((c) => c[0] === 'act' && c[2][0].do === 'click_text'));
  const other = await send({ open: 'Bob' }, { ...ANA, chat_open: true });
  assert.match(other.err.message, /isn't open|can't tell/); assert.equal(other.s.sends, 0);
}
{ // Only names like it: which ones, and nothing is typed.
  const { err, s } = await send({ people: ['Ana Smithson', 'Ana Smith Work'] });
  assert.match(err.message, /Ana Smithson/); assert.match(err.message, /Ana Smith Work/); assert.equal(s.sends, 0); assert.ok(!typed(s));
}
{ const { err, s } = await send({ people: ['Bob'] }); assert.match(err.message, /no chat called "Ana Smith"/i); assert.equal(s.sends, 0); }
{ // The click opened somebody else.
  const { err, s } = await send({ onClick: (x) => { x.open = 'Bob'; } });
  assert.match(err.message, /Nothing was typed/); assert.equal(s.sends, 0); assert.ok(!typed(s));
}
{ // The chat changed after typing, before sending.
  const { err, s } = await send({ onType: (x) => { x.open = 'Bob'; } });
  assert.match(err.message, /typed but not sent/i); assert.equal(s.sends, 0);
}
{ // The field took something else.
  const { err, s } = await send({ onType: (x) => { x.draft = 'See yo'; } });
  assert.match(err.message, /typed but not sent/i); assert.equal(s.sends, 0);
}
{ // A message they were writing themselves stays.
  const { err, s } = await send({ people: ['Ana Smith'], draft: 'my own words' });
  assert.match(err.message, /unfinished message/); assert.equal(s.draft, 'my own words'); assert.equal(s.sends, 0);
}
{ // The box holds something that starts the same: it is never taken for the message, however long the same part is.
  const start = 'Hi Ana, about tonight: we meet at eight at the station, near the big clock, and please bring ';
  const { err, s } = await send({ people: ['Ana Smith'], draft: `${start}the 500 euros` }, { ...ANA, message: `${start}only yourself` });
  assert.match(err.message, /unfinished message/); assert.equal(s.sends, 0);
  // What was typed lost its end, too far on for the window's short text to show it: the last check, on all of it, stops it.
  const lost = await send({ onType: (x) => { x.draft = x.draft.slice(0, 85); } }, { ...ANA, message: `${start}only yourself` });
  assert.match(lost.err.message, /typed but not sent/i); assert.deepEqual(lost.s.posted, []);
  const whole = await send({}, { ...ANA, message: `${start}only yourself` }); assert.match(whole.said, /^Sent/); assert.deepEqual(whole.s.posted, [`${start}only yourself`]);
}
{ // They click another chat at the very last moment.
  const { err, s } = await send({ app: 'Nachrichten', bundle: 'com.apple.MobileSMS', titled: true, onReturn: (x) => { x.open = 'Bob'; x.draft = 'half a thought'; } }, { ...ANA, app: 'messages' });
  assert.match(err?.message ?? '', /not sent|isn't what/); assert.deepEqual(s.posted, []);
}
{ // Many bubbles that mention the name don't hide that there are two people called that.
  const mentions = Array.from({ length: 9 }, (_, i) => ({ text: `ask Ana Smith ${i}`, bounds: [700, 200 + i * 30, 90, 16] }));
  const { err, s } = await send({ people: ['Ana Smith', 'Ana Smith', 'Bob'], mentions }); assert.match(err.message, /2 .*"Ana Smith"/); assert.equal(s.sends, 0);
}
{ // The cursor: put in the box first when it isn't there, and no Return without it.
  const a = await send({ onType: (x) => { x.focused = false; } }); assert.match(a.said, /^Sent/);
  const b = await send({ onType: (x) => { x.focused = false; }, noFocus: true }); assert.match(b.err.message, /typed but not sent/); assert.equal(b.s.sends, 0);
}
{ // Return did nothing: said plainly, not pressed again.
  const { err, s } = await send({ onSend: 'nothing' });
  assert.match(err.message, /typed but not sent/i); assert.equal(s.sends, 1);
}
{ // The box is empty but the message isn't there: not "sent".
  const { said, s } = await send({ onSend: 'vanish' });
  assert.ok(!/^Sent/.test(said)); assert.match(said, /can't confirm/); assert.match(said, /Don't send it again/); assert.equal(s.sends, 1);
}
{ // The helper failed on the way back: what the window shows decides.
  const { said, s } = await send({ onSend: 'throw' });
  assert.match(said, /^Sent/); assert.equal(s.sends, 1);
}
{ const { err, s } = await send({ installed: false }); assert.match(err.message, /no app called/); assert.equal(s.sends, 0); }
{ const { err, s } = await send({ front: false }); assert.match(err.message, /front/); assert.equal(s.sends, 0); }
{ const { err, s } = await send({ people: [], open: '', hasSearch: false }); assert.match(err.message, /signed in|search/i); assert.equal(s.sends, 0); }
{ // Stopped while it was typing.
  const a = chatApp(), ctl = new AbortController(); a.env.signal = ctl.signal; a.s.onType = () => ctl.abort();
  await assert.rejects(tool.execute(ANA, a.env), /typed but not sent/i); assert.equal(a.s.sends, 0);
}
{ // Too slow: it never sends after the call has been given up.
  const a = chatApp(); let t = 0; a.env.now = () => (t += 60_000);
  await assert.rejects(tool.execute(ANA, a.env), /too long/); assert.equal(a.s.sends, 0);
}

// ---------- the question, risk, texts ----------
assert.equal(skill.risk, 'danger');
const q = createSendMessage(async () => {}).question;
assert.equal(q(ANA), 'Send this to Ana Smith in WhatsApp? “See you at 8”');
// The whole message is in the question: what can't be shown can't be sent.
const long = 'word '.repeat(99); assert.ok(q({ ...ANA, message: long }).includes(long.trim()));
assert.equal(skill.parameters.safeParse({ ...ANA, message: 'x'.repeat(501) }).success, false);
assert.match(q({ ...ANA, chat_open: true }), /^Send this to Ana Smith in WhatsApp, in the chat that is open there now\?/);
assert.equal(q({ ...ANA, message: 'a\nb' }), 'Send this to Ana Smith in WhatsApp? “a b”', 'exactly what will be sent');
{ // Asked for again: the question says it may be there already.
  const t = createSendMessage(async () => {}), a = chatApp();
  await t.execute(ANA, a.env); assert.match(t.question(ANA), /again/); assert.ok(!/again/.test(t.question({ ...ANA, message: 'Other' })));
}
assert.equal(skill.parameters.safeParse({ ...ANA, app: 'telegram' }).success, false);
assert.match(skill.description, /Telegram/);
// What this tool can't do, Jarvis still can: a call refused Instagram three times because this said other chat apps can't be used.
assert.doesNotMatch(skill.description, /can't be used here|say so/i);
assert.match(skill.description, /Instagram.*open.*act_in_app/, 'the way to every other chat');
assert.ok(!skill.dryRun(ANA).includes('See you')); assert.equal(skill.activity(ANA).length, 2);
await assert.rejects(tool.execute({ ...ANA, message: ' \n ' }, chatApp().env), /empty/);
{ const a = chatApp(); a.env.platform = 'win32'; await assert.rejects(tool.execute(ANA, a.env), /isn't available on this computer yet/); assert.equal(a.s.calls.length, 0); }
console.log('send message ok');
