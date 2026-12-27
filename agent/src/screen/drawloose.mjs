// @ts-check
// A drawing whose parts are right but in the wrong place, put right before it's checked. Gemini's Live model writes the
// boxes and arrows of a flow as separate marks, or a card's parts on the call itself, and leaves out the kind. Only what
// can mean one thing is changed; the rest is refused as before, and the AI is told what's missing.

const isObj = (/** @type {any} */ v) => !!v && typeof v === 'object' && !Array.isArray(v);
// The one part that only this kind of card has.
const TELLS = { nodes: 'flow', columns: 'table', rows: 'table', bars: 'bars', events: 'timeline', branches: 'mindmap', plots: 'graph', dots: 'graph', smiles: 'molecule', questions: 'quiz', vertices: 'geometry', parts: 'model', shade: 'map', pins: 'map', region: 'map', keys: 'legend' };
const CALL = new Set(['target', 'beats', 'edit', 'deep', 'keep', 'say', 'marks', 'wait']);

/** The kind of a mark that doesn't say it; undefined when it could be more than one. @param {any} m @returns {string | undefined} */
export function kindOf(m) {
  const kinds = new Set(Object.entries(TELLS).filter(([k]) => m[k] != null).map(([, kind]) => kind));
  if (kinds.size) return kinds.size === 1 ? [...kinds][0] : undefined;
  if (m.at || m.to || m.points || m.x != null) return undefined; // something on their screen: which mark is theirs to say
  if (Array.isArray(m.items)) return m.heading || m.text ? 'card' : 'list';
  return m.heading && m.text ? 'card' : undefined;
}
const isNode = (/** @type {any} */ m) => isObj(m) && !m.kind && typeof m.id === 'string' && typeof m.text === 'string' && !m.at;
const isLink = (/** @type {any} */ m) => isObj(m) && !m.kind && typeof m.from === 'string' && typeof m.to === 'string';
const pick = (/** @type {any} */ o, /** @type {string[]} */ keys) => Object.fromEntries(keys.filter((k) => o[k] != null).map((k) => [k, o[k]]));

/** One flow out of the boxes and arrows all beats have as marks. @param {any[]} beats @param {any} call */
function gather(beats, call) {
  const loose = beats.flatMap((b) => (isObj(b) && Array.isArray(b.marks) ? b.marks : [])).filter((m) => isNode(m) || isLink(m));
  if (loose.filter(isNode).length < 2) return beats;
  const title = call.title ?? call.heading;
  const flow = { kind: 'flow', ...(title ? { title: String(title).slice(0, 60) } : {}), ...pick(call, ['dir', 'card_size', 'animate']),
    nodes: loose.filter(isNode).map((m) => pick(m, ['id', 'text', 'shape', 'tone'])), links: loose.filter(isLink).map((m) => pick(m, ['from', 'to', 'label', 'flow'])) };
  let placed = false;
  return beats.map((b) => {
    if (!isObj(b) || !Array.isArray(b.marks) || !b.marks.some((/** @type {any} */ m) => isNode(m) || isLink(m))) return b;
    const rest = b.marks.filter((/** @type {any} */ m) => !isNode(m) && !isLink(m)), marks = placed ? rest : [flow, ...rest];
    placed = true;
    return { ...pick(b, ['say', 'wait']), marks };
  });
}
// Steps without arrows: in the order they were given.
const inOrder = (/** @type {any} */ m) => (Array.isArray(m.nodes) && !m.links?.length ? { ...m, links: m.nodes.slice(1).map((/** @type {any} */ n, /** @type {number} */ i) => ({ from: m.nodes[i]?.id, to: n?.id })) } : m);
const named = (/** @type {any} */ m) => {
  if (!isObj(m) || m.kind) return m;
  const kind = kindOf(m);
  if (!kind) return m;
  const { heading, ...rest } = m;
  return inOrder({ kind, ...rest, ...(heading == null ? {} : kind === 'card' ? { heading } : { title: m.title ?? String(heading).slice(0, 60) }) });
};

/** A draw call with its parts where they belong. @param {any} a @returns {any} */
export function placeParts(a) {
  if (!isObj(a)) return a;
  if (!Array.isArray(a.beats) || !a.beats.length) {
    if (a.edit?.length) return a;
    if (Array.isArray(a.marks)) return placeParts({ ...a, marks: undefined, beats: [{ say: a.say, marks: a.marks }] });
    const card = named(Object.fromEntries(Object.entries(a).filter(([k]) => !CALL.has(k))));
    return card.kind ? { ...pick(a, ['target', 'deep', 'keep']), beats: [{ say: a.say, marks: [card] }] } : a;
  }
  const beats = gather(a.beats, a);
  return { ...a, beats: beats.map((b) => (isObj(b) && Array.isArray(b.marks) && b.marks.some((/** @type {any} */ m) => isObj(m) && !m.kind) ? { ...b, marks: b.marks.length === 1 && b.kind ? b.marks : b.marks.map(named) } : b)) };
}
