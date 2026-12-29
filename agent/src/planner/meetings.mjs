// @ts-check
// Alerts before a meeting: reads what's coming up in the calendar (native/macos/hands/calendar.swift, "soon"), and decides
// what to say, when, and what the card shows (ui/overlay/meeting-card.js). No AI is involved: the words are made here.
// What an event says is someone else's text: it's shown and read out, never followed.

export const LEADS = [5, 10, 15, 30]; // minutes before the start
/** @param {unknown} n */
export const leadOf = (n) => (LEADS.includes(Number(n)) ? Number(n) : 10);
const MIN = 60_000;
const LATE = 10 * MIN;    // this long after the start it's still worth telling
const AWAY = 120;         // seconds without mouse or keyboard
const FRESH = 20_000;     // older than this, the calendar is read again before speaking
const LOOK = MIN, WATCH = 15_000; // how often it looks: usually, and while someone who was away may come back

/** @typedef {{ id: string, title: string, start: number, end: number, allDay: boolean, people: number, place?: string, links?: string[], cancelled?: boolean, declined?: boolean, free?: boolean }} CalendarEvent  times in seconds, as the helper gives them */
/** @typedef {{ access: boolean, idle: number, mic: boolean | null, events: CalendarEvent[] }} Soon */
/** @typedef {{ id: string, title: string, when: string, place: string, join: boolean }} CardItem */
/** @typedef {{ id: string, key: string, event: CalendarEvent, start: number, link: string | null, shown: boolean, say: boolean, away: boolean }} Told */

/** Plain, short text on one line. @param {unknown} s @param {number} [max] */
const line = (s, max = 80) => {
  const t = String(s ?? '').replace(/\bhttps?:\/\/\S+/gi, ' ').replace(/[\p{C}\s]+/gu, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};
/** Without the marks that the reply bubble reads as moods or bold text. @param {unknown} s */
const spoken = (s) => line(String(s ?? '').replace(/https?:\/\/\S+/gi, ' ').replace(/[[\]<>{}*_`#|\\"“”]/g, ' '));

/** What Jarvis says about these events, by when they start. @param {Pick<CalendarEvent, 'title' | 'start' | 'people'>[]} events @param {number} now */
export function sentence(events, now) {
  /** @type {Map<number, typeof events>} */
  const at = new Map();
  for (const e of events) at.set(e.start, [...(at.get(e.start) ?? []), e]);
  return [...at].sort(([a], [b]) => a - b).map(([start, group]) => {
    const n = Math.round((start * 1000 - now) / MIN), many = group.length > 1, mins = `${Math.abs(n)} minute${Math.abs(n) === 1 ? '' : 's'}`;
    const names = group.map((e) => (spoken(e.title) ? `“${spoken(e.title)}”` : e.people ? 'a meeting' : 'something in your calendar'));
    const who = many ? (names.length === 2 ? `${names.join(' and ')} both` : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`)
      : !spoken(group[0].title) ? (group[0].people ? 'Your next meeting' : 'Something in your calendar') : group[0].people ? `Your meeting ${names[0]}` : names[0];
    const does = n > 0 ? `${many ? 'start' : 'starts'} in ${mins}` : n < 0 ? `started ${mins} ago` : `${many ? 'are' : 'is'} starting now`;
    const said = `${who} ${does}.`;
    return said[0].toUpperCase() + said.slice(1);
  }).join(' ');
}

// The services whose links get a Join button, and which of their pages are a meeting.
/** @type {[RegExp, RegExp][]} */
const SERVICES = [
  [/^([a-z0-9-]+\.)*zoom\.us$/, /^\/(j|my|w|s)\/./],
  [/^meet\.google\.com$/, /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/],
  [/^teams\.(microsoft|live)\.com$/, /^\/(l\/meetup-join|meet)\/./],
  [/^[a-z0-9-]+\.webex\.com$/, /^\/(meet|join)\/.|\/j\.php$/],
];
/** The first link that is a meeting, or null. @param {unknown[]} links */
export function meetingLink(links) {
  for (const l of links) {
    let u;
    try { u = new URL(String(l)); } catch { continue; }
    if (u.protocol === 'https:' && !u.username && !u.password && !u.port && SERVICES.some(([host, page]) => host.test(u.hostname) && page.test(u.pathname))) return String(l);
  }
  return null;
}

/** What to tell about. The same event in two calendars is one, with the link that either of them has. @param {CalendarEvent[]} events */
function wanted(events) {
  /** @type {Map<string, { key: string, event: CalendarEvent, link: string | null }>} */
  const found = new Map();
  for (const event of events) {
    if (event.allDay || event.cancelled || event.declined || event.free) continue;
    const key = `${event.start}|${line(event.title, 500).toLowerCase()}`, link = meetingLink(event.links ?? []), had = found.get(key);
    if (had) had.link ??= link; else found.set(key, { key, event, link });
  }
  return [...found.values()];
}

/**
 * The alerts themselves. look: reads the calendar and shows what's due. speak (every second): says it once it's quiet.
 * quiet: nothing is going on, so Jarvis may speak. inCall: a Live call is open. card: what the card shows, no items: nothing.
 * @param {{ read: (from: number, to: number) => Promise<Soon>, on: () => boolean, lead: () => number, quiet: () => boolean, inCall: () => boolean,
 *   say: (text: string) => void, card: (c: { items: CardItem[] }) => void, now?: () => number }} o
 */
export function createMeetings({ read, on, lead, quiet, inCall, say, card, now = Date.now }) {
  /** @type {Map<string, Told>} */
  const told = new Map();
  let n = 0, sent = '', lookedAt = 0, next = Infinity, may = true, here = true;
  /** @type {Promise<void> | null} */
  let looking = null;
  const list = () => [...told.values()].sort((a, b) => a.start - b.start);

  function draw() {
    const items = list().filter((t) => t.shown).map((t) => ({
      id: t.id, title: line(t.event.title, 120) || (t.event.people ? 'Meeting' : 'Event'), place: line(t.event.place), join: !!t.link,
      when: new Date(t.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    }));
    const sig = JSON.stringify(items);
    if (sig === (sent || '[]')) return;
    sent = sig; card({ items });
  }
  const hush = (/** @type {Told} */ t) => { t.shown = false; t.say = false; t.away = false; };
  /** What is too late to tell is forgotten: by then the calendar isn't asked about it any more. */
  function expire() {
    for (const t of list()) if (now() >= t.start + LATE) told.delete(t.key);
    draw();
  }

  async function lookNow() {
    if (!on()) { for (const t of told.values()) hush(t); draw(); return; }
    const at = now(), ahead = lead() * MIN;
    /** @type {Soon} */
    let r;
    // Private mode, or no answer: nothing is told, and it looks again later.
    try { r = await read(at - LATE, at + ahead + 2 * MIN); } catch { expire(); return; }
    if (!on()) return;
    may = r.access !== false; lookedAt = now();
    here = !(r.idle >= AWAY);
    const events = wanted(r.events ?? []), call = r.mic === true || inCall();
    next = Infinity;
    // Moved, cancelled or declined since.
    if (may) for (const t of told.values()) if (!events.some((e) => e.key === t.key)) told.delete(t.key);
    for (const { key, event, link } of events) {
      const start = event.start * 1000, left = start - lookedAt;
      if (left <= -LATE) continue;
      const was = told.get(key);
      if (was) { was.link ??= was.shown ? link : null; continue; }
      if (left > ahead) { next = Math.min(next, start - ahead); continue; }
      told.set(key, { id: `m${++n}`, key, event, start, link, shown: true, say: !call, away: !call && !here });
    }
    for (const t of told.values()) {
      if (call) { t.say = false; t.away = false; }
      else if (t.away && here && !t.say) { t.away = false; t.say = true; } // back at the computer: once more
    }
    expire();
  }
  const look = () => (looking ??= lookNow().finally(() => { looking = null; }));

  return {
    look,
    async speak() {
      expire();
      if (!on() || !told.size || !list().some((t) => t.say) || !quiet()) return;
      // It waited for a quiet moment: the meeting may have moved, or a call begun.
      if (now() - lookedAt > FRESH) { await look(); if (now() - lookedAt > FRESH) return; }
      const due = list().filter((t) => t.say);
      if (!due.length || !quiet()) return;
      for (const t of due) { t.say = false; if (here) t.away = false; }
      say(sentence(due.map((t) => t.event), now()));
    },
    /** The link behind a Join button that shows now. @param {unknown} id */
    link: (id) => list().find((t) => t.shown && t.id === id)?.link ?? null,
    dismiss() { for (const t of told.values()) hush(t); draw(); },
    /** How long until the next look, in ms. */
    wait: () => Math.max(1000, Math.min(list().some((t) => t.away) ? WATCH : LOOK, next - now())),
    /** false: macOS doesn't let Jarvis read the calendar. */
    access: () => may,
  };
}
