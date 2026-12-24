// The number work behind the graph and bar cards (ink.js draws them): round ticks, units, the range of the axis, which
// colour each line gets and which point is under the pointer. No drawing here, so it's tested on its own.
// API: Jarvis.charts.ticks(lo, hi, n) .range(values) .fmt(v, { plain, compact }) .withUnit(words, unit) .tones(plots) .near(plots, x) .apart(ys, gap)
(() => {
  const R = window.Jarvis;
  // Round steps (1, 2, 5 × 10ⁿ, and 25, 250…) inside lo to hi, about n of them.
  const ticks = (lo, hi, n = 4) => {
    const all = hi - lo;
    if (!(all > 0)) return [lo];
    const raw = all / n, mag = 10 ** Math.floor(Math.log10(raw)), step = (mag >= 10 ? [1, 2, 2.5, 5, 10] : [1, 2, 5, 10]).find((k) => k * mag >= raw * 0.999) * mag, out = [];
    for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k++) out.push(+(k * step).toPrecision(12));
    return out;
  };
  // Where the up axis runs. From zero, unless the values sit so close together that the change would look flat; then
  // round numbers either side of them.
  const range = (values) => {
    let lo = Math.min(...values), hi = Math.max(...values);
    if (lo > 0 && hi - lo >= hi * 0.3) lo = 0;
    if (hi < 0 && hi - lo >= -lo * 0.3) hi = 0;
    if (lo === hi) { const by = Math.abs(lo) * 0.1 || 1; lo -= by; hi += by; }
    const t = ticks(lo, hi), step = t.length > 1 ? t[1] - t[0] : hi - lo;
    return [+(Math.floor(lo / step + 1e-9) * step).toPrecision(12), +(Math.ceil(hi / step - 1e-9) * step).toPrecision(12)];
  };
  // 1,250 · 1.25M. plain: no comma, for years. compact: 20K, for an axis of big numbers.
  const fmt = (v, { plain = false, compact = false } = {}) => {
    const a = Math.abs(v), cut = (n, s) => `${+(v / n).toFixed(2)}${s}`;
    if (a >= 1e9) return cut(1e9, 'B');
    if (a >= 1e6) return cut(1e6, 'M');
    if (compact && a >= 1000) return cut(1000, 'K');
    if (plain) return String(+v.toFixed(2));
    return v.toLocaleString('en-US', { maximumFractionDigits: a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 || a === 0 ? 2 : 4 });
  };
  // $5 · 5% · 5M · 5 km: money goes in front, a sign stays close.
  const withUnit = (words, unit) => {
    const u = String(unit ?? '').trim();
    if (!u) return words;
    if (/^[$€£¥₹]$/.test(u) && /\.\d$/.test(words)) words += '0'; // $4.50, not $4.5
    if (/^[$€£¥₹]$/.test(u)) return words.startsWith('-') ? `-${u}${words.slice(1)}` : `${u}${words}`;
    return /^([%°]|[KMB]$)/.test(u) ? `${words}${u}` : `${words} ${u}`;
  };
  // Four colours that stay apart for colour-blind eyes, in this order. A line keeps the tone it was given unless another has it.
  const ORDER = ['accent', 'amber', 'lilac', 'coral'];
  const tones = (plots) => {
    const used = new Set(), out = plots.map((p) => (p.tone && !used.has(p.tone) ? (used.add(p.tone), p.tone) : null));
    return out.map((t) => { if (t) return t; const free = ORDER.find((o) => !used.has(o)) ?? 'white'; used.add(free); return free; });
  };
  // The points under the pointer: the x nearest to it that a line has, and each line's value there (only where it has one).
  const near = (plots, x) => {
    const xs = plots.flatMap((p) => p.points.map((q) => q[0]));
    if (!xs.length) return null;
    const at = xs.reduce((a, v) => (Math.abs(v - x) < Math.abs(a - x) ? v : a));
    return { x: at, values: plots.map((p) => p.points.find((q) => q[0] === at)?.[1] ?? null) };
  };
  const apart = (ys, gap) => { const s = [...ys].sort((a, b) => a - b); return s.every((y, i) => !i || y - s[i - 1] >= gap); };
  R.charts = { ticks, range, fmt, withUnit, tones, near, apart };
})();
