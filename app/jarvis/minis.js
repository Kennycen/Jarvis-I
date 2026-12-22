// The mini agent: a tiny JARVIS orb (a ring with a lit core and a turning arc) drawn on a small canvas, in the
// poses of a background agent's life: hatch, fly, work, wait (amber), done, fail (alert red), stop. Also the
// thin-line HUD file icons of the "made" shelf and fileKind.
// API: Jarvis.minis.draw(ctx, { size, dpr, pose, t, time, glyph, vx, vy, squash, reduce, seed }), .icon(kind),
//      .fileKind(name, dir), .KINDS
(() => {
  const R = window.Jarvis;

  // ---------- which icon a file gets ----------
  const EXT = {
    doc: 'txt md markdown rtf doc docx odt pages', pdf: 'pdf', web: 'html htm', image: 'png jpg jpeg gif webp svg bmp tif tiff heic ico avif',
    sheet: 'csv tsv xls xlsx ods numbers', slides: 'ppt pptx key odp',
    code: 'js mjs cjs ts tsx jsx py rb go rs java c cc cpp h hpp cs css scss json yml yaml toml sh bash zsh swift kt php sql xml lua',
    model: 'stl obj glb gltf fbx 3mf usdz ply blend', audio: 'mp3 wav m4a aac flac ogg opus aiff aif', video: 'mp4 mov webm mkv avi m4v',
    archive: 'zip tar gz tgz bz2 xz 7z rar dmg',
  };
  const BY_EXT = new Map(Object.entries(EXT).flatMap(([k, list]) => list.split(' ').map((e) => [e, k])));
  const KINDS = ['folder', 'doc', 'pdf', 'web', 'image', 'sheet', 'slides', 'code', 'model', 'audio', 'video', 'archive', 'other'];
  const fileKind = (name, dir = false) => {
    const n = String(name ?? '');
    if (dir || n.endsWith('/')) return 'folder';
    const m = /\.([a-z0-9]+)$/i.exec(n);
    return (m && BY_EXT.get(m[1].toLowerCase())) || 'other';
  };

  // ---------- thin-line HUD file icons (24 x 24, Arc lines with Ice accents) ----------
  const ARC = '#6fd6ff', ICE = '#e4f8ff', META = '#4fa6cc';
  // A page with a cut corner, and what's on it.
  const PAGE = `<path d="M6 3h8l4 4v14H6z" stroke="${ARC}"/><path d="M14 3v4h4" stroke="${META}"/>`;
  const lines = (...ys) => ys.map(([y, x1]) => `<path d="M9 ${y}h${x1 - 9}" stroke="${META}"/>`).join('');
  const SHAPES = {
    doc: PAGE + `<path d="M9 9h3" stroke="${ICE}"/>` + lines([12, 15], [15, 15], [18, 13]),
    pdf: PAGE + `<path d="M9 9h3" stroke="${ICE}"/><rect x="8.5" y="13" width="7" height="5" stroke="${ARC}"/><path d="M10.5 15.5h3" stroke="${ICE}"/>`,
    sheet: PAGE + `<path d="M8.5 11h7v8h-7zM8.5 14h7M8.5 16.5h7M11 11v8M13.5 11v8" stroke="${META}"/><path d="M8.5 11h7" stroke="${ICE}"/>`,
    code: PAGE + `<path d="M10.5 12l-2 2.5 2 2.5M13.5 12l2 2.5-2 2.5" stroke="${ICE}"/>`,
    audio: PAGE + `<path d="M13 10v7" stroke="${ICE}"/><path d="M13 10l2.5 1" stroke="${ICE}"/><circle cx="11.5" cy="17" r="1.5" stroke="${ICE}"/>`,
    video: PAGE + `<path d="M10.5 11.5v6l5-3z" stroke="${ICE}"/>`,
    archive: PAGE + `<path d="M12 4v2M12 7.5v2M12 11v2" stroke="${ICE}"/><rect x="10.5" y="14" width="3" height="4" stroke="${ARC}"/>`,
    other: PAGE + lines([12, 15], [15, 13]),
    folder: `<path d="M3 7h6l2 2h10v11H3z" stroke="${ARC}"/><path d="M3 11h18" stroke="${META}"/><path d="M4.5 5.5h4" stroke="${ICE}"/>`,
    web: `<rect x="3" y="4" width="18" height="16" stroke="${ARC}"/><path d="M3 8h18" stroke="${META}"/><circle cx="12" cy="14" r="3.5" stroke="${ICE}"/><path d="M8.5 14h7M12 10.5c-1.5 2-1.5 5 0 7M12 10.5c1.5 2 1.5 5 0 7" stroke="${META}"/>`,
    image: `<rect x="3" y="4" width="18" height="16" stroke="${ARC}"/><circle cx="16" cy="9" r="1.5" stroke="${ICE}"/><path d="M4 18l5-6 4 4 2.5-2.5L20 18" stroke="${META}"/>`,
    slides: `<rect x="3" y="4" width="18" height="12" stroke="${ARC}"/><path d="M12 16v3M8 20h8" stroke="${META}"/><path d="M7 13v-2M10 13V9M13 13v-3M16 13V8" stroke="${ICE}"/>`,
    model: `<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" stroke="${ARC}"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9" stroke="${META}"/><path d="M12 3v2" stroke="${ICE}"/>`,
  };
  const icons = new Map();
  // An inline SVG, crisp at any scale. Decorative: the tile's button carries the name.
  const icon = (kind) => {
    if (icons.has(kind)) return icons.get(kind);
    const svg = `<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${SHAPES[kind] ?? SHAPES.other}</svg>`;
    icons.set(kind, svg);
    return svg;
  };

  // ---------- the mini agent ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (u) => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
  const TAU = Math.PI * 2;
  const AMBER = '#ffb547', ALERT = '#ff5a6e';
  const rgba = (h, a) => `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',')},${clamp(a, 0, 1)})`;
  // Small line glyphs for what it's doing (writing, the web, a command, reading), in a 7 px box at (x, y).
  const GLYPHS = {
    pen: (c, x, y) => { c.moveTo(x + 1, y + 6); c.lineTo(x + 6, y + 1); c.moveTo(x + 1, y + 6); c.lineTo(x + 2.5, y + 6); },
    lens: (c, x, y) => { c.moveTo(x + 5.5, y + 3); c.arc(x + 3, y + 3, 2.5, 0, TAU); c.moveTo(x + 4.8, y + 4.8); c.lineTo(x + 7, y + 7); },
    gear: (c, x, y) => { c.moveTo(x + 5.5, y + 3.5); c.arc(x + 3.5, y + 3.5, 2, 0, TAU); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; c.moveTo(x + 3.5 + Math.cos(a) * 2.6, y + 3.5 + Math.sin(a) * 2.6); c.lineTo(x + 3.5 + Math.cos(a) * 3.6, y + 3.5 + Math.sin(a) * 3.6); } },
    eye: (c, x, y) => { c.moveTo(x, y + 3.5); c.quadraticCurveTo(x + 3.5, y - 0.5, x + 7, y + 3.5); c.quadraticCurveTo(x + 3.5, y + 7.5, x, y + 3.5); c.moveTo(x + 4.5, y + 3.5); c.arc(x + 3.5, y + 3.5, 1, 0, TAU); },
  };

  // The orb: a glow, a lit core, a thin ring and an arc turning round it. k scales the whole thing (0..1+).
  function orb(c, cx, cy, r, { col = '#6fd6ff', spin = 0, k = 1, core = 1, arc = 1, alpha = 1 } = {}) {
    if (k <= 0 || alpha <= 0) return;
    c.save(); c.globalAlpha *= alpha;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r * 1.1 * k);
    g.addColorStop(0, rgba('#e4f8ff', 0.9 * core)); g.addColorStop(0.22, rgba(col, 0.55 * core)); g.addColorStop(0.55, rgba(col, 0.12 * core)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r * 1.1 * k, 0, TAU); c.fill();
    c.lineCap = 'round';
    c.strokeStyle = rgba(col, 0.45); c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, r * k, 0, TAU); c.stroke();
    if (arc > 0) {
      c.shadowColor = rgba(col, 0.9); c.shadowBlur = 4; c.strokeStyle = col; c.lineWidth = 1.6;
      c.beginPath(); c.arc(cx, cy, r * k, spin, spin + TAU * 0.28 * arc); c.stroke();
      c.beginPath(); c.arc(cx, cy, r * k, spin + Math.PI, spin + Math.PI + TAU * 0.12 * arc); c.stroke();
    }
    c.restore();
  }

  /** Draws one frame of a mini on a canvas of size x size CSS px. t: seconds in this pose; time: a shared clock. */
  function draw(ctx, { size = 32, dpr = 1, pose = 'work', t = 0, time = 0, glyph = null, vx = 0, vy = 0, reduce = false, seed = 0 } = {}) {
    const G = R.glass, T = reduce ? 0 : time;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = size / 2, cy = size / 2 + 1, r = size * 0.3, spin = T * 2.2 + seed;
    if (pose === 'hatch') {
      // The ring draws itself in round a gathering core, then breathes.
      const u = reduce ? 1 : clamp(t / 0.6, 0, 1), pulse = reduce || u < 1 ? 0 : Math.sin((t - 0.6) * 6) * 0.06;
      orb(ctx, cx, cy, r, { spin: -Math.PI / 2, k: 0.6 + 0.4 * ease(u) + pulse, core: u, arc: ease(u) });
      return;
    }
    if (pose === 'fly') {
      // A trail of fading rings behind it, the way it's going.
      const sp = Math.hypot(vx, vy), ux = sp > 1 ? -vx / sp : 0, uy = sp > 1 ? -vy / sp : 0, len = clamp(sp / 600, 0, 1);
      for (let i = 3; i >= 1; i--) orb(ctx, cx + ux * i * 4 * len, cy + uy * i * 4 * len, r, { k: 1 - i * 0.12, core: 0, arc: 0, alpha: 0.25 * (1 - i / 4) * len });
      orb(ctx, cx, cy, r, { spin: T * 6 });
      return;
    }
    if (pose === 'work') {
      orb(ctx, cx, cy, r, { spin, core: 0.8 + 0.2 * Math.sin(T * 4.8 + seed) });
      if (glyph && GLYPHS[glyph]) {
        ctx.save(); ctx.strokeStyle = G?.HOT ?? '#e4f8ff'; ctx.lineWidth = 1; ctx.lineCap = 'round'; ctx.beginPath();
        GLYPHS[glyph](ctx, size - 8, 0.5); ctx.stroke(); ctx.restore();
      }
      return;
    }
    if (pose === 'wait') {
      // Amber, pulsing, with a small "?" top right: it needs them.
      const p = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(T * 4);
      orb(ctx, cx, cy, r, { col: AMBER, spin: 0, k: 0.96 + 0.04 * p, core: 0.6 + 0.4 * p, arc: 0.6 });
      ctx.save(); ctx.fillStyle = AMBER; ctx.font = `600 9px ${G?.MONO ?? 'monospace'}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('?', size - 4, 0); ctx.restore();
      return;
    }
    if (pose === 'done') {
      // A flare round the ring, then the pen's tick (agent-cards.js draws the same mark).
      const f = reduce ? 0 : clamp(1 - Math.abs(t - 0.35) / 0.35, 0, 1);
      orb(ctx, cx, cy, r, { spin: -Math.PI / 2, k: 1 + 0.12 * f, core: 1, arc: 1 });
      if (f > 0) { ctx.save(); ctx.strokeStyle = rgba('#e4f8ff', f * 0.8); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, r * (1.15 + 0.35 * (1 - f)), 0, TAU); ctx.stroke(); ctx.restore(); }
      if (G) G.pen(ctx, [[size - 10, 6], [size - 7.5, 8.5], [size - 3, 2.5]], G.HOT, 2, reduce ? 1 : clamp((t - 0.4) / 0.3, 0, 1));
      return;
    }
    if (pose === 'fail') {
      orb(ctx, cx, cy, r, { col: ALERT, spin: 0, core: 0.4, arc: 0.4, alpha: 0.9 });
      if (G) { G.pen(ctx, [[size - 9, 2.5], [size - 3, 8.5]], G.CORAL, 2, reduce ? 1 : clamp(t / 0.15, 0, 1)); G.pen(ctx, [[size - 3, 2.5], [size - 9, 8.5]], G.CORAL, 2, reduce ? 1 : clamp((t - 0.1) / 0.15, 0, 1)); }
      return;
    }
    if (pose === 'stop') {
      // The orb powers down: the ring shrinks to nothing and a few motes fly out.
      const u = reduce ? 1 : clamp(t / 0.45, 0, 1);
      if (u < 0.7) orb(ctx, cx, cy, r, { spin, k: 1 - u / 0.7, alpha: 1 - u });
      ctx.save(); ctx.globalAlpha = 1 - u; ctx.fillStyle = '#6fd6ff';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + seed, d = (0.2 + ease(u) * 0.5) * size;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1, 0, TAU); ctx.fill();
      }
      ctx.restore();
      return;
    }
    orb(ctx, cx, cy, r, { spin });
  }

  R.minis = { draw, icon, fileKind, KINDS, GLYPHS: Object.keys(GLYPHS) };
})();
