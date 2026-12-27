// @ts-check
// What an AI hears when it calls a tool with arguments the tool can't take. The checker's own words are a list with every
// problem in full: 18,000 characters for a drawing of twelve marks, in the middle of a call. Here each kind of problem is
// said once, short enough to act on. where goes to the log: which parts were wrong, never what was in them.

const at = (/** @type {PropertyKey[]} */ path) => path.reduce((/** @type {string} */ s, k) => (typeof k === 'number' ? `${s}[${k}]` : s ? `${s}.${String(k)}` : String(k)), '');

/** null when it's another kind of error. @param {string} name @param {any} err @returns {{ text: string, where: string[] } | null} */
export function badArgs(name, err) {
  if (err?.name !== 'ZodError' && err?.name !== '$ZodError') return null;
  /** @type {Map<string, { at: string, what: string, more: number }>} */
  const seen = new Map();
  for (const i of err.issues ?? []) {
    const kind = i.path.filter((/** @type {any} */ k) => typeof k !== 'number').join('.'), was = seen.get(kind);
    if (was) was.more++;
    else seen.set(kind, { at: at(i.path) || 'the call', what: String(i.message).replaceAll('"', '').slice(0, 400), more: 0 });
  }
  const lines = [...seen.values()].slice(0, 5).map((p) => `${p.at}: ${p.what}${p.more ? ` (and ${p.more} more like it)` : ''}`);
  return { text: `${name} can't take that: ${lines.join('; ')}. Nothing was done: put it right and call it again.`, where: [...seen.keys()] };
}
