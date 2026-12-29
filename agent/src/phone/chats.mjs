// @ts-check
// Past chats for the phone: a saved conversation as the user and Jarvis said it. What the app adds to a message for the
// AI, what tools were given and found, pictures, summaries and "Get to know me" stay on this computer.
import { EMOTES, EchoFilter, ThoughtFilter } from '../core/reply.mjs';
import { isSummary, loadSession, sessionIds } from '../memory/store.mjs';
import { CueFilter } from '../voice/speech.mjs';

/** @typedef {{ kind: 'you' | 'agent', id: string, text: string, final?: true }} Item
 *  @typedef {{ id: string, title: string, at: number, now?: boolean, items: Item[] }} Row  items: for finding it (findchats.mjs)
 *  words: how long the user's own words were, by the time stamp in front of them (sidekick.mjs, prompt); two messages in
 *  one second share a stamp.
 *  @typedef {{ id: string, lastActiveAt: number, messages: any[], kind?: string, words?: Record<string, number[]>, [k: string]: any }} Session */

const STAMP = /^\[([^\]\n]+)\] /m;
const TAGS = new RegExp(`\\[(?:${EMOTES.join('|')})\\]\\s*`, 'gi');
/** @param {any} c */
const plain = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((p) => p?.type === 'text').map((p) => p.text).join('\n') : '');

/** The user's own words in a saved message; '' for one the app wrote. @param {any} m @param {Record<string, number[]>} words */
function asked(m, words) {
  if (isSummary(m)) return '';
  const t = typeof m.content === 'string' ? m.content : String(m.content?.find((/** @type {any} */ p) => p?.type === 'text')?.text ?? '');
  const s = STAMP.exec(t);
  if (!s) return '';
  // What the app adds begins on a line of its own, with a bracket: only a length that ends right there is this message's.
  const rest = t.slice(s.index + s[0].length), n = [words[s[1]] ?? []].flat().find((k) => k === rest.length || /^\n[([]/.test(rest.slice(k, k + 2)));
  if (n !== undefined) return rest.slice(0, n).trim();
  // Saved before the length was kept.
  if (rest.startsWith('(')) return '';
  const cut = rest.search(/\n[([]/);
  return (cut < 0 ? rest : rest.slice(0, cut)).trim();
}
/** An answer without the marks that are for the voice and the orb. @param {string} t */
function shown(t) {
  const echo = new EchoFilter(), thought = new ThoughtFilter(), cue = new CueFilter();
  let s = echo.push(t) + echo.flush();
  s = (thought.push(s) + thought.flush()).replace(TAGS, '');
  return (cue.push(s) + cue.flush()).trim();
}

/** What was said in a conversation, oldest first. folded: the turns its summary replaced.
 *  @param {Session} s @param {any[]} [folded] @returns {Item[]} */
export function chatItems(s, folded = []) {
  /** @type {Item[]} */
  const out = [];
  let last = ''; // of the answer so far: what was said before a tool ran is a step, not the answer
  const answer = () => { if (last) out.push({ kind: 'agent', id: `${s.id}.${out.length}`, text: last, final: true }); last = ''; };
  for (const m of [...folded, ...s.messages]) {
    if (m.role === 'user') {
      answer();
      const text = asked(m, s.words ?? {});
      if (text) out.push({ kind: 'you', id: `${s.id}.${out.length}`, text });
    } else if (m.role === 'assistant') last = shown(plain(m.content)) || last;
  }
  answer();
  return out;
}

/** @param {Item[]} items */
const titleOf = (items) => (items.find((i) => i.kind === 'you') ?? items[0]).text.replace(/\s+/g, ' ').slice(0, 90);
/** @param {Session} s @param {any[]} folded */
function whole(s, folded) {
  if (s.kind === 'intro') return null;
  const items = chatItems(s, folded);
  return items.length ? { id: s.id, title: titleOf(items), at: s.lastActiveAt, items } : null;
}

/** One chat, or null. @param {string | null | undefined} id */
export async function readChat(id) {
  const r = await loadSession(id);
  return r && whole(r.session, r.folded);
}
/** The one of now, which may not be saved yet, or null while nothing was said in it. @param {Session | null | undefined} s */
export async function chatOfNow(s) {
  return s ? whole(s, (await loadSession(s.id))?.folded ?? []) : null;
}
/** All of them, the one used last first. now: the conversation of now. @param {{ now?: Session | null }} [o] @returns {Promise<Row[]>} */
export async function listChats({ now = null } = {}) {
  /** @type {Row[]} */
  const rows = [];
  const add = (/** @type {Awaited<ReturnType<typeof readChat>>} */ c, isNow = false) => {
    if (c) rows.push({ id: c.id, title: c.title, at: c.at, ...(isNow ? { now: true } : {}), items: c.items });
  };
  add(await chatOfNow(now), true);
  for (const id of await sessionIds()) if (id !== now?.id) add(await readChat(id));
  return rows.sort((a, b) => b.at - a.at);
}
