// Boxes joined by straight lines. Where everything goes is overlay/flowlines.js, the same as for Jarvis's own flow cards.
(() => {
  const K = window.JarvisKit, { el, thing, setMarks, MEANINGS, svg, font, textW, wrapRows, size } = K;
  const UNIT = 12, WAYS = [[false, 124], [false, 92], [true, 124], [true, 92]]; // laid out for 12 px words, then made bigger

  K.api.boxes = (nodes, links = [], { dir = 'down' } = {}) => {
    const ids = new Set(nodes.map((n) => String(n.id)));
    const known = (id) => { if (!ids.has(String(id))) throw new Error(`There is no box "${id}": there are ${[...ids].join(', ')}.`); };
    if (ids.size !== nodes.length) throw new Error('Two boxes have the same id.');
    const m = { nodes: nodes.map((n) => ({ id: String(n.id), text: String(n.text ?? n.id) })), links: links.map((l) => { known(l.from); known(l.to); if (String(l.from) === String(l.to)) throw new Error(`Box "${l.from}" can't point at itself.`); return { from: String(l.from), to: String(l.to), ...(l.label != null && l.label !== '' ? { label: String(l.label) } : {}) }; }) };
    const first = dir === 'right', root = el('figure', 'boxes'), done = new Map();
    // One drawing for each way it can be laid out, made when it's first needed.
    const drawing = (way) => {
      const ruler = textW('Jarvis', font(UNIT)); // changes when the fonts have loaded
      if (done.get(way)?.ruler === ruler) return done.get(way);
      const [turned, wrap] = WAYS[way], L = window.Jarvis.flowLayout(m, turned !== first, wrap, { textW, wrapRows, node: font(UNIT, 600), small: font(UNIT) });
      const pic = svg('svg', { role: 'img', 'aria-label': m.links.length ? m.links.map((l) => `${m.nodes.find((n) => n.id === l.from).text} → ${l.label ? `${l.label}: ` : ''}${m.nodes.find((n) => n.id === l.to).text}`).join('. ') : m.nodes.map((n) => n.text).join('. ') });
      const path = (pts) => `M${pts.map((p) => p.map((v) => v.toFixed(2)).join(' ')).join('L')}`;
      const lines = L.links.map((q) => {
        const g = svg('g', { class: 'link' }), dot = svg('circle', { class: 'dot', r: 4.5, cx: q.corners[0][0], cy: q.corners[0][1] });
        g.append(svg('path', { d: path(q.pts), 'data-from': q.from, 'data-to': q.to }), svg('path', { d: path(q.head) }));
        if (q.label) { const said = svg('g', { class: 'said' }); q.label.rows.forEach((r, i) => said.append(svg('text', { x: q.label.x, y: q.label.y + i * 13 }, r))); g.append(said); }
        g.append(dot); pic.append(g);
        return { ...q, g, dot };
      });
      const boxes = new Map(L.nodes.map((n) => {
        const g = svg('g', { 'data-box': '' }), top = n.y + n.h / 2 - ((n.rows.length - 1) * 15) / 2 + 4.3;
        g.append(svg('rect', { x: n.x, y: n.y, width: n.w, height: n.h, rx: 3 }));
        n.rows.forEach((r, i) => g.append(svg('text', { x: n.x + n.w / 2, y: top + i * 15 }, r)));
        const sign = svg('text', { class: 'sign', x: n.x + n.w - 2, y: n.y + 3, 'aria-hidden': 'true' });
        g.append(sign); pic.append(g);
        return [n.id, { g, sign }];
      }));
      done.set(way, { ruler, pic, L, lines, boxes });
      return done.get(way);
    };
    const t = thing(root, { marks: {}, once: [] }, (s, { still, ms }) => {
      const { pic, L, lines, boxes } = drawing(K.way), by = Math.min(22, parseFloat(K.fit.style.fontSize) || 15) / UNIT;
      if (root.firstChild !== pic) root.replaceChildren(pic);
      size(pic, L.W * by, L.H * by, L.W, L.H);
      for (const [id, { g, sign }] of boxes) { const k = s.marks[id]; if (k) g.dataset.mark = k; else delete g.dataset.mark; sign.textContent = k ? MEANINGS[k] : ''; }
      for (const q of lines) {
        const sent = s.once.some(([a, b]) => a === q.from && b === q.to);
        q.g.toggleAttribute('data-sent', sent);
        q.dot.getAnimations().forEach((a) => a.cancel());
        if (!sent || still) continue;
        // Along the line at one speed: each corner at its share of the length.
        const [x, y] = q.corners[0]; let all = 0;
        const at = q.corners.map((p, i) => (all += i ? Math.hypot(p[0] - q.corners[i - 1][0], p[1] - q.corners[i - 1][1]) : 0));
        q.dot.animate([...q.corners.map((p, i) => ({ transform: `translate(${p[0] - x}px, ${p[1] - y}px)`, opacity: 1, offset: (at[i] / all) * 0.98 })), { transform: `translate(${q.corners.at(-1)[0] - x}px, ${q.corners.at(-1)[1] - y}px)`, opacity: 0, offset: 1 }], { duration: Math.max(500, Math.min(1400, all * 5)) * (ms / 450) });
      }
    }, m.nodes.length + m.links.length);
    t.shapes = WAYS.length;
    // Nothing fits: the narrowest, so there is only one way to scroll.
    t.narrow = () => WAYS.map((_, i) => i).reduce((a, i) => (drawing(i).L.W < drawing(a).L.W ? i : a), 0);
    return {
      mark: (id, k) => setMarks(t.state.marks, id, k, known),
      send(from, to) {
        known(from); known(to);
        if (!m.links.some((l) => l.from === String(from) && l.to === String(to))) throw new Error(`There is no line from "${from}" to "${to}".`);
        t.state.once.push([String(from), String(to)]);
      },
    };
  };
})();
