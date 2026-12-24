// The forecast card's insides: now (or the day asked for) with a picture, the next hours, and for a week each day with its
// low and high on one scale. The weather ability (agent/src/skills/builtin/weather.mjs) sends every figure; ink.js gives
// the card itself and its text helpers.
// API: Jarvis.weatherCard.layout(m) → { w, h } · .draw(ctx, m, x, y, age, tools) · .icon(ctx, kind, cx, cy, size, night)
(() => {
  const R = window.Jarvis;
  const SUN = '#ffc46b', CLOUD = '#cfeaf6', SHADE = '#7fa9bd', WET = '#6fd6ff', ICE = '#e4f8ff';
  const TITLE = '"Saira", "Jarvis Arabic", system-ui, sans-serif';
  const F = { big: `600 46px ${TITLE}`, words: `500 15px ${TITLE}`, small: `500 12px ${TITLE}`, value: `600 13px ${TITLE}`, tiny: `500 11px ${TITLE}` };
  const W = 352, PAD = 18, HERO = 104, FACTS = 44, HOURS = 88, DAY = 30;

  // ---------- the pictures, drawn in a box of `s` round (cx, cy) ----------
  const cloud = (c, cx, cy, s, fill) => {
    c.fillStyle = fill; c.beginPath();
    c.moveTo(cx - s * 0.3, cy + s * 0.2);
    c.arc(cx - s * 0.26, cy + s * 0.05, s * 0.15, Math.PI * 0.6, Math.PI * 1.45);
    c.arc(cx - s * 0.04, cy - s * 0.09, s * 0.21, Math.PI * 1.1, Math.PI * 1.85);
    c.arc(cx + s * 0.23, cy + s * 0.04, s * 0.16, Math.PI * 1.4, Math.PI * 0.5);
    c.closePath(); c.fill();
  };
  const sun = (c, cx, cy, r, rays) => {
    c.fillStyle = SUN; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
    if (!rays) return;
    c.strokeStyle = SUN; c.lineWidth = Math.max(1.4, r * 0.24); c.beginPath();
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; c.moveTo(cx + Math.cos(a) * r * 1.42, cy + Math.sin(a) * r * 1.42); c.lineTo(cx + Math.cos(a) * r * 1.85, cy + Math.sin(a) * r * 1.85); }
    c.stroke();
  };
  const moon = (c, cx, cy, r) => {
    c.fillStyle = ICE; c.beginPath(); c.arc(cx, cy, r, Math.PI * 0.3, Math.PI * 1.7); c.arc(cx + r * 0.62, cy, r * 0.84, Math.PI * 1.55, Math.PI * 0.45, true); c.closePath(); c.fill();
  };
  // Lines falling from under the cloud: n of them, slanted for rain.
  const fall = (c, cx, cy, s, n, len, color) => {
    c.strokeStyle = color; c.lineWidth = Math.max(1.5, s * 0.06); c.beginPath();
    for (let k = 0; k < n; k++) { const x = cx + (k - (n - 1) / 2) * s * 0.19, y = cy + s * 0.29; c.moveTo(x + s * 0.03, y); c.lineTo(x - s * 0.03, y + s * len); }
    c.stroke();
  };
  const flakes = (c, cx, cy, s, n) => { c.fillStyle = ICE; for (let k = 0; k < n; k++) { c.beginPath(); c.arc(cx + (k - (n - 1) / 2) * s * 0.2, cy + s * (k % 2 ? 0.43 : 0.33), Math.max(1.3, s * 0.045), 0, Math.PI * 2); c.fill(); } };
  function icon(c, kind, cx, cy, s, night = false) {
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    const wet = ['drizzle', 'rain', 'sleet', 'snow', 'storm'].includes(kind), up = wet ? cy - s * 0.1 : cy;
    if (kind === 'clear') { if (night) moon(c, cx, cy, s * 0.3); else sun(c, cx, cy, s * 0.24, true); }
    else if (kind === 'partly') { if (night) moon(c, cx + s * 0.14, cy - s * 0.13, s * 0.2); else sun(c, cx + s * 0.15, cy - s * 0.12, s * 0.17, true); cloud(c, cx - s * 0.06, cy + s * 0.12, s * 0.86, CLOUD); }
    else if (kind === 'fog') { cloud(c, cx, cy - s * 0.1, s * 0.9, SHADE); c.strokeStyle = CLOUD; c.lineWidth = Math.max(1.5, s * 0.06); c.beginPath(); for (const [k, half] of [[0.2, 0.32], [0.34, 0.22]]) { c.moveTo(cx - s * half, cy + s * k); c.lineTo(cx + s * half, cy + s * k); } c.stroke(); }
    else cloud(c, cx, up, s, wet && kind !== 'drizzle' ? SHADE : CLOUD);
    if (kind === 'drizzle') fall(c, cx, up, s, 2, 0.09, WET);
    if (kind === 'rain') fall(c, cx, up, s, 3, 0.17, WET);
    if (kind === 'sleet') { fall(c, cx - s * 0.1, up, s, 2, 0.15, WET); c.fillStyle = ICE; c.beginPath(); c.arc(cx + s * 0.2, up + s * 0.38, Math.max(1.3, s * 0.05), 0, Math.PI * 2); c.fill(); }
    if (kind === 'snow') flakes(c, cx, up, s, 3);
    if (kind === 'storm') { c.fillStyle = SUN; c.beginPath(); for (const [i, [px, py]] of [[0.06, 0.12], [-0.12, 0.36], [-0.01, 0.36], [-0.07, 0.56], [0.14, 0.28], [0.03, 0.28]].entries()) c[i ? 'lineTo' : 'moveTo'](cx + s * px, up + s * py); c.closePath(); c.fill(); }
    c.restore();
  }

  // ---------- the scale of the week ----------
  // Where a day's low to high sits between the week's lowest and highest, 0 to 1.
  const span = (days) => {
    const lo = Math.min(...days.map((d) => d.lo)), hi = Math.max(...days.map((d) => d.hi)), all = Math.max(1, hi - lo);
    return days.map((d) => [(d.lo - lo) / all, (d.hi - lo) / all]);
  };
  // Cold is blue, warm is amber, mild is neither: freezing or below, and 30°C or above, are the ends.
  const COLD = [111, 214, 255], MILD = [205, 219, 214], WARM = [255, 196, 107];
  const heat = (temp, unit) => {
    const u = Math.max(-1, Math.min(1, ((unit === '°F' ? ((temp - 32) * 5) / 9 : temp) - 15) / 15)), to = u < 0 ? COLD : WARM;
    return `rgb(${MILD.map((v, i) => Math.round(v + (to[i] - v) * Math.abs(u))).join(',')})`;
  };

  R.weatherCard = {
    icon, span, heat,
    layout: (m) => ({ w: W, h: 26 + HERO + (m.facts.length ? FACTS : 0) + (m.hours.length ? HOURS : 0) + (m.days.length ? m.days.length * DAY + 14 : 0) + 26 }),
    /** t: { typed, textW, wrapRows, still, TEXT, DIM, HOT, LINE } from ink.js. */
    draw(c, m, x, y, age, t) {
      const { typed, textW, TEXT, DIM, HOT, LINE } = t, L = x + PAD, right = x + W - PAD, inW = W - 2 * PAD;
      const show = (at, len = 0.3) => (t.still ? 1 : Math.max(0, Math.min(1, (age - at) / len)));
      const rule = (yy) => { c.fillStyle = LINE; c.fillRect(L, Math.round(yy), inW, 1); };
      const fade = (at, paint) => { const a = show(at); if (a <= 0) return; c.save(); c.globalAlpha *= a; paint(); c.restore(); };
      // Now: the figure first, its picture beside it.
      const single = m.now.temp != null, big = single ? `${m.now.temp}°` : `${m.hi}°`;
      fade(0, () => icon(c, m.now.icon, right - 42, y + 50, 84, m.now.night));
      typed(c, m.when, L, y + 22, F.small, DIM, 1);
      typed(c, big, L - 2, y + 64, F.big, HOT, 1);
      const range = single ? `High ${m.hi}°  Low ${m.lo}°` : `Low ${m.lo}°`;
      typed(c, t.wrapRows(m.now.words, inW - 90, F.words, 1)[0], L, y + 88, F.words, TEXT, 1);
      typed(c, range, L + textW(big, F.big) + 10, y + 62, F.small, DIM, 1);
      let yy = y + HERO;
      if (m.facts.length) {
        const cw = inW / m.facts.length;
        fade(0.1, () => m.facts.forEach(([name, value], i) => { typed(c, name, L + i * cw, yy + 12, F.tiny, DIM, 1); typed(c, value, L + i * cw, yy + 29, F.value, TEXT, 1); }));
        yy += FACTS;
      }
      if (m.hours.length) {
        rule(yy);
        const cw = inW / m.hours.length;
        m.hours.forEach((q, i) => fade(0.15 + i * 0.03, () => {
          const cx = L + cw * (i + 0.5);
          typed(c, q.at, cx, yy + 18, F.tiny, DIM, 1, { anchor: 'middle' });
          icon(c, q.icon, cx, yy + 38, 26, q.night);
          typed(c, `${q.temp}°`, cx + 2, yy + 66, F.value, HOT, 1, { anchor: 'middle' });
          if (q.rain >= 20) typed(c, `${q.rain}%`, cx, yy + 80, F.tiny, TEXT, 1, { anchor: 'middle' });
        }));
        yy += HOURS;
      }
      if (m.days.length) {
        rule(yy); yy += 7;
        const at = span(m.days), bx = L + 158, bw = right - 34 - bx;
        m.days.forEach((d, i) => fade(0.25 + i * 0.04, () => {
          const mid = yy + i * DAY + DAY / 2, a = bx + at[i][0] * bw, b = bx + Math.max(at[i][1], at[i][0]) * bw, u = show(0.3 + i * 0.04, 0.4), end = Math.max(a + 6, a + (b - a) * u);
          typed(c, d.name, L, mid + 4, F.value, i ? TEXT : HOT, 1);
          icon(c, d.icon, L + 62, mid, 24);
          if (d.rain >= 20) typed(c, `${d.rain}%`, L + 82, mid + 4, F.tiny, TEXT, 1);
          typed(c, `${d.lo}°`, bx - 10, mid + 4, F.value, DIM, 1, { anchor: 'end' });
          c.fillStyle = 'rgba(111,214,255,0.12)'; c.beginPath(); c.roundRect(bx, mid - 2.5, bw, 5, 2.5); c.fill();
          const g = c.createLinearGradient(a, 0, Math.max(b, a + 6), 0); g.addColorStop(0, heat(d.lo, m.unit)); g.addColorStop(1, heat(d.hi, m.unit));
          c.fillStyle = g; c.beginPath(); c.roundRect(a, mid - 2.5, end - a, 5, 2.5); c.fill();
          typed(c, `${d.hi}°`, right, mid + 4, F.value, HOT, 1, { anchor: 'end' });
        }));
        yy += m.days.length * DAY + 7;
      }
      typed(c, `${m.days.length ? 'Percent: chance of rain or snow. ' : ''}${m.source}`, L, yy + 15, F.tiny, DIM, 1);
    },
  };
})();
