// @ts-check
// Draws the Jarvis orb: a globe of light points with a lit heart, as LED cells. A small version of the app's own
// (apps/desktop/ui/overlay/jarvis.js). The website and the README pictures (docs/art) both use it.

const COLOURS = ['', '#0f3f63', '#1f7db0', '#4fc4f0', '#a8e8ff', '#ffffff'];

/** @type {Map<number, number[][]>} */
const globes = new Map();
/** Points spread evenly over a ball. @param {number} n */
function globe(n) {
  let g = globes.get(n);
  if (!g) {
    g = Array.from({ length: n }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      return [Math.cos(a) * r, y, Math.sin(a) * r, (i * 7919 % n) / n];
    });
    globes.set(n, g);
  }
  return g;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ size: number, cells: number, points: number, t: number, voice?: number, form?: number }} o
 *   size: the square canvas in pixels. cells: LED cells across. t: seconds. voice: 0 to 1, how much it ripples.
 *   form: 0 to 1, how far its points have come together.
 */
export function drawOrb(ctx, { size, cells, points, t, voice = 0, form = 1 }) {
  const cell = size / cells, mid = cells / 2, radius = cells * 0.37, levels = new Uint8Array(cells * cells);
  const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ level) => {
    const cx = Math.round(x), cy = Math.round(y);
    if (cx < 0 || cy < 0 || cx >= cells || cy >= cells) return;
    const at = cy * cells + cx;
    if (level > levels[at]) levels[at] = level;
  };
  const yaw = t * 0.32, cosY = Math.cos(yaw), sinY = Math.sin(yaw), cosP = Math.cos(-0.42), sinP = Math.sin(-0.42);
  for (const [px, py, pz, order] of globe(points)) {
    // Each point sets off at its own moment, from further out.
    const own = Math.min(1, Math.max(0, form * 1.6 - order * 0.6)), near = 1 - (1 - own) ** 3;
    if (own <= 0) continue;
    const band = Math.sin(py * 7 - t * (3 + voice * 6)) * 0.5 + Math.sin(Math.atan2(pz, px) * 5 + t * 4) * 0.5;
    const r = radius * (1 + 0.015 * Math.sin(t * 1.4)) * (1 + (0.12 + voice * 0.8) * 0.16 * band) * (1 + (1 - near) * 0.9);
    const x = px * cosY + pz * sinY, z0 = -px * sinY + pz * cosY, y = py * cosP - z0 * sinP, z = py * sinP + z0 * cosP;
    if (z < -0.15) { put(mid + x * r, mid + y * r, 1); continue; }
    const light = Math.max(0, -x * 0.45 - y * 0.6 + z * 0.66);
    put(mid + x * r, mid + y * r, Math.max(1, Math.min(4, Math.round(1 + light * 1.7 + Math.max(0, band) * voice * 1.4 + (z > 0.7 ? 0.4 : 0)))));
  }
  const heart = Math.round(radius * (0.17 + voice * 0.08) * Math.max(0, form * 2 - 1));
  if (heart > 0) for (let y = -heart - 1; y <= heart + 1; y++) for (let x = -heart - 1; x <= heart + 1; x++) {
    const d = Math.hypot(x, y) / (heart + 0.5);
    if (d < 1.3) put(mid + x, mid + y, d < 0.55 ? 5 : d < 1 ? 4 : 2);
  }
  ctx.clearRect(0, 0, size, size);
  for (let level = 1; level < COLOURS.length; level++) {
    ctx.fillStyle = COLOURS[level];
    for (let i = 0; i < levels.length; i++) if (levels[i] === level) ctx.fillRect((i % cells) * cell, Math.floor(i / cells) * cell, cell * 0.78, cell * 0.78);
  }
}
