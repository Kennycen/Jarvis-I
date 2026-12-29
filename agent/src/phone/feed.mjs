// What the overlay is told (sidekick.mjs ui() messages), as the phone shows it: each reply streamed under one id then
// sent whole once it's done, what Jarvis says, the Live call's state, and yes/no questions. A masked question (a key
// being pasted) never goes to the phone.
let seq = 0;
const newId = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

export function createFeed({ now = Date.now } = {}) {
  let reply = null; // { id, text } while a reply streams
  const done = (extra) => {
    const r = reply ?? { id: newId('r'), text: '' };
    reply = null;
    return { kind: 'agent', id: r.id, text: r.text.trim(), final: true, at: now(), ...extra };
  };
  return {
    /** A message from the user (typed on the desktop, or sent from a phone), for every phone's chat. attach, file: what came along. */
    you: (text, via = 'desktop', { attach, file } = {}) => ({ kind: 'you', id: newId('u'), text: String(text).slice(0, 4000), via, at: now(), ...(attach ? { attach } : {}), ...(file ? { file: String(file).slice(0, 120) } : {}) }),
    /** ui() message → phone messages ([] for what the phone doesn't show). */
    from(msg) {
      switch (msg?.kind) {
        case 'agent': {
          const e = msg.e ?? {};
          if (e.type === 'start') { reply = { id: newId('r'), text: '' }; return [{ kind: 'agent', id: reply.id, state: 'start' }]; }
          if (e.type === 'text' && typeof e.text === 'string') {
            reply ??= { id: newId('r'), text: '' };
            reply.text += e.text;
            return [{ kind: 'agent', id: reply.id, delta: e.text }];
          }
          if (e.type === 'tool' && reply && e.anim?.label) return [{ kind: 'agent', id: reply.id, tool: `${e.anim.label} ${e.anim.detail ?? ''}`.trim().slice(0, 60) }];
          if (e.type === 'done') return reply ? [done()] : [];
          if (e.type === 'error') return [done({ error: String(e.message ?? 'Something went wrong.').slice(0, 300) })];
          return [];
        }
        case 'say': return msg.text ? [{ kind: 'say', id: newId('s'), text: String(msg.text), mood: msg.mood ?? null, at: now() }] : [];
        case 'live': return [{ kind: 'live', ...(msg.state ? { state: msg.state } : {}), ...(msg.heard ? { heard: String(msg.heard).slice(0, 500) } : {}) }];
        case 'ask':
          if (msg.mask || msg.bar) return []; // a key being pasted; the desktop's own ask bar
          return [{ kind: 'ask', id: msg.id, prompt: msg.prompt ?? null, placeholder: msg.placeholder ?? null, choices: Array.isArray(msg.choices) ? msg.choices.slice(0, 2) : null }];
        case 'cancel_ask': return [{ kind: 'ask_done', id: msg.id }];
        default: return [];
      }
    },
  };
}
