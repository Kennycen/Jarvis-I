// Line and bar charts. The number work (round ticks, units, how the axis runs) is overlay/charts.js, as on Jarvis's cards.
(() => {
  const K = window.JarvisKit, { el, thing, setMarks, MEANINGS, svg, font, textW, wrapRows, room, size } = K, { ticks, range, fmt, withUnit } = window.Jarvis.charts;
  const DASHES = ['', '7 4', '2 4', '10 3 2 3'];

  K.api.chart = ({ kind = 'line', x = [], series = [], unit = '' } = {}) => {
    if (kind !== 'line' && kind !== 'bars') throw new Error(`"${kind}" is no kind of chart: line or bars.`);
    const names = x.map(String), seen = []; // every value of every step: the scale stays the same all the way through
    const read = (list) => {
      if (!list?.length) throw new Error('A chart needs at least one series.');
      if (list.length > 4) throw new Error('More than 4 series is too much for one chart.');
      return list.map((s) => {
        const values = [...(s.values ?? [])].map((v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v)));
        if (values.length !== x.length) throw new Error(`The series "${s.name}" has ${values.length} value${values.length === 1 ? '' : 's'}, and x has ${x.length}.`);
        seen.push(...values.filter((v) => v !== null));
        return { name: String(s.name ?? ''), values };
      });
    };
    const start = read(series);
    if (!seen.length) throw new Error('This chart has no numbers in it.');
    const root = el('figure', 'chart'), key = el('figcaption', 'key'), pic = svg('svg', { role: 'img' });
    root.append(key, pic);
    start.forEach((s, i) => { const one = el('span', `tone${i}`), line = svg('svg', { width: 26, height: 12, 'aria-hidden': 'true' }); if (kind === 'line') line.append(svg('path', { d: 'M0 6H26', class: 'curve', 'stroke-dasharray': DASHES[i] || null })); else line.append(svg('rect', { x: 6, width: 14, height: 12, class: 'barr' })); one.append(line, el('span', '', s.name)); key.append(one); });
    if (start.length === 1) key.querySelector('svg').remove();
    const say = (v) => withUnit(fmt(v), unit);
    const numbers = x.length > 1 && x.every((v, i) => typeof v === 'number' && (!i || v > x[i - 1])); // years, months: as far apart as they are
    const cut = [];

    const t = thing(root, { series: start, marks: {} }, (s) => {
      const { w: wide, h, px } = room(root, 11, 17), w = Math.min(wide, 900), f = font(px), all = s.series.flatMap((q) => q.values.map((v, i) => [q.values, v, i]));
      cut.length = 0; pic.replaceChildren(); size(pic, w, h);
      pic.setAttribute('aria-label', `${kind === 'bars' ? 'Bar' : 'Line'} chart. ${s.series.map((q) => `${q.name}: ${(all.length > 40 ? [0, x.length - 1] : names.map((_, i) => i)).filter((i) => q.values[i] !== null).map((i) => `${names[i]} ${say(q.values[i])}`).join(', ')}`).join('. ')}`);
      // The axis. Bars start at zero, always; a line may start higher when its values are close together.
      const [lo, hi] = kind === 'bars' ? range([0, ...seen]) : range(seen), marks = ticks(lo, hi, Math.max(2, Math.min(5, Math.floor(h / 55)))), big = Math.max(Math.abs(lo), Math.abs(hi)) >= 10000;
      const axis = marks.map((v) => withUnit(fmt(v, { compact: big }), unit)), left = Math.ceil(Math.max(...axis.map((q) => textW(q, f)))) + 12, right = 14;
      const n = x.length, slot = (w - left - right) / n, bars = kind === 'bars';
      const at = (i) => (bars ? left + slot * (i + 0.5) : left + 8 + (w - left - right - 16) * (n < 2 ? 0.5 : numbers ? (x[i] - x[0]) / (x[n - 1] - x[0]) : i / (n - 1)));
      // Names under it: all of a bar chart's, in rows; along a line, as many as there is room for.
      const under = names.map((q) => (bars ? wrapRows(q, slot - 6, f, 1) : [q])), tooWide = (q) => q.length > 3 || Math.max(...q.map((e) => textW(e, f))) > slot - 2, bad = names.filter((_, i) => bars && tooWide(under[i])), rows = bad.length ? 1 : Math.min(3, Math.max(...under.map((q) => q.length))), lineH = px * 1.25, bottom = h - rows * lineH - 12, top = lineH * 1.3;
      const y = (v) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
      marks.forEach((v, i) => pic.append(svg('path', { class: v === 0 ? 'zero' : 'rule', d: `M${left} ${y(v)}H${w - right}` }), svg('text', { x: left - 8, y: y(v) + px * 0.35, 'text-anchor': 'end', 'font-size': px }, axis[i])));
      const put = []; // where words are already
      const clear = (r) => put.every((q) => r[0] >= q[2] + 4 || q[0] >= r[2] + 4 || r[1] >= q[3] || q[1] >= r[3]);
      const words = (q, cx, base, set = {}, must = false) => { const half = textW(q, f) / 2, mid = Math.min(w - half - 1, Math.max(half + 1, cx)), r = [mid - half, base - px, mid + half, base + px * 0.3]; if (!must && !clear(r)) return false; put.push(r); pic.append(svg('text', { x: mid, y: base, 'text-anchor': 'middle', 'font-size': px, ...set }, q)); return true; };
      // Along a line, and under bars without room for all: each 2nd, 5th, 10th …, on round numbers when they are numbers.
      // Leaving some out is fine for years, days or months (a row of dates); of other names, each one is missed.
      const widest = Math.max(...names.map((q) => textW(q, f))) + 14, apart = (every) => (every * (w - left - right)) / Math.max(1, bars ? n : n - 1), every = bars && !bad.length ? 1 : [1, 2, 5, 10, 20, 50, 100, 200, 500].find((q) => apart(q) >= widest) ?? n;
      const dates = numbers || (n >= 7 && names.every((q) => q.length <= 4)), round = numbers && x.some((v) => v % every === 0);
      if (!dates) cut.push(...bad);
      for (let i = 0; i < n; i++) {
        if (every > 1 && (round ? x[i] : i) % every) continue;
        (bad.length ? [names[i]] : under[i]).forEach((q, j) => words(q, at(i), bottom + 4 + lineH * (j + 1), { class: 'name' }, bars && !bad.length));
      }

      const tops = [];
      s.series.forEach((q, k) => {
        const g = svg('g', { class: `tone${k}` }); pic.append(g);
        if (bars) {
          const each = Math.min(70, (slot * 0.74) / s.series.length), from = -(each * s.series.length) / 2;
          q.values.forEach((v, i) => { if (v === null) return; const m = s.marks[i], bx = at(i) + from + k * each, b = svg('rect', { class: 'barr', x: bx + 1, y: Math.min(y(v), y(0)), width: Math.max(1, each - 2), height: Math.max(1, Math.abs(y(v) - y(0))) }); if (m) b.dataset.mark = m; g.append(b); tops.push({ i, k, v, m, cx: bx + each / 2, cy: y(v), low: v < 0 }); });
        } else {
          let d = '', on = false;
          q.values.forEach((v, i) => { if (v === null) { on = false; return; } d += `${on ? 'L' : 'M'}${at(i).toFixed(1)} ${y(v).toFixed(1)}`; on = true; });
          g.append(svg('path', { class: 'curve', d, 'stroke-dasharray': DASHES[k] || null }));
          q.values.forEach((v, i) => { const m = s.marks[i]; if (v === null || !(m || n <= 12 || i === n - 1)) return; const c = svg('circle', { class: 'point', cx: at(i), cy: y(v), r: m ? 6 : 3.5 }); if (m) c.dataset.mark = m; g.append(c); tops.push({ i, k, v, m, cx: at(i), cy: y(v) }); });
        }
      });
      // What the marked ones are worth, then the rest where there is room: every bar, and a line's last point.
      const worth = (p, q, set) => {
        const above = p.cy - (bars ? 5 : 11), below = p.cy + px + (bars ? 3 : 10), beside = textW(q, f) / 2 + 12;
        const spots = bars ? [[p.cx, p.low ? below : above]] : [[p.cx, above], [p.cx, below], [p.cx - beside, above + 8], [p.cx + beside, below - 8]];
        for (const [cx, base] of spots) if (base < bottom - 2 && base > px && words(q, cx, base, set)) return;
      };
      if (!bars) for (const p of tops) if (p.m) put.push([p.cx - 7, p.cy - 7, p.cx + 7, p.cy + 7]);
      for (const p of [...tops].sort((a, b) => !!b.m - !!a.m)) {
        if (!p.m && !(bars ? tops.length <= 14 : p.i === n - 1)) continue;
        worth(p, `${p.m ? `${MEANINGS[p.m]} ` : ''}${say(p.v)}`, { class: 'worth', ...(p.m ? { 'data-mark': p.m } : {}) });
      }
    }, x.length * series.length);
    t.over = () => cut.length > 0; // smaller words first
    t.wrong = () => cut.map((q) => `The name “${q}” doesn't fit under its bars: use a shorter one, or fewer bars.`);
    return {
      mark: (i, m) => setMarks(t.state.marks, i, m, (n) => { if (!(Number.isInteger(n) && n >= 0 && n < x.length)) throw new Error(`There is no place ${n} on this chart: it has ${x.length}, counted from 0.`); }),
      set: (list) => { t.state.series = read(list); },
    };
  };
})();
