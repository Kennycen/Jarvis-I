// @ts-check
// Draws the Jarvis orb the way the desktop app does: a globe of LED points with a lit heart. Same colours, same cells,
// same dither, glow and opening as apps/desktop/ui/overlay (jarvis.js for the globe, 10-dither.js for the cells). If the
// orb changes there, change it here. The website and the README pictures (docs/art) both use this file.

// The HUD's blues, darkest to brightest: Void (never drawn), Deep, Meta, Arc, Ice. From overlay/12-sidekick.js.
export const PALETTE = ['#020810', '#0b3550', '#4fa6cc', '#6fd6ff', '#e4f8ff'];
const TOP = PALETTE.length - 1, TAU = Math.PI * 2;

// Ordered dither, 4 by 4: decides which cells of the far side, the floor glow and the opening light up.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (/** @type {number} */ x, /** @type {number} */ y) => BAYER[(y & 3) * 4 + (x & 3)];
const clamp = (/** @type {number} */ v, /** @type {number} */ low, /** @type {number} */ high) => Math.min(high, Math.max(low, v));

/** Points spread evenly over a ball (golden spiral). @param {number} n @returns {number[][]} */
const ball = (n) => Array.from({ length: n }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
const BIG = ball(520), SMALL = ball(260);

/** @typedef {'rest' | 'listen' | 'think' | 'talk'} OrbMode */

/** How loud it is, 0 to 1. @param {OrbMode} mode @param {number} t */
export function orbLevel(mode, t) {
  if (mode === 'talk') return clamp(0.45 + 0.35 * Math.abs(Math.sin(t * 11.3)) * Math.abs(Math.sin(t * 2.9 + 1)) + 0.2 * Math.sin(t * 23), 0, 1);
  if (mode === 'listen') return clamp(0.35 + 0.3 * Math.abs(Math.sin(t * 4.1)), 0, 1);
  return mode === 'think' ? 0.25 : 0.12 + 0.05 * Math.sin(t * 1.4);
}
/** How fast it turns, per second. @param {OrbMode} mode */
export const orbSpin = (mode) => (mode === 'think' ? 1.6 : 0.32);

/** @type {CanvasRenderingContext2D[] | null} */
let glowSteps = null;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ size: number, cells: number, rad: number, t: number, spin?: number, mode?: OrbMode, level?: number, form?: number,
 *   look?: number[], open?: number, floor?: boolean, glow?: number }} o
 *   size: the square canvas in pixels, a whole number for each cell. cells: LED cells across. rad: the globe's radius in cells.
 *   t: seconds. spin: how far it has turned. form: 0 to 1, how far it has opened. look: where it looks, -1 to 1 each way.
 *   open: 0 while it blinks. floor: the light under it. glow: how strong its shine is.
 */
export function drawOrb(ctx, { size, cells, rad, t, spin = t * 0.32, mode = 'rest', level = orbLevel(mode, t), form = 1, look = [0, 0], open = 1, floor = true, glow = 0.55 }) {
  const levels = new Uint8Array(cells * cells), mid = cells / 2;
  // Overlapping points: the brightest one in a cell wins.
  const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ l) => {
    const cx = Math.round(x), cy = Math.round(y);
    if (cx < 0 || cy < 0 || cx >= cells || cy >= cells) return;
    const at = cy * cells + cx;
    if (l > levels[at]) levels[at] = l;
  };

  if (floor) {
    const fy = Math.round(mid + rad * 1.3), fw = rad * 0.75;
    for (let y = -1; y <= 1; y++) for (let x = -Math.ceil(fw); x <= Math.ceil(fw); x++) {
      const u = 1 - Math.hypot(x / fw, y / 1.4);
      if (u > 0 && u * 0.9 > dither(Math.round(mid) + x, fy + y)) put(mid + x, fy + y, u > 0.5 ? 2 : 1);
    }
  }

  const yaw = spin + look[0] * 0.5, pitch = -0.42 + look[1] * 0.25;
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw), cosP = Math.cos(pitch), sinP = Math.sin(pitch);
  const loud = mode === 'talk' || mode === 'listen' ? level : 0.12, breath = 1 + 0.015 * Math.sin(t * 1.4);
  for (const [px, py, pz] of rad < 9 ? SMALL : BIG) {
    // Ripples run over the surface; the voice raises them.
    const band = Math.sin(py * 7 - t * (mode === 'talk' ? 9 : 3)) * 0.5 + Math.sin(Math.atan2(pz, px) * 5 + t * 4) * 0.5;
    const r = rad * breath * (1 + loud * 0.16 * band);
    const x = px * cosY + pz * sinY, z0 = -px * sinY + pz * cosY, y = py * cosP - z0 * sinP, z = py * sinP + z0 * cosP;
    const gx = mid + x * r, gy = mid + y * r;
    if (z < -0.15) { if (dither(Math.floor(gx), Math.floor(gy)) < 0.5) put(gx, gy, 1); continue; }
    // Lit from the top left, brighter toward you and on a ripple's crest.
    const light = clamp(-x * 0.45 - y * 0.6 + z * 0.66, 0, 1);
    put(gx, gy, clamp(Math.round(1 + light * 1.6 + Math.max(0, band) * loud * 1.4 + (z > 0.7 ? 0.4 : 0)), 1, TOP - 1));
  }

  // The heart swells with the voice and closes to a line on a blink.
  const hr = Math.max(1, Math.round(rad * (0.17 + level * 0.07))), hh = Math.round(hr * open);
  const hx = Math.round(mid + look[0] * rad * 0.18), hy = Math.round(mid + look[1] * rad * 0.14);
  for (let y = -hr - 1; y <= hr + 1; y++) for (let x = -hr - 1; x <= hr + 1; x++) {
    const d = Math.hypot(x / (hr + 0.5), y / (hh + 0.5));
    if (d <= 1.35) put(hx + x, hy + y, d < 0.55 ? TOP : d < 1 ? TOP - 1 : 2);
  }

  // Thinking: a short arc of light sweeps round it.
  if (mode === 'think') for (let i = 0; i < 10; i++) {
    const a = t * 3.2 - i * 0.07;
    put(mid + Math.cos(a) * (rad + 2), mid + Math.sin(a) * (rad + 2) * 0.96, i < 3 ? TOP : i < 6 ? TOP - 1 : 2);
  }

  // Opening: cells sparkle in from the middle, white at the front, and a few fly off.
  if (form < 1) {
    const front = form * 1.25 - 0.1;
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
      const at = y * cells + x;
      if (!levels[at]) continue;
      const v = 0.55 * dither(x, y) + 0.45 * clamp(Math.hypot(x - mid, y - mid) / (rad * 1.4), 0, 1);
      if (v >= front) levels[at] = 0; else if (v > front - 0.14) levels[at] = TOP;
    }
    for (let i = 0; i < 46; i++) {
      const age = form * 1.5 - (i % 9) * 0.06, a = i * 2.39996;
      if (age <= 0 || age >= 1) continue;
      const d = rad * (0.3 + age * (0.8 + (i % 5) * 0.13));
      put(mid + Math.cos(a) * d, mid + Math.sin(a) * d - age * age * 2, age < 0.5 ? TOP : age < 0.8 ? TOP - 1 : 2);
    }
  }

  // Three quarters of a cell is lit, the rest is the gap between LEDs.
  const cell = size / cells, lit = Math.max(1, Math.round(cell * 0.75));
  ctx.clearRect(0, 0, size, size);
  for (let l = 1; l <= TOP; l++) {
    ctx.fillStyle = PALETTE[l];
    for (let i = 0; i < levels.length; i++) if (levels[i] === l) ctx.fillRect((i % cells) * cell, Math.floor(i / cells) * cell, lit, lit);
  }
  if (glow <= 0) return;
  // The glow: the picture at one pixel a cell, halved twice so every cell counts, and laid over itself, soft.
  const [tiny, half, quarter] = (glowSteps ??= [0, 1, 2].map(() => /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d'))));
  if (!tiny || !half || !quarter) return;
  const h = Math.ceil(cells / 2), q = Math.ceil(cells / 4);
  tiny.canvas.width = tiny.canvas.height = cells; half.canvas.width = half.canvas.height = h; quarter.canvas.width = quarter.canvas.height = q;
  for (let i = 0; i < levels.length; i++) if (levels[i]) { tiny.fillStyle = PALETTE[levels[i]]; tiny.fillRect(i % cells, Math.floor(i / cells), 1, 1); }
  half.drawImage(tiny.canvas, 0, 0, h * 2, h * 2, 0, 0, h, h);
  quarter.drawImage(half.canvas, 0, 0, q * 2, q * 2, 0, 0, q, q);
  half.clearRect(0, 0, h, h);
  half.drawImage(quarter.canvas, 0, 0, q, q, 0, 0, q * 2, q * 2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = glow;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(half.canvas, 0, 0, cells / 2, cells / 2, 0, 0, size, size);
  ctx.restore();
}
