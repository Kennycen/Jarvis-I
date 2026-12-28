// The kit a visual's program is written with: it runs the program, keeps what was made, and fits it on the page. It runs
// inside the sealed frame (frame.js), after which come steps.js, a file for each kind of thing, and check.js.
// The program gets `k`. It runs again from the top each time a control changes, so k.slider() simply returns a number.
(() => {
  const K = window.JarvisKit, api = {};
  const still = () => document.documentElement.hasAttribute('data-still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** An element. Words go in as text, never as HTML. */
  const el = (tag, cls, words) => { const e = document.createElement(tag); if (cls) e.className = cls; if (words != null) { e.textContent = String(words); e.dir = 'auto'; } return e; };

  const page = el('main'), controls = el('div', 'controls'), board = el('div', 'board'), fit = el('div', 'fit'), foot = el('div', 'foot');
  controls.hidden = true;
  board.append(fit); page.append(controls, board, foot);

  const MOST_THINGS = 400, READS = 16, SIZES = [28, 25, 22, 20, 18, 16, 15, 14, 13];
  const MEANINGS = { look: '▾', change: '⇄', done: '✓', warn: '!', off: '–' };
  // What a mark means is over when the step is, except for these.
  const STAYS = new Set(['done', 'off']);
  const meaning = (m = 'look') => { if (m === null || Object.hasOwn(MEANINGS, m)) return m; throw new Error(`"${m}" is no meaning: use look, change, done, warn or off.`); };

  let made = 0, place = fit;
  /** Something on the board. state: plain data, copied for every step. draw(state, { still, ms }) shows one. */
  function thing(node, state, draw, count = 1) {
    made += count;
    if (made > MOST_THINGS) throw new Error(`More than ${MOST_THINGS} things: show a smaller example.`);
    const t = { el: node, state, draw };
    K.things.push(t);
    if (!node.isConnected || node.parentNode == null) place.append(node);
    return t;
  }
  /** Sets marks on numbered or named parts. marks: { part: meaning } */
  function setMarks(marks, parts, m, known) {
    const say = meaning(m);
    for (const p of Array.isArray(parts) ? parts : [parts]) { known(p); if (say === null) delete marks[p]; else marks[p] = say; }
  }
  // once: a list a thing keeps of what happens in this step alone.
  const calm = () => { for (const { state: { marks, once } } of K.things) { for (const p of Object.keys(marks ?? {})) if (!STAYS.has(marks[p])) delete marks[p]; if (once) once.length = 0; } };

  // ---------- controls: they stay on the page while the program runs again, so the keyboard stays where it was ----------
  const set = new Map(); // label → { box, value }
  let used = new Set(), ids = 0;
  function control(label, first, build) {
    const name = String(label);
    used.add(name);
    if (!set.has(name)) {
      const c = { value: first, box: el('div', 'control'), ends: [] }; // ends: the values the check tries too
      c.now = (v) => { c.value = v; start(); };
      build(c, `c${++ids}`, name);
      set.set(name, c); controls.append(c.box);
    }
    return set.get(name).value;
  }
  const labelled = (c, id, name, input) => { input.id = id; const l = el('label', '', name); l.htmlFor = id; c.box.append(l, input); };
  api.slider = (label, { min = 0, max = 10, step = 1, value = min } = {}) => control(label, value, (c, id, name) => {
    const s = el('input'), out = el('output', '', value);
    Object.assign(s, { type: 'range', min, max, step }); s.value = value;
    s.addEventListener('input', () => { out.textContent = s.value; c.now(Number(s.value)); });
    c.ends = [min, max]; labelled(c, id, name, s); c.box.append(out);
  });
  api.choice = (label, options) => control(label, options?.[0], (c, id, name) => {
    const s = el('select');
    for (const o of options) { const q = el('option', '', o); q.value = String(o); s.append(q); }
    s.addEventListener('change', () => c.now(options.find((o) => String(o) === s.value)));
    c.ends = [...options]; labelled(c, id, name, s);
  });
  api.switch = (label, on = false) => control(label, !!on, (c, id, name) => {
    const s = el('input'); s.type = 'checkbox'; s.checked = !!on;
    s.addEventListener('change', () => c.now(s.checked));
    c.ends = [!on]; labelled(c, id, name, s); c.box.classList.add('tick');
  });
  api.button = (label) => control(label, 0, (c, id, name) => {
    const b = el('button', '', name); b.type = 'button';
    c.ends = [1]; b.addEventListener('click', () => c.now(c.value + 1));
    c.box.append(b);
  });

  api.text = (words) => {
    const t = thing(el('p', 'words'), { words: String(words) }, (s) => { t.el.textContent = s.words; });
    t.el.dir = 'auto';
    return { set: (w) => { t.state.words = String(w); } };
  };
  /** Two parts of the picture beside each other; each function makes its own. */
  api.side = (left, right) => {
    const both = el('div', 'side'), was = place;
    was.append(both);
    try { for (const f of [left, right]) { place = el('div', 'half'); both.append(place); f(); } } finally { place = was; }
  };

  // ---------- running and fitting ----------
  let kept = null; // the last good picture, while the values now set can't be drawn
  const sorry = el('p', 'sorry', "This can't be shown. Try another value."); sorry.setAttribute('role', 'status'); sorry.hidden = true;
  controls.after(sorry);
  /** Runs the program once with each control at its ends → what goes wrong there. The values are as they were afterwards. */
  K.tryEnds = () => {
    const found = [], at = K.at, first = new Map([...set].map(([name, c]) => [name, c.value]));
    const put = (name, v) => { for (const [q, c] of set) if (first.has(q)) c.value = first.get(q); if (set.has(name)) set.get(name).value = v; start(); };
    for (const [name, ends] of [...set].map(([q, c]) => [q, c.ends.slice(0, 8)])) for (const v of ends) if (v !== first.get(name)) { put(name, v); if (K.failed) { found.push(`With “${name}” at ${v}: ${K.failed}`); break; } }
    if (first.size) { put([...first.keys()][0], [...first.values()][0]); K.go(at); }
    return found;
  };
  function start() {
    K.stop?.();
    const at = K.at ?? 0, { things, steps, shots } = K, was = shots.length && !K.failed ? { things, steps, shots, nodes: [...fit.childNodes] } : kept;
    Object.assign(K, { things: [], steps: [], failed: null });
    made = 0; place = fit; used = new Set(); fit.replaceChildren();
    try { K.program(api); } catch (e) { K.failed = `The program stopped: ${e?.message ?? e}`; }
    for (const [name, c] of set) if (!K.failed && !used.has(name)) { c.box.remove(); set.delete(name); }
    controls.hidden = !set.size;
    // A value the program can't draw, after others that it could: the last good picture stays, and a line says so.
    kept = K.failed ? was : null; sorry.hidden = !kept;
    if (kept) { Object.assign(K, { things: kept.things, steps: kept.steps, shots: kept.shots }); fit.replaceChildren(...kept.nodes); return; }
    // Without steps there is one picture: things as they are at the end.
    K.shots = K.steps.length ? K.steps : [{ line: '', states: K.copy() }];
    K.ready?.();
    resize(Math.min(at, K.shots.length - 1));
  }
  K.copy = () => K.things.map((t) => structuredClone(t.state));
  /** Shows one step's picture. A thing that wasn't made yet isn't there. */
  function show(n, { move = false, ms = 450 } = {}) {
    const { states } = K.shots[n];
    K.things.forEach((t, i) => { t.el.toggleAttribute('hidden', !states[i]); if (states[i]) t.draw(states[i], { still: !move || still(), ms }); });
  }
  const over = () => K.things.some((t) => t.over?.()) || fit.scrollWidth > fit.clientWidth + 1 || fit.offsetHeight > board.clientHeight - 23; // the board's own edge, 12 above and below
  /** The biggest text size at which every step fits, so nothing changes size between steps. At the smallest, it scrolls.
   *  A thing that can be laid out in more ways (t.shapes) is tried the way it was asked for first, down to READS, then the
   *  others, then smaller. */
  function resize(at = K.at ?? 0) {
    const ways = Math.max(1, ...K.things.map((t) => t.shapes ?? 1)), all = Array.from({ length: ways }, (_, i) => i);
    const tries = [SIZES.filter((s) => s >= READS), SIZES.filter((s) => s < READS)].flatMap((sizes) => all.flatMap((way) => sizes.map((size) => [size, way])));
    const fits = ([size, way]) => { fit.style.fontSize = `${size}px`; K.way = way; for (const t of K.things) t.lay?.(way); return !K.shots.some((_, n) => { show(n); return over(); }); };
    if (!tries.some(fits)) fits([SIZES.at(-1), K.things.find((t) => t.narrow)?.narrow() ?? ways - 1]);
    K.go(at);
  }

  Object.assign(K, { api, el, thing, meaningOf: meaning, page, board, fit, foot, still, show, setMarks, calm, MEANINGS, things: [], steps: [], shots: [], way: 0 });
  K.go ??= (n) => { K.at = n; show(n); };
  K.run = (program) => {
    K.program = program;
    document.body.append(page);
    start();
    K.checked = document.fonts.ready.then(() => { K.widths?.clear(); resize(); const problems = K.check(); K.tell({ checked: true, problems }); return problems; });
    let later; new ResizeObserver(() => { clearTimeout(later); later = setTimeout(() => resize(), 80); }).observe(board);
  };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') K.tell({ esc: true }); });
})();
