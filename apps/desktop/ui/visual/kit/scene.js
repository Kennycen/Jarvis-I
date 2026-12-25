// A scene with its own units, for shapes that move: a planet, a piston, a ray of light. x and y are where the middle of a
// shape goes (for a line, a path or your own SVG: where its 0, 0 goes), y runs down.
(() => {
  const K = window.JarvisKit, { el, thing, meaningOf, MEANINGS, svg, font, textW, wrapRows, room, size } = K;
  const TONES = ['blue', 'amber', 'lilac', 'coral', 'green', 'white', 'grey'];
  const num = (v, what) => { if (!Number.isFinite(v)) throw new Error(`${what} must be a number, not ${v}.`); return v; };

  K.api.scene = ({ width = 100, height = 60 } = {}) => {
    num(width, 'width'); num(height, 'height');
    const root = el('figure', 'scene'), pic = svg('svg', { role: 'img' });
    root.append(pic);
    let by = 1, px = 13; // page pixels for one unit, and how big words are
    thing(root, {}, () => {
      const r = room(root, 11, 24); by = Math.min(r.w / width, r.h / height); px = r.px;
      size(pic, width * by, height * by, width, height);
      pic.setAttribute('aria-label', [...pic.querySelectorAll('text:not(.sign)')].map((e) => e.textContent).join(', ') || 'A drawing');
    });
    /** make(g): the shape's own elements. draw(g, state): what changes with the state or with the size of the page. */
    function shape(what, first, make, draw) {
      const { tone } = first;
      if (tone != null && !TONES.includes(tone)) throw new Error(`"${tone}" is no tone: use ${TONES.join(', ')}.`);
      const g = svg('g', { class: `shape ${tone ?? 'blue'}` }); make(g); pic.append(g);
      const state = { x: num(first.x ?? 0, 'x'), y: num(first.y ?? 0, 'y'), turn: num(first.turn ?? 0, 'turn'), scale: num(first.scale ?? 1, 'scale'), from: first.from ?? null, to: first.to ?? null, words: first.text == null ? null : String(first.text), marks: {} };
      let was = null;
      const t = thing(g, state, (s, { still, ms }) => {
        const go = `translate(${s.x}px, ${s.y}px) rotate(${what === 'circle' ? 0 : s.turn}deg) scale(${s.scale})`; // a circle's words stay level: its spoke turns
        g.getAnimations().forEach((a) => a.cancel());
        if (!still && was && was !== go) g.animate([{ transform: was }, { transform: go }], { duration: ms * 1.6, easing: 'ease-in-out' });
        g.style.transform = go; was = go;
        const m = s.marks.it; if (m) g.dataset.mark = m; else delete g.dataset.mark;
        draw(g, s, m ? `${MEANINGS[m]} ` : '', { ms: still ? 0 : ms * 1.6, turns: !!t.turns });
      });
      if (state.turn) t.turns = true;
      const name = () => (t.state.words ? `The ${what} “${t.state.words}”` : `A ${what}`);
      t.wrong = () => { const a = g.getBoundingClientRect(), b = pic.getBoundingClientRect(); return a.width + a.height && (a.left < b.left - 2 || a.top < b.top - 2 || a.right > b.right + 2 || a.bottom > b.bottom + 2) ? [`${name()} is outside the scene, which is ${width} × ${height}.`] : []; };
      return {
        move(to) { for (const [k, v] of Object.entries(to)) { if (['x', 'y', 'turn', 'scale'].includes(k)) { t.state[k] = num(v, k); if (k === 'turn' && v) t.turns = true; } else if ((k === 'from' || k === 'to') && t.state.from) t.state[k] = v; else throw new Error(`A ${what} can't move by "${k}".`); } },
        mark(m) { if (meaningOf(m) === null) delete t.state.marks.it; else t.state.marks.it = m; },
      };
    }
    // Words stay readable whatever the units are: their size is the page's. sign: what a mark means, in front of them.
    const write = (g, s, sign, { w = Infinity, y = 0 } = {}) => {
      g.querySelectorAll('text').forEach((e) => e.remove());
      const f = font(px, 600), k = 1 / (by * s.scale), rows = s.words == null ? [] : Number.isFinite(w) ? wrapRows(s.words, w * by * s.scale - 6, f) : [s.words];
      if (!rows.length && !sign) return;
      if (sign && !rows.length) rows.push('');
      rows.forEach((r, i) => { const e = svg('text', { x: 0, y: y + (px * 0.35 + (i - (rows.length - 1) / 2) * px * 1.2) * k, 'font-size': px * k, 'stroke-width': 3 * k }); if (sign && !i) { const q = svg('tspan', { class: 'sign', 'aria-hidden': 'true' }, sign); e.append(q); } e.append(r); g.append(e); });
    };
    /** Words in a shape. A sign that has no room before them goes above them; words too wide for a circle go under it. */
    const inside = (g, s, sign, w, h, round) => {
      const f = font(px, 600), k = 1 / (by * s.scale), wide = w / k - 4, rows = s.words == null ? [] : wrapRows(s.words, wide - 2, f);
      if (round && rows.some((r) => textW(r, f) > wide)) { write(g, s, sign, { y: h / 2 + px * 0.9 * k }); g.lastChild.classList.add('under'); return; }
      const bare = !rows.length && !round, apart = sign && (bare || (rows.length && textW(sign + rows[0], f) > wide - 14));
      write(g, s, apart ? '' : sign, { w });
      if (apart) { const e = svg('text', { x: bare ? -w / 2 + px * 0.9 * k : 0, y: -h / 2 + px * (bare ? 1.3 : 0.95) * k, 'font-size': px * k, 'stroke-width': 3 * k }); e.append(svg('tspan', { class: 'sign', 'aria-hidden': 'true' }, sign.trim())); g.append(e); }
    };
    // Turning shows on a circle by a spoke at its rim. The words are apart from it.
    const spin = (g, s, { ms, turns }, r) => {
      if (!turns) return;
      let e = g.querySelector('.spoke');
      if (!e) { e = svg('path', { class: 'open spoke', d: `M0 ${-r}L0 ${-r * 0.72}` }); g.firstChild.after(e); }
      const go = `rotate(${s.turn}deg)`, was = e.style.transform;
      e.getAnimations().forEach((a) => a.cancel());
      if (ms && was && was !== go) e.animate([{ transform: was }, { transform: go }], { duration: ms, easing: 'ease-in-out' });
      e.style.transform = go;
    };
    const ends = (g, s, arrow) => {
      const [[a, b], [c, d]] = [s.from, s.to], t = Math.atan2(d - b, c - a), k = 10 / by, wing = (q) => `${c + Math.cos(t + q) * k} ${d + Math.sin(t + q) * k}`;
      g.firstChild.setAttribute('d', `M${a} ${b}L${c} ${d}${arrow ? `M${wing(2.6)}L${c} ${d}L${wing(-2.6)}` : ''}`);
    };
    const line = (what, arrow) => (o = {}) => { for (const k of ['from', 'to']) if (!(Array.isArray(o[k]) && o[k].length === 2 && o[k].every(Number.isFinite))) throw new Error(`${what} needs ${k}: [x, y].`); return shape(what, { ...o, text: null }, (g) => g.append(svg('path', { class: 'open' })), (g, s) => ends(g, s, arrow)); };
    return {
      circle: (o = {}) => shape('circle', o, (g) => { g.append(svg('circle', { r: num(o.r ?? 5, 'r') })); g.dataset.box = ''; }, (g, s, sign, how) => { const r = o.r ?? 5; spin(g, s, how, r); inside(g, s, sign, r * 2, r * 2, true); }),
      box: (o = {}) => shape('box', o, (g) => { const w = num(o.width ?? 10, 'width'), h = num(o.height ?? 10, 'height'); g.append(svg('rect', { x: -w / 2, y: -h / 2, width: w, height: h })); g.dataset.box = ''; }, (g, s, sign) => inside(g, s, sign, o.width ?? 10, o.height ?? 10, false)),
      line: line('line', false), arrow: line('arrow', true),
      path: (d, o = {}) => shape('path', { ...o, text: null }, (g) => g.append(svg('path', { d, class: o.filled ? '' : 'open' })), () => {}),
      label: (text, o = {}) => shape('label', { ...o, text }, () => {}, (g, s, sign) => write(g, s, sign)),
      svg(text, o = {}) {
        const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${text}</svg>`, 'image/svg+xml');
        if (doc.querySelector('parsererror')) throw new Error('This SVG has a mistake in it: is every element closed?');
        return shape('drawing', { ...o, text: null }, (g) => { const own = svg('g', { class: 'own' }); own.append(...document.importNode(doc.documentElement, true).childNodes); g.append(own); }, () => {});
      },
    };
  };
})();
