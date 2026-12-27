// @ts-check
// What Gemini is sent, put right. The library gives Gemini a tool's picture as the words "[image image/png]", so it never saw
// a screenshot; here the picture follows in a message of its own, as the library does it for other AIs. It also gave
// Gemini's thoughts back as things it had said. (Live calls send their pictures themselves: livebrain.mjs.)

const NEXT = '(The picture is in the next message.)';
const OLDER = '(An older picture, no longer shown. Look again if you need it.)';
/** How many pictures from tools go along, the newest ones; the chat keeps as many (fitContext). */
const KEEP = 3;
const isPicture = (/** @type {any} */ p) => p?.type === 'image';

/** The messages as Gemini needs them. The ones passed in stay as they are. @param {any[]} messages @returns {any[]} */
export function forGemini(messages) {
  /** @type {Map<string, string>} */
  const names = new Map();
  const count = (/** @type {any} */ m) => (m.role === 'tool' && Array.isArray(m.content) ? m.content.reduce((/** @type {number} */ n, /** @type {any} */ r) => n + (Array.isArray(r.content) ? r.content.filter(isPicture).length : 0), 0) : 0);
  let older = messages.reduce((n, m) => n + count(m), 0) - KEEP; // this many, from the start, stay behind
  return messages.flatMap((m) => {
    if (!Array.isArray(m.content)) return [m];
    if (m.role === 'assistant') {
      for (const p of m.content) if (p.type === 'tool_call') names.set(p.id, p.name);
      const said = m.content.filter((/** @type {any} */ p) => p.type !== 'thinking');
      if (said.length === m.content.length) return [m];
      return said.length ? [{ ...m, content: said }] : []; // Google refuses a message with nothing in it
    }
    if (m.role !== 'tool') return [m];
    /** @type {any[]} */
    const pictures = [];
    const content = m.content.map((/** @type {any} */ r) => {
      if (!Array.isArray(r.content) || !r.content.some(isPicture)) return r;
      const shown = r.content.filter(isPicture).filter(() => older-- <= 0), note = shown.length ? NEXT : OLDER;
      if (shown.length) pictures.push({ type: 'text', text: `(The picture from ${names.get(r.toolCallId) ?? 'a tool'}, sent by the app, not by the user.)` }, ...shown);
      const rest = r.content.filter((/** @type {any} */ p) => !isPicture(p));
      return { ...r, content: rest.every((/** @type {any} */ p) => p.type === 'text') ? [...rest.map((/** @type {any} */ p) => p.text), note].join('\n') : [...rest, { type: 'text', text: note }] };
    });
    return pictures.length ? [{ ...m, content }, { role: 'user', content: pictures }] : [count(m) ? { ...m, content } : m];
  });
}
