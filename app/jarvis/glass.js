// The card look shared by the Sidekick's own UI (bubbles, the thinking tag, task tags, the step list): the HUD panel
// of the Iron Man films, the same as the drawings' cards (ink.js) and the reminders. Smoked dark glass with faint
// scanlines, two cut corners (top-left, bottom-right), a thin light-blue edge with bright corner brackets, a short
// bar along the bottom-left, Martian Mono for the words.
(() => {
  const R = window.Jarvis;
  if (!R || typeof document === 'undefined') return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Arc (the edge and accents), Ice (the brightest), Meta (quiet lines), Deep (pressed fills); Readout for the words.
  const ACC = '#6fd6ff', HOT = '#e4f8ff', MID = '#4fa6cc', DEEP = '#0b3550', EDGE = 'rgba(2,12,22,0.7)';
  // The overlay can't blur the desktop behind it, so the glass is smoked dark enough to read over a white window.
  const GLASS = 'rgba(2,12,22,0.86)', TEXT = '#9fe3ff', DIM = '#4fa6cc', CORAL = '#ff5a6e', NOTE = '#ffb547';
  const MONO = '"Martian Mono", "Jarvis Arabic", ui-monospace, monospace';
  const TITLE = '"Saira", "Jarvis Arabic", system-ui, sans-serif';
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;

  // The outline, clockwise from the top-left: a box with its top-left and bottom-right corners cut at 45°.
  // (tail is accepted for the old signature; chrome() draws it as a leader line outside the outline.)
  const cutOf = (w, h, c) => Math.max(0, Math.min(c, w / 3, h / 3));
  function stepped(x, y, w, h, c = 14) {
    const k = cutOf(w, h, c), r = x + w, b = y + h;
    return [[x + k, y], [r, y], [r, b - k], [r - k, b], [x, b], [x, y + k]];
  }
  const steppedPath = (x, y, w, h, c) => { const p = new Path2D(); stepped(x, y, w, h, c).forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); return p; };

  // A leader line from the panel's edge to the point it's about (tail: { side, at, to, w }): straight out of the
  // edge, an elbow, then on to a small lit dot. w (0 to about 14) fades it in and out.
  function leader(c, x, y, w, h, tail, edge) {
    const k = clamp((tail.w ?? 14) / 14, 0, 1);
    if (k <= 0.02 || !tail.to) return;
    const r = x + w, b = y + h, cut = cutOf(w, h, 14);
    const along = (lo, hi) => clamp(tail.at, lo + cut + 6, hi - cut - 6);
    const base = { top: [along(x, r), y], bottom: [along(x, r), b], left: [x, along(y, b)], right: [r, along(y, b)] }[tail.side];
    if (!base) return;
    const n = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[tail.side], to = tail.to;
    const out = Math.max(0, (to[0] - base[0]) * n[0] + (to[1] - base[1]) * n[1]);
    const elbow = [base[0] + n[0] * Math.min(out * 0.45, 12), base[1] + n[1] * Math.min(out * 0.45, 12)];
    c.save();
    c.globalAlpha *= k;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = rgba(edge, 0.75); c.lineWidth = 1;
    c.beginPath(); c.moveTo(base[0], base[1]); c.lineTo(elbow[0], elbow[1]); c.lineTo(to[0], to[1]); c.stroke();
    c.fillStyle = edge; c.fillRect(base[0] - 2, base[1] - 2, 4, 4);
    c.shadowColor = rgba(edge, 0.9); c.shadowBlur = 6; c.fillStyle = HOT;
    c.beginPath(); c.arc(to[0], to[1], 2, 0, Math.PI * 2); c.fill();
    c.shadowBlur = 0; c.strokeStyle = rgba(edge, 0.45); c.beginPath(); c.arc(to[0], to[1], 4.5, 0, Math.PI * 2); c.stroke();
    c.restore();
  }

  // Smoked glass with faint scanlines, a thin edge at 40%, bright brackets on the cut corners and the top-right,
  // and a short bar with a tick along the bottom-left. o: { corner, edge, tail, path, glint: false (a tiny one:
  // glass and edge only), u (0..1: the frame drawing itself in) }.
  function chrome(c, x, y, w, h, o = {}) {
    const corner = o.corner ?? 14, path = o.path || steppedPath(x, y, w, h, corner), edge = o.edge || ACC;
    const k = cutOf(w, h, corner), r = x + w, b = y + h, u = clamp(o.u ?? 1, 0, 1), small = o.glint === false || w < 30 || h < 16;
    c.save();
    c.fillStyle = o.fill || GLASS; c.globalAlpha *= 0.4 + 0.6 * u; c.fill(path); c.globalAlpha /= 0.4 + 0.6 * u;
    if (!small) {
      c.save(); c.clip(path); c.fillStyle = 'rgba(111,214,255,0.035)';
      for (let yy = Math.floor(y) + 1; yy < b; yy += 3) c.fillRect(x, yy, w, 1);
      c.restore();
    }
    c.strokeStyle = rgba(edge, small ? 0.8 : 0.4); c.lineWidth = 1; c.stroke(path);
    if (o.tail) leader(c, x, y, w, h, o.tail, edge);
    if (!small) {
      const arm = Math.min(18, w * 0.18, h * 0.4) * u;
      c.shadowColor = rgba(edge, 0.8); c.shadowBlur = 6; c.strokeStyle = edge; c.lineWidth = 1.5; c.lineCap = 'square';
      c.beginPath();
      c.moveTo(x, y + k + arm); c.lineTo(x, y + k); c.lineTo(x + k, y); c.lineTo(x + k + arm, y);
      c.moveTo(r - arm, y); c.lineTo(r, y); c.lineTo(r, y + arm);
      c.moveTo(r, b - k - arm); c.lineTo(r, b - k); c.lineTo(r - k, b); c.lineTo(r - k - arm, b);
      c.stroke();
      c.shadowBlur = 0; c.fillStyle = rgba(edge, 0.85);
      const bar = Math.min(26, w * 0.2) * u;
      c.fillRect(x + 8, b - 3, bar, 1.5); c.fillRect(x + 12 + bar, b - 4.5, 1.5, 3);
    }
    c.restore();
  }

  const meas = document.createElement('canvas').getContext('2d');
  const textW = (s, font) => { meas.font = font; return meas.measureText(String(s ?? '')).width; };
  // Words typing themselves in; the last couple land bright. Returns the full width.
  function typed(c, str, x, y, font, color, u = 1, o = {}) {
    str = String(str ?? '');
    c.save(); c.font = R.rtlFont ? R.rtlFont(str, font) : font; c.textBaseline = o.baseline || 'middle'; c.textAlign = 'left';
    const full = c.measureText(str).width, x0 = o.anchor === 'middle' ? x - full / 2 : o.anchor === 'end' ? x - full : x;
    const n = Math.floor(str.length * clamp(u, 0, 1));
    if (n >= str.length) { c.fillStyle = color; c.fillText(str, x0, y); }
    else if (n > 0) { const head = str.slice(0, Math.max(0, n - 2)); c.fillStyle = color; c.fillText(head, x0, y); c.fillStyle = HOT; c.fillText(str.slice(head.length, n), x0 + c.measureText(head).width, y); }
    c.restore();
    return full;
  }
  // Lines of at most w px (a word wider than a line is broken); past max rows the last one ends in an ellipsis.
  function wrapRows(str, w, font, max = Infinity) {
    meas.font = font;
    const fits = (t) => meas.measureText(t).width <= w, rows = [];
    for (const para of String(str ?? '').split('\n')) {
      let row = '';
      for (let wd of para.split(/\s+/).filter(Boolean)) {
        const tr = row ? `${row} ${wd}` : wd;
        if (fits(tr)) { row = tr; continue; }
        if (row) { rows.push(row); row = ''; }
        while (!fits(wd)) { let k = wd.length - 1; while (k > 1 && !fits(wd.slice(0, k))) k--; rows.push(wd.slice(0, k)); wd = wd.slice(k); }
        row = wd;
      }
      rows.push(row);
    }
    if (rows.length > max) {
      const rest = rows.splice(max), full = `${rows[max - 1]} ${rest.join(' ')}`;
      let last = full;
      while (last && !fits(`${last}…`)) last = last.slice(0, -1);
      // End on a whole word when one is close, rather than mid-word.
      const sp = last.lastIndexOf(' ');
      if (full[last.length] !== ' ' && sp > last.length * 0.6) last = last.slice(0, sp);
      rows[max - 1] = `${last.trimEnd()}…`;
    }
    return rows;
  }
  // A hand-drawn ring: a slightly wobbly circle that overshoots where it closes, the same each time for one seed.
  const ringPts = (cx, cy, r, seed = 0) => Array.from({ length: 34 }, (_, i) => {
    const a = -2.2 + (i / 30) * Math.PI * 2, k = 1 + 0.06 * Math.sin(i * 1.7 + seed) + (i > 28 ? 0.08 : 0);
    return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k];
  });
  // The pen's stroke (a dark edge so it reads on white, then the colour with a soft glow), drawn up to u of its length.
  function pen(c, pts, color, w = 2.2, u = 1) {
    const n = Math.max(2, Math.ceil(pts.length * clamp(u, 0, 1)));
    if (u <= 0) return;
    const path = new Path2D(); pts.slice(0, n).forEach((q, i) => (i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1])));
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = EDGE; c.lineWidth = w + 2; c.stroke(path);
    c.shadowColor = rgba(color, 0.7); c.shadowBlur = 6; c.strokeStyle = color; c.lineWidth = w; c.stroke(path);
    c.restore();
  }

  // A HUD button like the drawings' chips (ink.js): filled is Arc with dark ink (the main action), otherwise glass
  // with an Arc edge and light ink. focus adds a bright ring, so the keyboard's choice shows; down presses it in.
  const CHIP_F = `600 11px ${MONO}`, INK_DARK = '#021018';
  const mix = (a, b, k) => `rgb(${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k)).join(',')})`;
  const chipW = (label) => Math.round(textW(String(label ?? '').toUpperCase(), CHIP_F) + 24);
  function chip(c, x, y, w, h, label, o = {}) {
    c.save();
    if (o.focus) { c.strokeStyle = HOT; c.lineWidth = 1.5; c.stroke(steppedPath(x - 3.5, y - 3.5, w + 7, h + 7, 9)); }
    if (o.down) c.translate(0, 1);
    const face = steppedPath(x, y, w, h, 7);
    if (o.filled) {
      c.globalAlpha *= 0.85; c.fillStyle = o.hover ? mix(ACC, '#ffffff', 0.3) : ACC; c.fill(face); c.globalAlpha /= 0.85;
    } else {
      c.fillStyle = GLASS; c.fill(face);
      if (o.hover) { c.fillStyle = rgba(ACC, 0.16); c.fill(face); }
      c.strokeStyle = o.hover ? ACC : rgba(ACC, 0.75); c.lineWidth = 1; c.stroke(face);
    }
    c.font = CHIP_F; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = o.filled ? INK_DARK : TEXT;
    c.fillText(String(label ?? '').toUpperCase(), x + w / 2, y + h / 2 + 0.5);
    c.restore();
  }

  R.glass = { ACC, HOT, MID, DEEP, EDGE, GLASS, TEXT, DIM, CORAL, NOTE, MONO, TITLE, rgba, stepped, steppedPath, chrome, leader, textW, typed, wrapRows, ringPts, pen, chip, chipW, CHIP_H: 23 };
})();
