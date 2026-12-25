// Flow diagrams: which row each node sits in, how big it is, and the lines between them: straight, with square corners,
// never through a node or the words on another line. The flow card (ink.js) and a visual's boxes (visual/kit) both use
// it, so there's nothing here but numbers: whoever draws says how wide words are.
// API: Jarvis.flowLayers(nodes, links) .flowLayout(m, right, wrapW, { textW, wrapRows, node, small }) .flowRound(corners, r)
(() => {
  const R = (window.Jarvis ??= {});

  /** Layers for a flow, top to bottom (or left to right): { layers: [[id …] …], via: { link index: [id …] }, back: [link
   *  index …] }. A link that closes a loop (back) is turned round for layering, so the rest still reads one way; it runs
   *  outside the nodes. A link that skips layers passes through a placeholder ("~3.1") in each one, listed in via, so it
   *  gets its own lane instead of running under the nodes between. Nodes are ordered to keep links from crossing. */
  function flowLayers(nodes, links) {
    const ids = nodes.map((n) => n.id), out = new Map(ids.map((id) => [id, []]));
    const edges = links.map((l, k) => ({ k, a: l.from, b: l.to })).filter((e) => e.a !== e.b && out.has(e.a) && out.has(e.b));
    for (const e of edges) out.get(e.a).push(e);
    const state = new Map(), back = new Set();
    const visit = (id) => {
      state.set(id, 1);
      for (const e of out.get(id)) { const st = state.get(e.b); if (st === 1) back.add(e.k); else if (!st) visit(e.b); }
      state.set(id, 2);
    };
    const fed = new Set(edges.map((e) => e.b));
    for (const id of [...ids.filter((x) => !fed.has(x)), ...ids]) if (!state.get(id)) visit(id);
    const dag = edges.map((e) => (back.has(e.k) ? { k: e.k, a: e.b, b: e.a } : e));
    // Each node as far down as its longest chain of links puts it; then a start with nothing above moves next to what it feeds.
    const rank = new Map(ids.map((id) => [id, 0]));
    for (let pass = 0; pass < ids.length; pass++) {
      let moved = false;
      for (const e of dag) if (rank.get(e.b) < rank.get(e.a) + 1) { rank.set(e.b, rank.get(e.a) + 1); moved = true; }
      if (!moved) break;
    }
    const into = new Set(dag.map((e) => e.b));
    for (const id of ids) { if (into.has(id)) continue; const kids = dag.filter((e) => e.a === id).map((e) => rank.get(e.b)); if (kids.length) rank.set(id, Math.min(...kids) - 1); }
    const depth = Math.max(...rank.values()) + 1, layers = Array.from({ length: depth }, () => []), via = {}, segs = [];
    for (const id of ids) layers[rank.get(id)].push(id);
    for (const e of dag) {
      if (back.has(e.k)) { segs.push([e.a, e.b]); continue; } // it runs outside, but still pulls its two ends together
      const chain = [e.a];
      for (let r = rank.get(e.a) + 1; r < rank.get(e.b); r++) { const d = `~${e.k}.${r}`; layers[r].push(d); chain.push(d); }
      chain.push(e.b);
      if (chain.length > 2) via[e.k] = chain.slice(1, -1);
      for (let j = 1; j < chain.length; j++) segs.push([chain[j - 1], chain[j]]);
    }
    // Fewer crossings: each layer sorted by where its neighbours sit in the layer before, down then up, a few times.
    const pos = new Map();
    const index = () => layers.forEach((l) => l.forEach((id, j) => pos.set(id, j)));
    index();
    for (let sweep = 0; sweep < 4; sweep++) {
      const down = sweep % 2 === 0;
      for (let r = down ? 1 : depth - 2; down ? r < depth : r >= 0; r += down ? 1 : -1) {
        const near = new Set(layers[r + (down ? -1 : 1)]);
        const mid = (id) => { const ns = segs.filter(([a, b]) => (down ? b === id && near.has(a) : a === id && near.has(b))).map(([a, b]) => pos.get(down ? a : b)); return ns.length ? ns.reduce((x, y) => x + y, 0) / ns.length : pos.get(id); };
        const want = new Map(layers[r].map((id) => [id, mid(id)]));
        layers[r].sort((a, b) => want.get(a) - want.get(b) || pos.get(a) - pos.get(b));
        index();
      }
    }
    return { layers, via, back: [...back] };
  }

  const TRACK = 11, LANE = 14, SPACE = 14, TIP = 3, LINE = 13;
  const boxOf = (a, b) => [Math.min(a[0], b[0]) - 1.5, Math.min(a[1], b[1]) - 1.5, Math.abs(a[0] - b[0]) + 3, Math.abs(a[1] - b[1]) + 3];
  const meet = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

  /** m: { nodes: [{ id, text, shape }], links: [{ from, to, label }] }. right: layers run left to right instead of down.
   *  wrapW: the widest a node's words may be. Measures: textW(words, font), wrapRows(words, width, font), and the fonts.
   *  → { W, H, nodes: [{ id, n, rows, layer, x, y, w, h }], links: [{ from, to, l, corners, pts, head, label }] } */
  function flowLayout(m, right, wrapW, measure) {
    // Words that found no free spot: the same again with more room.
    let out = null;
    for (let extra = 0; extra <= 6; extra++) { out = attempt(m, right, wrapW, measure, extra * 12); if (out.fits) break; }
    return out;
  }

  // Worked out in two directions: u runs along the layers, v across them. Only the last step turns them into x and y.
  function attempt(m, right, wrapW, { textW, wrapRows, node = '', small = '' }, extra) {
    const { layers, via, back } = flowLayers(m.nodes, m.links), byId = new Map(m.nodes.map((n) => [n.id, n])), box = new Map(), closing = new Set(back);
    const links = m.links.map((l, k) => ({ k, l, words: l.label ? wrapRows(l.label, 104, small) : null })).filter(({ l }) => byId.has(l.from) && byId.has(l.to) && l.from !== l.to);
    const on = (id, side) => links.filter(({ l }) => (side ? l.to : l.from) === id).length;
    layers.forEach((ids, r) => ids.forEach((id, i) => {
      const n = byId.get(id);
      if (!n) { box.set(id, { id, layer: r, u: 8, v: 8, lane: true }); return; }
      const rows = wrapRows(n.text, wrapW, node), ends = Math.max(on(id, 0), on(id, 1)) - 1;
      let w = Math.max(56, Math.ceil(Math.max(...rows.map((q) => textW(q, node)))) + (n.shape === 'diamond' ? 44 : 24)), h = rows.length * 15 + 15;
      // Room on its side for every line that starts or ends there.
      if (right) h = Math.max(h, ends * 14 + 16); else w = Math.max(w, ends * 16 + 32);
      box.set(id, { id, n, rows, layer: r, w, h, u: right ? w : h, v: right ? h : w, last: ids.slice(i + 1).every((o) => !byId.has(o)) });
    }));

    // Across: in order, no closer than their sizes allow, each as near as it can be to the middle of what it links to.
    const segs = [];
    for (const q of links) { if (closing.has(q.k)) continue; const ids = [q.l.from, ...(via[q.k] ?? []), q.l.to]; for (let j = 1; j < ids.length; j++) segs.push({ q, a: ids[j - 1], b: ids[j], r: box.get(ids[j - 1]).layer }); }
    const mid = new Map(), GAP = (right ? 16 : 24) + extra / 2;
    const pack = (ids, want) => {
      const at = [];
      ids.forEach((id, j) => at.push(Math.max(want(id), j ? at[j - 1] + (box.get(ids[j - 1]).v + box.get(id).v) / 2 + GAP : -Infinity)));
      const off = ids.reduce((a, id, j) => a + at[j] - want(id), 0) / ids.length;
      ids.forEach((id, j) => mid.set(id, at[j] - off));
    };
    for (const ids of layers) pack(ids, () => 0);
    for (let sweep = 0; sweep < 6; sweep++) {
      const down = sweep % 2 === 0;
      for (let r = down ? 1 : layers.length - 2; down ? r < layers.length : r >= 0; r += down ? 1 : -1) {
        pack(layers[r], (id) => { const ns = segs.filter((s) => (down ? s.b : s.a) === id).map((s) => mid.get(down ? s.a : s.b)); return ns.length ? ns.reduce((a, v) => a + v, 0) / ns.length : mid.get(id); });
      }
    }

    // Loops run outside, past the far side of every node. They leave and arrive at the side of a node that has nothing
    // beside it, and else through the space under or above its layer, like any other line.
    const span = ({ l }) => Math.abs(box.get(l.from).layer - box.get(l.to).layer);
    const loops = links.filter((q) => closing.has(q.k)).sort((a, b) => span(a) - span(b));
    const wires = segs.map((s) => ({ ...s, va: 0, vb: 0 }));
    for (const q of loops) {
      const a = box.get(q.l.from), b = box.get(q.l.to);
      if (!a.last) wires.push((q.out = { q, a: a.id, r: a.layer, va: 0, vb: null }));
      if (!b.last) wires.push((q.in = { q, b: b.id, r: b.layer - 1, va: null, vb: 0 }));
    }
    // Where lines leave and reach a node: spread along its side, in the order of where they go.
    const ports = new Map();
    for (const c of box.values()) for (const side of ['a', 'b']) {
      const mine = wires.filter((w) => w[side] === c.id), far = (w) => { const o = w[side === 'a' ? 'b' : 'a']; return o == null ? Infinity : mid.get(o); };
      mine.sort((p, q) => (far(p) === far(q) ? p.q.k - q.q.k : far(p) - far(q)));
      const room = c.lane ? 0 : c.v * 0.76 - 6, gap = mine.length > 1 ? Math.min(24, room / (mine.length - 1)) : 0;
      mine.forEach((w, i) => { w[`v${side}`] = mid.get(c.id) + (i - (mine.length - 1) / 2) * gap; });
      ports.set(`${c.id} ${side}`, mine);
    }
    // A line that can be straight is: one of its ends moves along its node's side.
    const free = (w, side, v) => { const c = box.get(w[side]); return !c.lane && Math.abs(v - mid.get(c.id)) <= c.v * 0.42 && ports.get(`${c.id} ${side}`).every((o) => o === w || Math.abs(o[`v${side}`] - v) >= 12) && inOrder(w, side, v); };
    const inOrder = (w, side, v) => { const all = ports.get(`${w[side]} ${side}`), i = all.indexOf(w), k = `v${side}`; return (i === 0 || all[i - 1][k] < v) && (i === all.length - 1 || all[i + 1][k] > v); };
    for (const w of wires) if (w.va != null && w.vb != null) { if (free(w, 'b', w.va)) w.vb = w.va; else if (free(w, 'a', w.vb)) w.va = w.vb; }

    // Between two layers, every line that turns gets a track of its own. One that comes down where another goes on down
    // has to turn first, or they'd run on top of each other.
    const lanes = Array.from({ length: layers.length + 1 }, () => []);
    for (let r = -1; r < layers.length; r++) {
      for (let tries = 0; tries < 12; tries++) {
        const left = wires.filter((w) => w.r === r && w.va !== w.vb), done = [];
        let stuck = null;
        while (left.length) {
          const i = left.findIndex((w) => !left.some((o) => o !== w && o.va != null && w.vb != null && Math.abs(o.va - w.vb) < 6));
          if (i < 0) { stuck = left.find((w) => w.vb != null); break; }
          done.push(...left.splice(i, 1));
        }
        lanes[r + 1] = done;
        if (!stuck) break;
        stuck.vb += 7; // two that trade places: one steps aside
      }
    }
    // How much room there is between layers: the words beside a line's start, the tracks, then words or the arrow.
    const before = [], after = [], need = (r) => {
      const said = wires.filter((w) => w.r === r && w.q.words && w.a === w.q.l.from).map((w) => (right ? Math.max(...w.q.words.map((t) => textW(t, small))) + 16 : w.q.words.length * LINE + 10));
      return said.length ? Math.max(...said) + extra : 0;
    };
    lanes.forEach((t, i) => { const inner = i > 0 && i < layers.length, n = need(i - 1), some = t.length || inner; before.push(some ? Math.max(SPACE, n) : 0); after.push(some ? Math.max(SPACE + 4, n) : 0); });
    let u = 14;
    const top = [], turn = new Map(), deep = layers.map((ids) => Math.max(...ids.map((id) => box.get(id).u)));
    const gapAt = (i) => { lanes[i].forEach((w, j) => turn.set(w, u + before[i] + j * TRACK)); u += before[i] + Math.max(0, lanes[i].length - 1) * TRACK + after[i]; };
    gapAt(0);
    layers.forEach((_, r) => { top.push(u); u += deep[r]; gapAt(r + 1); });
    const from = (id) => { const c = box.get(id); return top[c.layer] + (deep[c.layer] - c.u) / 2; };

    // The lines, as corners.
    const piece = (w) => {
      const a = box.get(w.a), b = box.get(w.b), start = from(w.a) + a.u + (a.lane ? 0 : TIP), end = from(w.b) - (b.lane ? 0 : TIP);
      return w.va === w.vb ? [[start, w.va], [end, w.vb]] : [[start, w.va], [turn.get(w), w.va], [turn.get(w), w.vb], [end, w.vb]];
    };
    const edge = Math.max(...[...box.values()].map((c) => mid.get(c.id) + c.v / 2), ...wires.flatMap((w) => [w.va ?? -Infinity, w.vb ?? -Infinity]));
    const beside = new Map(); // node → how many loops touch its free side
    const sideAt = (id) => { const c = box.get(id), all = loops.reduce((n, q) => n + (q.l.from === id && !q.out) + (q.l.to === id && !q.in), 0), i = beside.get(id) ?? 0; beside.set(id, i + 1); return [from(id) + c.u / 2 + (i - (all - 1) / 2) * Math.min(12, (c.u - 8) / Math.max(1, all - 1)), mid.get(id) + c.v / 2 + TIP]; };
    const lines = links.map((q) => {
      let pts;
      if (!closing.has(q.k)) pts = wires.filter((w) => w.q === q).flatMap(piece);
      else {
        const far = edge + 16 + loops.indexOf(q) * LANE, a = q.l.from, b = q.l.to;
        const go = q.out ? [[from(a) + box.get(a).u + TIP, q.out.va], [turn.get(q.out), q.out.va], [turn.get(q.out), far]] : ((p) => [p, [p[0], far]])(sideAt(a));
        const come = q.in ? [[turn.get(q.in), far], [turn.get(q.in), q.in.vb], [from(b) - TIP, q.in.vb]] : ((p) => [[p[0], far], p])(sideAt(b));
        pts = [...go, ...come];
      }
      // No corner where it doesn't turn.
      const corners = pts.filter((p, i) => !i || Math.abs(p[0] - pts[i - 1][0]) + Math.abs(p[1] - pts[i - 1][1]) > 0.01).filter((p, i, all) => !i || i === all.length - 1 || !((all[i - 1][0] === p[0] && p[0] === all[i + 1][0]) || (all[i - 1][1] === p[1] && p[1] === all[i + 1][1])));
      return { q, corners: corners.map(([a, b]) => (right ? [a, b] : [b, a])) };
    });
    const nodes = [...box.values()].filter((c) => !c.lane).map((c) => { const a = from(c.id), b = mid.get(c.id) - c.v / 2; return { id: c.id, n: c.n, rows: c.rows, layer: c.layer, w: c.w, h: c.h, x: right ? a : b, y: right ? b : a }; });

    // Words go beside their own line, as near its start as there is a free spot.
    const solid = nodes.map((n) => [n.x - 2, n.y - 2, n.w + 4, n.h + 4]), ink = lines.flatMap((o) => o.corners.slice(1).map((b, i) => boxOf(o.corners[i], b))), put = [];
    let fits = true;
    for (const o of lines) {
      if (!o.q.words) continue;
      const w = Math.ceil(Math.max(...o.q.words.map((t) => textW(t, small)))), h = o.q.words.length * LINE, clear = (r) => ![solid, ink, put].some((all) => all.some((x) => meet(r, x)));
      let spot = null;
      for (let i = 1; i < o.corners.length && !spot; i++) {
        const [a, b] = [o.corners[i - 1], o.corners[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), up = a[0] === b[0];
        for (let d = Math.min(long / 2, (up ? h : w) / 2 + 2); d <= long && !spot; d += 6) {
          const x = a[0] + ((b[0] - a[0]) * d) / long, y = a[1] + ((b[1] - a[1]) * d) / long;
          spot = (up ? [[x + 6, y - h / 2], [x - 6 - w, y - h / 2]] : [[x - w / 2, y - 4 - h], [x - w / 2, y + 4]]).map(([p, q]) => [p, q, w, h]).find(clear) ?? null;
        }
      }
      if (!spot) { fits = false; const [a, b] = o.corners; spot = [(a[0] + b[0]) / 2 + 6, (a[1] + b[1]) / 2 - h / 2, w, h]; }
      put.push(spot); o.spot = spot;
    }

    // Everything starts 14 from the top left.
    const all = [...nodes.map((n) => [n.x, n.y, n.w, n.h]), ...ink, ...put], dx = 14 - Math.min(...all.map((r) => r[0])), dy = 14 - Math.min(...all.map((r) => r[1]));
    for (const n of nodes) { n.x += dx; n.y += dy; }
    return {
      fits, nodes, W: Math.ceil(Math.max(...all.map((r) => r[0] + r[2])) + dx + 14), H: Math.ceil(Math.max(...all.map((r) => r[1] + r[3])) + dy + 14),
      links: lines.map(({ q, corners, spot }) => {
        const cs = corners.map(([x, y]) => [x + dx, y + dy]), end = cs.at(-1), was = cs.at(-2), ang = Math.atan2(end[1] - was[1], end[0] - was[0]), wing = (t) => [end[0] + Math.cos(ang + t) * 9, end[1] + Math.sin(ang + t) * 9];
        return { from: q.l.from, to: q.l.to, l: q.l, corners: cs, pts: flowRound(cs, 6), head: [wing(2.6), end, wing(-2.6)], label: spot ? { rows: q.words, x: spot[0] + dx, y: spot[1] + dy + 10 } : null };
      }),
    };
  }

  /** Corners → a line of close points, with each corner rounded by at most r. */
  function flowRound(corners, r) {
    const out = [corners[0]], along = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l]; };
    const to = (b) => { const a = out.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 8)); for (let i = 1; i <= n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); };
    for (let i = 1; i < corners.length - 1; i++) {
      const p = corners[i], a = corners[i - 1], b = corners[i + 1], k = Math.min(r, Math.hypot(p[0] - a[0], p[1] - a[1]) / 2, Math.hypot(b[0] - p[0], b[1] - p[1]) / 2), s = along(p, a, k), e = along(p, b, k);
      to(s);
      for (let j = 1; j <= 4; j++) { const t = j / 4, q = 1 - t; out.push([0, 1].map((d) => q * q * s[d] + 2 * q * t * p[d] + t * t * e[d])); }
    }
    to(corners.at(-1));
    return out;
  }

  Object.assign(R, { flowLayers, flowLayout, flowRound });
})();
