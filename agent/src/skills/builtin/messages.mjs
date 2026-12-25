// @ts-check
// send_message: sends a text message in Messages or WhatsApp on the Mac by working the app like a person would: search the
// name, open the chat, type, press Return. A message to the wrong person can't be taken back, so every step is read back
// from the window, the open chat must carry exactly the name asked for (before typing and again before sending), and
// whatever can't be told for certain stops it. Return is pressed at most once per call, and the helper compares the whole text
// box with the approved message right before it does.
// Telegram is left out of this tool (its website works like any other page): its Mac apps hardly tell macOS what they show, so there is no way to check who the open chat is with.
import { z } from 'zod';

/** @typedef {import('../builtin.mjs').SkillEnv} SkillEnv */
/** @typedef {[number, number, number, number]} Box  x, y, width, height on the screen */
/** @typedef {{ id: number, role: string, label?: string, value?: string, bounds: Box, focused?: boolean, offscreen?: boolean }} Control */
/** @typedef {{ window: { id: number, app: string, title?: string, bounds: Box }, controls: Control[] }} Ui  the hands helper's `ui` answer */
/** @typedef {{ text: string, bounds: Box }} Hit  a match of its `find-text` */
/** @typedef {{ app: string, title: string, ui: Ui }} Seen */

const APPS = /** @type {const} */ ({
  messages: { name: 'Messages', bundle: 'com.apple.MobileSMS' },
  whatsapp: { name: 'WhatsApp', bundle: 'net.whatsapp.WhatsApp' },
});
const HEADER = 90; // the open chat's name is in this strip at the top of the window, in points
const LONGEST = 80; // the helper cuts labels and values there
const MOST = 500; // characters in a message: the question shows all of it, and what can't be shown isn't sent
const ALL = 200; // the most matches of find-text
const GIVE_UP = 100_000; // no typing or sending after this long: whoever asked has stopped waiting by then

// ---------- comparing, with nothing from outside ----------

/** Characters nobody sees: WhatsApp puts direction marks before names. */
const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe0f\ufeff]/g;
/** @param {unknown} s */
const plain = (s) => String(s ?? '').normalize('NFKC').replace(INVISIBLE, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
/** The same name: capitals, spacing and invisible marks don't count, everything else does. @param {unknown} a @param {unknown} b */
export const same = (a, b) => plain(a) !== '' && plain(a) === plain(b);
/** A message as it will be sent: one line, because a line break would send the first half. @param {unknown} s */
export const oneLine = (s) => String(s ?? '').replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();
/** @param {string} s */
const letters = (s) => [...new Intl.Segmenter().segment(s)].length;
/** Whether a text box's value (cut at 80 by the helper) can be this message. The helper compares all of it before Return. @param {unknown} value @param {string} text */
export function showsText(value, text) {
  const v = plain(value), t = plain(text);
  return v !== '' && (v === t || (letters(String(value)) >= LONGEST && t.startsWith(v)));
}

/** @param {Box} b */
const midX = (b) => b[0] + b[2] / 2;
/** @param {Box} b */
const midY = (b) => b[1] + b[3] / 2;
/** @param {Box} b @param {Box} p  whether the middle of p is in b */
const holds = (b, p) => midX(p) >= b[0] && midX(p) <= b[0] + b[2] && midY(p) >= b[1] && midY(p) <= b[1] + b[3];
const SEARCHES = /search|such|recherch|buscar|busca|cerca|pesquis|zoek|sök|søk|søg|haku|szukaj|hledat|поиск|пошук|ara\b|بحث|חיפוש|搜|検索|검색/i;
/** @param {Control} c */
const isField = (c) => !c.offscreen && /^(text field|text area|search field)$/.test(c.role);
/** @param {Control} c */
const isSearch = (c) => c.role === 'search field' || SEARCHES.test(c.label ?? '');

/** The box the message goes in: the one text field at the bottom of the window. null: no chat is open, or it isn't clear
 *  which box it is. @param {Ui} ui @returns {Control | null} */
export function composerOf(ui) {
  const [, y, , h] = ui.window.bounds;
  const low = ui.controls.filter((c) => isField(c) && !isSearch(c) && midY(c.bounds) > y + h * 0.6).sort((a, b) => midY(b.bounds) - midY(a.bounds));
  return low[0] && !(low[1] && midY(low[0].bounds) - midY(low[1].bounds) < 30) ? low[0] : null;
}
/** The field that searches the chats (left of the open chat), not the one that searches inside it. @param {Ui} ui @returns {Control | null} */
export function searchFieldOf(ui) {
  const box = composerOf(ui), [x, , w] = ui.window.bounds;
  const edge = box ? box.bounds[0] : x + w / 2;
  return ui.controls.find((c) => isField(c) && isSearch(c) && midX(c.bounds) < edge) ?? null;
}
/** What the box holds that somebody typed ('' when it only shows its hint). @param {Control} box */
const draftIn = (box) => (same(box.value, box.label) ? '' : plain(box.value));

/** The chats in the list with exactly this name, one hit for each: a row reads "Ana Smith, see you, 10:32", and the name in
 *  it is found as well. @param {Hit[]} hits @param {string} name @returns {Hit[]} */
export function rowsNamed(hits, name) {
  /** @type {Hit[]} */
  const rows = [];
  for (const h of hits) {
    if (!same(h.text, name) && !same(h.text.split(/[,،、\n]/)[0], name)) continue;
    const at = rows.findIndex((r) => h.bounds[1] < r.bounds[1] + r.bounds[3] && r.bounds[1] < h.bounds[1] + h.bounds[3]);
    if (at < 0) rows.push(h);
    else if (h.bounds[2] * h.bounds[3] < rows[at].bounds[2] * rows[at].bounds[3]) rows[at] = h; // the name itself is the surer click
  }
  return rows;
}

// ---------- the question ----------

/** @param {string} s @param {number} n */
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** @param {any} args */
const where = (args) => APPS[/** @type {keyof typeof APPS} */ (args?.app)]?.name ?? 'a chat app';

/** The skill, with its own way of waiting so tests don't. @param {(ms: number) => Promise<void>} [nap] @returns {import('../builtin.mjs').Skill} */
export function createSendMessage(nap = (ms) => new Promise((r) => { setTimeout(r, ms); })) {
  // The last message Return was pressed for: asking for the same again is said in the question, whatever became of the first.
  let last = { key: '', at: 0 };
  /** @param {any} args */
  const keyOf = (args) => JSON.stringify([args?.app, plain(args?.to), oneLine(args?.message)]);

  /** @param {any} args @param {SkillEnv} env */
  async function send(args, env) {
    const { app, to, message, chat_open: chatOpen = false } = args;
    if (env.platform !== 'darwin') throw new Error("Sending messages isn't available on this computer yet, only on a Mac. Nothing was sent; tell the user.");
    const spec = APPS[/** @type {keyof typeof APPS} */ (app)], name = oneLine(to), text = oneLine(message), asked = { name, app: spec.name };
    if (!name || !text) throw new Error('The message or the name is empty, so nothing was sent.');
    const started = env.now();
    /** Stops here when they pressed Stop or gave up waiting. @param {string} state */
    const goOn = (state) => {
      if (env.signal?.aborted) throw new Error(`Stopped. ${state}`);
      if (env.now() - started > GIVE_UP) throw new Error(`That took too long, so I stopped. ${state} Tell the user exactly that.`);
    };
    const NOTHING = 'Nothing was typed. Nothing was sent.';
    const TYPED = `The message was typed but not sent: it may still be in the text box in ${spec.name}. Tell the user exactly that, and let them check and press Return themselves.`;

    // ---------- looking ----------
    /** @type {string} */
    let target = '';
    /** The chat app as it is now. It has to be the app in front, by its real identity: its name can be another one in
     *  another language, and another app's name can look like it. @param {string} state @returns {Promise<Seen>} */
    const see = async (state) => {
      const front = await env.hands('front');
      if (front?.bundle !== spec.bundle) throw new Error(`${spec.name} isn't in front any more, so I stopped. ${state}`);
      await env.look(target); // act takes its ids from this look, and stays on this window
      const ui = /** @type {Ui} */ (await env.hands('ui', `app:${target}`));
      if (!same(ui.window.app, front.app)) throw new Error(`I couldn't tell which window is ${spec.name}'s, so I stopped. ${state}`);
      return { app: front.app, title: String(front.title ?? ''), ui };
    };
    /** @param {Seen} s @param {string} words @returns {Promise<Hit[]>} */
    const find = async (s, words) => (await env.hands('find-text', `window:${s.ui.window.id}`, words, 'all')).matches ?? [];
    /** Whether the open chat is with exactly this person or group. @param {Seen} s */
    const isOpen = async (s) => {
      const box = composerOf(s.ui);
      if (!box) return false;
      // Messages names its window after the open chat. Any other name there means another chat, whatever else is on screen.
      if (app === 'messages' && s.title && !same(s.title, s.app)) return same(s.title, name);
      const top = s.ui.window.bounds[1];
      return (await find(s, name)).some((h) => same(h.text, name) && midY(h.bounds) >= top && midY(h.bounds) <= top + HEADER && midX(h.bounds) >= box.bounds[0] - 60);
    };
    /** What the list of chats shows for this name. @param {Seen} s */
    const listed = async (s) => {
      const box = composerOf(s.ui), search = searchFieldOf(s.ui), top = s.ui.window.bounds[1];
      const edge = box ? box.bounds[0] - 60 : Infinity;
      return (await find(s, name)).filter((h) => midX(h.bounds) < edge && !(search && holds(search.bounds, h.bounds)) && (box || midY(h.bounds) > top + HEADER / 2));
    };

    // ---------- opening the app ----------
    await env.open(spec.name);
    for (let i = 0; !target; i++) {
      const front = await env.hands('front').catch(() => null);
      if (front?.bundle === spec.bundle) target = front.app;
      else if (i >= 15) throw new Error(`${spec.name} didn't come to the front. ${NOTHING} Ask the user to open it and try again.`);
      else await nap(400);
    }
    await nap(500);
    let now = await see(NOTHING);

    // ---------- finding the chat ----------
    let searched = false;
    if (!chatOpen) {
      const search = searchFieldOf(now.ui);
      if (search) {
        goOn(NOTHING);
        await env.act(target, [{ do: 'fill', id: search.id, text: name }]);
        searched = true;
        await nap(1500); // the results come in one by one
        now = await see(NOTHING);
      }
      const hits = await listed(now), rows = rowsNamed(hits, name);
      if (hits.length >= ALL) throw new Error(`"${name}" is in too many places in ${spec.name} for me to tell which chat is meant. ${NOTHING} Ask the user to open the right chat themselves, then call this again with chat_open: true.`);
      if (rows.length > 1) throw new Error(`${spec.name} shows ${rows.length} entries called "${name}", so I can't tell which one is meant. ${NOTHING} Ask the user to open the right chat themselves, then call this again with chat_open: true.`);
      if (rows.length === 1) {
        goOn(NOTHING);
        await env.act(target, [{ do: 'click_text', text: rows[0].text }]);
        await nap(1000);
        now = await see(NOTHING);
      } else if (!(await isOpen(now))) {
        const like = [...new Set(hits.map((h) => oneLine(h.text.split(/[,،、\n]/)[0])).filter((n) => plain(n).includes(plain(name))))].slice(0, 5);
        if (like.length) throw new Error(`There's no chat called exactly "${name}" in ${spec.name}, but there is: ${like.map((n) => `"${cut(n, 40)}"`).join(', ')}. ${NOTHING} Ask the user which one they mean, then call this again with that full name.`);
        if (!search) throw new Error(`I can't find the list of chats or its search in ${spec.name}. ${NOTHING} The user may have to be signed in there first, or open the chat themselves; then call this again with chat_open: true.`);
        throw new Error(`There's no chat called "${name}" in ${spec.name}. ${NOTHING} Ask the user for the name exactly as ${spec.name} shows it. Someone they never wrote to there: they have to start that chat themselves.`);
      }
    }
    if (!(await isOpen(now))) throw new Error(`I can't tell for certain that the open chat in ${spec.name} is with "${name}" (it isn't open, or it has another name), so I stopped. ${NOTHING} Ask the user to open that chat themselves, then call this again with chat_open: true and the name exactly as shown at the top.`);

    // ---------- typing ----------
    let box = /** @type {Control} */ (composerOf(now.ui));
    const draft = draftIn(box);
    // One that fills the short text the helper gives could be another message with the same start: not ours to touch either.
    if (draft && !(same(box.value, text) && letters(String(box.value)) < LONGEST)) throw new Error(`There's an unfinished message in the text box of that chat, and I didn't touch it. ${NOTHING} Ask the user to send or delete it first.`);
    if (!draft) {
      goOn(NOTHING);
      try { await env.act(target, [{ do: 'fill', id: box.id, text }]); }
      catch (/** @type {any} */ err) { throw new Error(`The message couldn't be typed, and nothing was sent. Part of it may be in the text box in ${spec.name}; tell the user. What went wrong: ${err?.message ?? err}`); }
      await nap(300);
    }
    // The cursor goes in the box in a call of its own: it can stop to ask for the mouse, and the chat could change meanwhile.
    now = await see(TYPED);
    box = composerOf(now.ui) ?? box;
    if (!box.focused) {
      goOn(TYPED);
      await env.act(target, [{ do: 'focus', id: box.id }]).catch(() => {}); // whether it worked shows in the last look
    }

    // ---------- the last look, then Return, once ----------
    now = await see(TYPED);
    const ready = composerOf(now.ui);
    if (!ready || !(await isOpen(now))) throw new Error(`The open chat isn't certainly the one with "${name}" any more, so I stopped. ${TYPED}`);
    if (!showsText(ready.value, text)) throw new Error(`The text box doesn't show the message as it should be, so I stopped. ${TYPED}`);
    if (!ready.focused) throw new Error(`The cursor isn't in the text box, so I didn't press Return. ${TYPED}`);
    box = ready;
    // Found by what the box itself shows (the app may have changed quotes or dashes), above the box, in the open chat.
    const words = String(box.value).slice(0, 60).trim();
    /** @param {Seen} s @param {Control} b */
    const inChat = async (s, b) => (await find(s, words)).filter((h) => midY(h.bounds) < b.bounds[1] && midY(h.bounds) > s.ui.window.bounds[1] + HEADER / 2 && midX(h.bounds) >= b.bounds[0]).length;
    const earlier = await inChat(now, box);
    goOn(TYPED);
    let problem = '';
    // expect: the helper looks once more, at the whole box and the window's name, in the moment it presses the key.
    const expect = { text, ...(app === 'messages' && now.title && !same(now.title, now.app) ? { title: now.title } : {}) };
    try { await env.act(target, [{ do: 'key', key: 'return', expect }], { approved: 'send' }); }
    catch (/** @type {any} */ err) { problem = String(err?.message ?? err); } // it may have gone all the same: the window tells
    if (/nothing was pressed/.test(problem)) throw new Error(`What is in the text box, or which chat is open, isn't what they said yes to, so I didn't press Return. ${TYPED}`);
    last = { key: keyOf(args), at: Date.now() };

    // ---------- did it go? ----------
    let state = 'unknown';
    for (let i = 0; i < 6 && state !== 'sent'; i++) {
      await nap(700);
      const s = await see('').catch(() => null), b = s && composerOf(s.ui);
      if (!s || !b) continue;
      if (showsText(b.value, text)) state = 'waiting';
      else if (!draftIn(b)) state = await isOpen(s) && await inChat(s, b) > earlier ? 'sent' : 'gone';
      else state = 'unknown';
    }
    if (state === 'waiting') throw new Error(`I pressed Return, but the message is still in the box. ${TYPED}${problem ? ` What went wrong: ${problem}` : ''}`);
    if (searched) { // the list of chats goes back to showing them all; if that fails, nothing is lost
      const s = await see('').catch(() => null), field = s && searchFieldOf(s.ui);
      if (field?.value && same(field.value, name)) await env.act(target, [{ do: 'fill', id: field.id, text: '' }]).catch(() => {});
    }
    if (state === 'sent') return `Sent to ${asked.name} in ${asked.app}: it shows in the chat. Whether it was delivered or read isn't known.`;
    return `I pressed Return in the chat with ${name} in ${spec.name}, but I can't confirm it was sent: I don't see it in the chat${problem ? ` (${problem})` : ''}. Don't send it again. Tell the user exactly that, and ask them to look in ${spec.name}.`;
  }

  return {
    name: 'send_message',
    description: "Send a text message through Messages (iMessage, SMS) or WhatsApp on this Mac, to a person or group the user already has a chat with. Only when they clearly asked to send exactly this. to: the name as the app shows it, in full (\"Ana Smith\"); if you only know part of it, try that and it says which names there are. message: the exact text, as one line (line breaks become spaces), 500 characters at most; for a longer one, offer to shorten it. The app asks the user before sending, so don't ask in your reply. chat_open: true only after the user said they opened the right chat themselves. Only say it was sent when the result starts with \"Sent\"; otherwise tell them plainly what the result says, and never send it a second time by yourself. This tool knows only those two apps, but you can still message anywhere else (Instagram, Telegram, Messenger, Discord, LinkedIn, or when they say to use the browser): open its website, or its app if they have it, and do it there with act_in_app.",
    parameters: z.object({
      app: z.enum(['messages', 'whatsapp']),
      to: z.string().min(1).max(70),
      message: z.string().min(1).max(MOST),
      chat_open: z.boolean().optional(),
    }),
    risk: 'danger',
    timeoutMs: 300_000, // far beyond GIVE_UP, so it never sends after the caller was told it stopped
    question: (args) => {
      const again = last.key === keyOf(args) && Date.now() - last.at < 600_000;
      return `Send this to ${cut(oneLine(args?.to).replace(INVISIBLE, ''), 70)} in ${where(args)}${args?.chat_open ? ', in the chat that is open there now' : ''}${again ? ' again (it may already be there)' : ''}? “${oneLine(args?.message)}”`;
    },
    dryRun: (args) => `sent a message to ${cut(oneLine(args?.to), 40)} in ${where(args)}`,
    activity: (args) => [`Writing a message in ${where(args)}`, `Worked on a message in ${where(args)}`],
    execute: send,
  };
}

/** @type {import('../builtin.mjs').Skill} */
export const skill = createSendMessage();
