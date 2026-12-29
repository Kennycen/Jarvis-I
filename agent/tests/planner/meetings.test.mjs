// Meeting alerts: every row of the design's table, what counts as a meeting, the words, and which links get a Join button.
// The calendar, the clock and the voice are stand-ins. Run: npm test -- planner/meetings
import assert from 'node:assert/strict';
import { LEADS, createMeetings, leadOf, meetingLink, sentence } from '../../src/planner/meetings.mjs';

const MIN = 60_000, NINE = new Date(2026, 11, 29, 9, 0).getTime();
const ev = (title, mins, o = {}) => ({ id: title, title, start: (NINE + mins * MIN) / 1000, end: (NINE + (mins + 30) * MIN) / 1000, allDay: false, people: 2, links: [], cancelled: false, declined: false, free: false, ...o });

function desk({ events = [], lead = 10 } = {}) {
  const w = { t: NINE, events, lead, on: true, idle: 0, mic: false, quiet: true, call: false, access: true, fail: null, said: [], cards: [], reads: 0 };
  w.m = createMeetings({
    read: async (from, to) => { w.reads++; if (w.fail) throw new Error(w.fail); return { ok: true, access: w.access, idle: w.idle, mic: w.mic, events: w.access ? w.events.filter((e) => e.end * 1000 > from && e.start * 1000 < to) : [] }; },
    on: () => w.on, lead: () => w.lead, quiet: () => w.quiet, inCall: () => w.call, say: (text) => w.said.push(text), card: (c) => w.cards.push(c), now: () => w.t,
  });
  w.at = async (mins) => { w.t = NINE + mins * MIN; await w.m.look(); await w.m.speak(); };
  w.titles = () => (w.cards.at(-1)?.items ?? []).map((i) => i.title);
  return w;
}

assert.deepEqual(LEADS, [5, 10, 15, 30]); assert.equal(leadOf(15), 15); assert.equal(leadOf(7), 10); assert.equal(leadOf(undefined), 10);

{ // At the computer: once, ten minutes before, with the card.
  const w = desk({ events: [ev('Design review', 20, { place: 'Room 2', links: ['https://zoom.us/j/1'] })] });
  await w.at(0); await w.at(9); assert.deepEqual(w.said, []); assert.equal(w.cards.length, 0);
  assert.equal(w.m.wait(), MIN, 'looks again just when it is due'); await w.at(10);
  assert.deepEqual(w.said, ['Your meeting “Design review” starts in 10 minutes.']);
  const [i] = w.cards.at(-1).items; assert.equal(i.title, 'Design review'); assert.equal(i.place, 'Room 2'); assert.equal(i.join, true); assert.match(i.when, /9[:.]20/);
  assert.ok(!JSON.stringify(w.cards).includes('zoom.us'), 'the screen gets no link');
  await w.at(11); await w.at(19); await w.at(21); assert.equal(w.said.length, 1);
  await w.at(31); assert.deepEqual(w.titles(), [], 'the card goes ten minutes after the start');
}
{ // Away: told, and once more when they're back.
  const w = desk({ events: [ev('Standup', 10)] }); w.idle = 600;
  await w.at(0); assert.equal(w.said.length, 1); assert.ok(w.m.wait() <= 15_000, 'watches for them');
  await w.at(5); assert.equal(w.said.length, 1); w.idle = 3;
  await w.at(13); assert.deepEqual(w.said.slice(1), ['Your meeting “Standup” started 3 minutes ago.']);
  await w.at(14); assert.equal(w.said.length, 2);
  const late = desk({ events: [ev('Standup', 10)] }); late.idle = 600; await late.at(0); late.idle = 0; await late.at(21); assert.equal(late.said.length, 1, 'too late to be told again');
  const gone = desk({ events: [ev('Standup', 10)] }); gone.idle = 600; await gone.at(0); gone.m.dismiss(); gone.idle = 0; await gone.at(3); assert.equal(gone.said.length, 1, 'put away is put away');
}
{ // Back before it was said at all: once is enough.
  const w = desk({ events: [ev('Standup', 10)] }); w.idle = 600; w.quiet = false; await w.at(0); w.idle = 0; w.quiet = true;
  await w.at(1); await w.at(2); await w.at(3); assert.equal(w.said.length, 1);
}
{ // Jarvis is listening or answering: the card at once, the words when it's quiet, with the time as it is then.
  const w = desk({ events: [ev('Standup', 10)] }); w.quiet = false;
  await w.at(0); assert.deepEqual(w.said, []); assert.deepEqual(w.titles(), ['Standup']);
  w.t += 2 * MIN; w.quiet = true; await w.m.speak(); assert.deepEqual(w.said, ['Your meeting “Standup” starts in 8 minutes.']);
  // Cancelled while it waited: looked up again before speaking.
  const c = desk({ events: [ev('Standup', 10)] }); c.quiet = false; await c.at(0); c.events = []; c.t += 2 * MIN; c.quiet = true; await c.m.speak();
  assert.deepEqual(c.said, []); assert.deepEqual(c.titles(), []);
}
for (const busy of ['mic', 'call']) { // In a call: the card, no words, also not when it ends.
  const w = desk({ events: [ev('Standup', 10)] }); w[busy] = true;
  await w.at(0); assert.deepEqual(w.titles(), ['Standup'], busy); w[busy] = false; await w.at(2); assert.deepEqual(w.said, [], busy);
}
{ const w = desk({ events: [ev('Standup', 10)] }); w.mic = null; await w.at(0); assert.equal(w.said.length, 1, 'an older macOS that can’t say: told'); }
{ // Private mode, or a helper that fails: nothing, and no error.
  const w = desk({ events: [ev('Standup', 10)] }); w.fail = 'Private mode is on'; await w.at(0); assert.deepEqual([w.said, w.cards], [[], []]);
  w.fail = null; w.access = false; await w.at(1); assert.equal(w.m.access(), false); assert.deepEqual([w.said, w.cards], [[], []]);
  w.access = true; await w.at(2); assert.equal(w.m.access(), true); assert.equal(w.said.length, 1);
}
{ // Off: the calendar isn't even read, and a card that shows goes.
  const w = desk({ events: [ev('Standup', 10)] }); w.on = false; await w.at(0); assert.equal(w.reads, 0);
  w.on = true; await w.at(0); w.on = false; await w.at(1); assert.deepEqual(w.titles(), []);
}
{ // Two at once: one sentence. The same one in two calendars is one meeting, and keeps the link that one of them has.
  const w = desk({ events: [ev('Standup', 10), ev('Standup', 10, { id: 'x', links: ['https://meet.google.com/abc-defg-hij'] }), ev('Dentist', 10, { people: 0 })] });
  await w.at(0); assert.deepEqual(w.said, ['“Standup” and “Dentist” both start in 10 minutes.']); assert.deepEqual(w.titles(), ['Standup', 'Dentist']);
  assert.equal(w.cards.at(-1).items[0].join, true);
}
{ // Moved: the old card goes, and it's told again for the new time.
  const w = desk({ events: [ev('Standup', 10)] }); await w.at(0); w.events = [ev('Standup', 40)];
  await w.at(1); assert.deepEqual(w.titles(), []); await w.at(30); assert.equal(w.said.length, 2); assert.match(w.said[1], /starts in 10 minutes/);
}
{ // What counts.
  const no = [ev('a', 10, { cancelled: true }), ev('b', 10, { declined: true }), ev('c', 10, { free: true }), ev('d', 10, { allDay: true })];
  const w = desk({ events: no }); await w.at(0); assert.deepEqual([w.said, w.cards], [[], []]);
  const d = desk({ events: [ev('Dentist', 10, { people: 0 })] }); await d.at(0); assert.deepEqual(d.said, ['“Dentist” starts in 10 minutes.']);
  // The Mac slept through it: it started, it doesn't start.
  const z = desk({ events: [ev('Standup', 10)] }); await z.at(14); assert.deepEqual(z.said, ['Your meeting “Standup” started 4 minutes ago.']);
  const o = desk({ events: [ev('Standup', 10)] }); await o.at(25); assert.deepEqual(o.said, [], 'long under way: not a word');
  // Put in the calendar five minutes before.
  const n = desk(); await n.at(0); n.events = [ev('Quick call', 6)]; await n.at(1); assert.match(n.said[0], /starts in 5 minutes/);
}

// The words: a title is someone else's text.
const now = NINE, one = (title, mins = 10, o = {}) => sentence([ev(title, mins, o)], now);
assert.equal(one('[wave] **Hi**\n<b>all</b> https://x.example/a'), 'Your meeting “wave Hi b all /b” starts in 10 minutes.');
assert.ok(one('x'.repeat(500)).length < 130); assert.equal(one('  '), 'Your next meeting starts in 10 minutes.'); assert.equal(one('', 10, { people: 0 }), 'Something in your calendar starts in 10 minutes.');
assert.match(one('A', 1), /in 1 minute\.$/); assert.match(one('A', 0), /is starting now\.$/); assert.match(one('A', -1), /started 1 minute ago\.$/);
assert.equal(sentence([ev('A', 5), ev('B', 5), ev('C', 5), ev('D', 5)], now), '“A”, “B” and 2 more start in 5 minutes.');
assert.equal(sentence([ev('A', 5), ev('B', 10)], now), 'Your meeting “A” starts in 5 minutes. Your meeting “B” starts in 10 minutes.');

// Join: only the four services, by https, and only a page that is a meeting.
for (const ok of ['https://zoom.us/j/123?pwd=x', 'https://us02web.zoom.us/j/123', 'https://acme.zoom.us/my/kenny', 'https://meet.google.com/abc-defg-hij', 'https://teams.microsoft.com/l/meetup-join/19%3ameeting', 'https://teams.microsoft.com/meet/123?p=a', 'https://teams.live.com/meet/123', 'https://acme.webex.com/meet/kenny', 'https://acme.webex.com/acme/j.php?MTID=m1'])
  assert.equal(meetingLink(['https://example.com/agenda', ok]), ok);
for (const no of ['http://zoom.us/j/1', 'https://zoom.us.example.com/j/1', 'https://zoom.us@example.com/j/1', 'https://a:b@zoom.us/j/1', 'https://notzoom.us/j/1', 'https://zoom.us/', 'https://zoom.us/signin?next=https://x', 'https://zoom.us:8443/j/1', 'https://meet.google.com/', 'https://meet.google.com/landing', 'https://example.com/?u=https://zoom.us/j/1', 'javascript:alert(1)', 'x', null])
  assert.equal(meetingLink([no]), null, String(no));

{ // The buttons go by a number the screen got, and only for what shows.
  const w = desk({ events: [ev('Standup', 10, { links: ['https://zoom.us/j/1'] }), ev('Lunch', 10)] }); await w.at(0);
  const [a, b] = w.cards.at(-1).items; assert.equal(w.m.link(b.id), null); assert.equal(w.m.link('nope'), null);
  assert.equal(w.m.link(a.id), 'https://zoom.us/j/1'); w.m.dismiss(); assert.deepEqual(w.titles(), []); assert.equal(w.m.link(a.id), null);
}
{ // Two looks at the same time don't tell it twice.
  const w = desk({ events: [ev('Standup', 10)] }); await Promise.all([w.m.look(), w.m.look()]); await w.m.speak(); await w.m.speak(); assert.equal(w.said.length, 1);
}
console.log('meetings tests: passed');
