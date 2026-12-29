// The orb: the Mac's own globe of LEDs, drawn by the overlay's jarvis.js. There is one on the page, and it travels
// between the places for it (.slot). Colours, dither and glow as in the overlay's 10-dither.js.
'use strict';
(() => {
  const J = window.Jarvis, { calm } = J;
  const PALETTE = ['#020810', '#0b3550', '#4fa6cc', '#6fd6ff', '#e4f8ff'], TOP = PALETTE.length - 1;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const sheet = () => document.createElement('canvas').getContext('2d');
  const [tiny, half, quarter] = [sheet(), sheet(), sheet()];
  const orbs = new Set();

  function make(canvas) {
    const o = { canvas, ctx: canvas.getContext('2d'), size: 0, cells: 0, rad: 0, mode: 'rest', level: 0, st: { t: 1.2, dt: 0.03, spin: 0.4, mode: 'rest', act: null, actA: 0, open: 1, look: [0, 0], sq: 0, wide: 0, dizzy: 0, sleepy: 0, heard: 0 }, blink: 3 };
    orbs.add(o);
    return Object.assign(o, {
      /** How wide it is, in CSS pixels. Every LED gets a whole number of the screen's own pixels, so it stays sharp. */
      fit(css) {
        if (css === o.css) return;
        o.css = css;
        o.cells = css < 100 ? 26 : 42; o.rad = css < 100 ? 9.4 : 16;
        const dpr = Math.min(devicePixelRatio || 1, 3), cell = Math.max(1, Math.floor((css * dpr) / o.cells));
        o.size = canvas.width = canvas.height = cell * o.cells;
        canvas.style.width = canvas.style.height = `${o.size / dpr}px`;
        paint(o);
      },
      /** rest | listen | think | talk | off. */
      set(mode) { if (mode !== o.mode) { o.mode = mode; paint(o); } },
    });
  }

  function paint(o) {
    if (!o.size || !J.jarvis) return;
    const { ctx, cells, st } = o, levels = new Uint8Array(cells * cells), off = o.mode === 'off', cap = off ? 1 : TOP, mid = cells / 2;
    st.mode = off ? 'rest' : o.mode; st.sleepy = off ? 1 : 0; st.heard = o.level;
    J.jarvis.body({
      L: TOP, th: dither,
      put(x, y, l) {
        const cx = Math.round(x), cy = Math.round(y);
        if (cx < 0 || cy < 0 || cx >= cells || cy >= cells) return;
        const at = cy * cells + cx, v = Math.min(l, cap);
        if (v > levels[at]) levels[at] = v;
      },
    }, mid, mid, o.rad, st);
    const cell = o.size / cells, lit = Math.max(1, Math.round(cell * 0.75));
    ctx.clearRect(0, 0, o.size, o.size);
    for (let l = 1; l <= TOP; l++) { ctx.fillStyle = PALETTE[l]; for (let i = 0; i < levels.length; i++) if (levels[i] === l) ctx.fillRect((i % cells) * cell, Math.floor(i / cells) * cell, lit, lit); }
    if (off) return;
    const h = Math.ceil(cells / 2), q = Math.ceil(cells / 4);
    tiny.canvas.width = tiny.canvas.height = cells; half.canvas.width = half.canvas.height = h; quarter.canvas.width = quarter.canvas.height = q;
    for (let i = 0; i < levels.length; i++) if (levels[i]) { tiny.fillStyle = PALETTE[levels[i]]; tiny.fillRect(i % cells, Math.floor(i / cells), 1, 1); }
    half.drawImage(tiny.canvas, 0, 0, h, h); quarter.drawImage(half.canvas, 0, 0, q, q);
    half.clearRect(0, 0, h, h); half.drawImage(quarter.canvas, 0, 0, h, h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(half.canvas, 0, 0, h, h, 0, 0, o.size, o.size);
    ctx.restore();
  }

  let last = 0;
  function step(time) {
    requestAnimationFrame(step);
    if (time - last < 32) return; // thirty a second is plenty for LEDs, and kind to the battery
    const dt = Math.min(0.06, (time - last) / 1000);
    last = time;
    if (calm.matches || document.hidden) return;
    for (const o of orbs) {
      if (o.mode === 'off' || !o.canvas.offsetParent) continue;
      o.st.t += dt; o.st.dt = dt;
      o.blink -= dt; if (o.blink < 0) o.blink = 2.6 + Math.random() * 3.4;
      o.st.open = o.mode === 'rest' && o.blink < 0.13 ? 0 : 1;
      paint(o);
    }
  }
  requestAnimationFrame(step);

  /** Puts the button over the .slot called name, gliding there from where it was. */
  function travel(button, orb, name, glide = true) {
    const slot = [...document.querySelectorAll(`.slot[data-slot="${name}"]`)].find((s) => s.offsetParent);
    if (!slot) return;
    const root = button.offsetParent.getBoundingClientRect(), r = slot.getBoundingClientRect(), size = Math.round(Math.max(r.width, r.height));
    const to = { x: r.left - root.left + (r.width - size) / 2, y: r.top - root.top + (r.height - size) / 2, size }, from = orb.at;
    if (from && Math.abs(from.x - to.x) < 0.5 && Math.abs(from.y - to.y) < 0.5 && from.size === size) return;
    const was = button.getBoundingClientRect();
    orb.at = to;
    button.style.width = button.style.height = `${size}px`;
    button.style.transform = `translate(${to.x}px, ${to.y}px)`;
    orb.fit(size);
    if (!from || !glide || calm.matches || !button.animate) return;
    const k = was.width / size;
    // On its way it passes over other buttons, and must not catch a touch meant for them.
    button.style.pointerEvents = 'none';
    const glideTo = button.animate([{ transform: `translate(${was.left - root.left + (was.width - size) / 2}px, ${was.top - root.top + (was.height - size) / 2}px) scale(${k})` }, { transform: button.style.transform }], { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    glideTo.onfinish = glideTo.oncancel = () => { if (orb.gliding === glideTo) button.style.pointerEvents = ''; };
    orb.gliding = glideTo;
  }
  J.orb = { make, travel };
})();
