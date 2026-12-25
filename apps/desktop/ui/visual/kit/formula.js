// Formulas, written as you'd type them, A = P(1 + r/n)^(n t), and set by the browser as real maths (MathML).
(() => {
  const K = window.JarvisKit, { el, thing } = K, NS = 'http://www.w3.org/1998/Math/MathML';
  const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', infinity: '∞' };
  const BIG = { sum: '∑', prod: '∏', int: '∫' }, SAYS = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'exp', 'min', 'max', 'lim']);
  const SIGNS = { '=': '=', '<': '<', '>': '>', '<=': '≤', '>=': '≥', '!=': '≠', '->': '→', ',': ',' }, FENCE = new Map([['(', ')'], ['[', ']'], ['{', '}'], ['|', '|']]);
  const node = (tag, ...kids) => { const e = document.createElementNS(NS, tag); for (const k of kids) e.append(k); return e; };

  function parse(text) {
    const words = [], src = String(text), oops = (at, why) => { throw new Error(`The formula “${src}” has a mistake at place ${at + 1}: ${why}`); };
    for (const m of src.matchAll(/\s+|(\d+(?:[.,]\d+)?)|"([^"]*)"|(\p{L}+)|(<=|>=|!=|->|[-+*/^_=<>,()[\]{}|])|(.)/gsu)) {
      if (m[1]) words.push({ t: 'n', v: m[1], at: m.index }); else if (m[2] != null) words.push({ t: 'says', v: m[2], at: m.index });
      else if (m[3]) words.push({ t: 'w', v: m[3], at: m.index }); else if (m[4]) words.push({ t: m[4], v: m[4], at: m.index });
      else if (m[5]) oops(m.index, `“${m[5]}” means nothing here.`);
    }
    let i = 0;
    const now = () => words[i]?.t, end = { at: src.length }, here = () => (words[i] ?? end).at;
    const starts = () => ['n', 'w', 'says', '(', '[', '{'].includes(now());
    const row = (kids) => (kids.length === 1 ? kids[0] : node('mrow', ...kids));
    // What a bracket holds, without the bracket: over and under a line, and up in a power, it isn't needed.
    const bare = (e) => e.inside ?? e;
    function closed(open) {
      const from = here(); i++;
      const kids = list();
      if (now() !== FENCE.get(open)) oops(from, `this bracket “${open}” is never closed.`);
      i++;
      const e = node('mrow', node('mo', open), ...kids, node('mo', FENCE.get(open)));
      e.inside = node('mrow', ...kids.map((k) => k.cloneNode(true)));
      if (kids.length === 1) e.inside = kids[0].cloneNode(true);
      return e;
    }
    function atom() {
      const w = words[i];
      if (!w) oops(src.length, 'something is missing at the end.');
      if (w.t === 'n') { i++; return node('mn', w.v); }
      if (w.t === 'says') { i++; return node('mtext', w.v); }
      if (w.t === '-') { i++; return node('mrow', node('mo', '−'), power()); }
      if (w.t !== '|' && FENCE.has(w.t)) return closed(w.t);
      if (w.t === '|') { i++; const kids = list(); if (now() !== '|') oops(w.at, 'this “|” is never closed.'); i++; return node('mrow', node('mo', '|'), ...kids, node('mo', '|')); }
      if (w.t !== 'w') oops(w.at, `“${w.v}” has nothing before it.`);
      i++;
      if (w.v === 'sqrt') { if (now() !== '(') oops(here(), 'sqrt needs brackets: sqrt(x).'); return node('msqrt', bare(closed('('))); }
      if (Object.hasOwn(BIG, w.v)) { const e = node('mo', BIG[w.v]); e.setAttribute('largeop', 'true'); e.big = w.v !== 'int'; return e; }
      const e = node('mi', Object.hasOwn(GREEK, w.v) ? GREEK[w.v] : w.v);
      if (SAYS.has(w.v)) e.setAttribute('mathvariant', 'normal');
      return e;
    }
    function power() {
      const base = atom(); let up = null, down = null;
      while (now() === '^' || now() === '_') { const w = words[i++], part = bare(now() === '-' ? node('mrow', node('mo', '−'), (i++, atom())) : atom()); if (w.t === '^' ? up : down) oops(w.at, `there are two “${w.t}” here.`); if (w.t === '^') up = part; else down = part; }
      const [both, over, under] = base.big ? ['munderover', 'mover', 'munder'] : ['msubsup', 'msup', 'msub'];
      return up && down ? node(both, base, down, up) : up ? node(over, base, up) : down ? node(under, base, down) : base;
    }
    /** Things that multiply: 2 pi r, a * b, a / b. A line under all that came before it since the last sign. */
    function times() {
      let kids = [power()];
      for (;;) {
        if (now() === '*') { i++; kids.push(node('mo', '·'), power()); }
        else if (now() === '/') { i++; const top = kids.length === 1 ? bare(kids[0]) : row(kids); kids = [node('mfrac', top, bare(power()))]; }
        else if (starts()) { const spaced = /[\p{L}\d)]/u.test(src[words[i].at - 2] ?? '') && src[words[i].at - 1] === ' '; if (spaced) { const gap = node('mspace'); gap.setAttribute('width', '0.2em'); kids.push(gap); } kids.push(power()); }
        else return row(kids);
      }
    }
    function list() {
      const kids = [];
      if (now() === '+') { i++; kids.push(node('mo', '+')); }
      kids.push(times());
      for (;;) {
        if (now() === '+' || now() === '-') kids.push(node('mo', words[i++].t === '+' ? '+' : '−'), times());
        else if (Object.hasOwn(SIGNS, now() ?? '')) kids.push(node('mo', SIGNS[words[i++].t]), times());
        else return kids;
      }
    }
    if (!words.length) oops(0, 'it is empty.');
    const kids = list();
    if (i < words.length) oops(here(), FENCE.get('(') === now() || now() === ']' || now() === '}' ? 'this bracket was never opened.' : `“${words[i].v}” doesn't belong here.`);
    return kids;
  }

  K.api.formula = (text) => {
    const root = el('p', 'formula'); parse(text);
    const t = thing(root, { text: String(text) }, (s) => { if (root.said === s.text) return; const m = node('math', ...parse(s.text)); m.setAttribute('display', 'block'); root.replaceChildren(m); root.said = s.text; });
    return { set: (q) => { parse(q); t.state.text = String(q); } };
  };
})();
