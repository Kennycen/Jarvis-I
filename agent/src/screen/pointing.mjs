import { pointScale } from '@kenkaiiii/gg-core';

// Screenshots reach the model resized (Retina pixels, then capped), so its x/y are image pixels, not screen points.
// scale 'norm1000': the model answers on a 0–1000 grid over the image whatever its size (Qwen3-VL, Qwen3.5), so
// size is that grid and the bounds checks match it.
export function shotMap([x, y, w, h], imgW, imgH, scale = 'pixels') {
  const [gw, gh] = scale === 'norm1000' ? [1000, 1000] : [imgW, imgH];
  return { origin: [x, y], sx: w / gw, sy: h / gh, size: [gw, gh], scale };
}

/** How a model gives a place in a picture: 'norm1000' or 'pixels'. Every Gemini answers on the grid (Google's computer use
 *  guide), also when asked for pixels. @param {string | undefined} model @returns {'norm1000' | 'pixels'} */
export const scaleFor = (model) => (/(^|\/)gemini-/i.test(model ?? '') ? 'norm1000' : pointScale(model ?? ''));

/** What a screenshot's result says about giving x, y: its size, and image pixels or the 0–1000 grid. */
export function shotUnits(imgW, imgH, scale = 'pixels', use = 'draw or click_at') {
  return scale === 'norm1000'
    ? ` (${imgW}×${imgH} px; for ${use} give x, y on a 0–1000 grid over this image, not pixels: 0, 0 is its top left corner and 1000, 1000 its bottom right. Wherever a tool says screenshot pixels, use this grid, for w, h too)`
    : ` (${imgW}×${imgH} px; for ${use} give x, y in this image's pixels)`;
}

/** Whether a picture of imgW×imgH can show the area [x, y, w, h]: resizing keeps the shape, so a different shape
 *  means the picture shows something else (CapCut's button had the bounds; the picture was its whole window). */
export function shotFits([, , w, h], imgW, imgH) {
  return w > 0 && h > 0 && imgW > 0 && imgH > 0 && Math.abs((w / h) / (imgW / imgH) - 1) <= 0.02;
}

/** The real control a loop drawn from screenshot pixels was meant for: the one it overlaps most, if they overlap well
 *  and are about the same size (so a loop round a group of icons stays round the group). Rects in screen points. */
export function snapRect(rect, controls) {
  const [x, y, w, h] = rect, area = w * h;
  if (!(area > 0)) return null;
  let best = null, bestFit = 0.35;
  for (const b of controls ?? []) {
    if (!Array.isArray(b) || !(b[2] > 0 && b[3] > 0)) continue;
    const ratio = (b[2] * b[3]) / area;
    if (ratio < 0.4 || ratio > 2.5) continue;
    const ix = Math.max(0, Math.min(x + w, b[0] + b[2]) - Math.max(x, b[0])), iy = Math.max(0, Math.min(y + h, b[1] + b[3]) - Math.max(y, b[1]));
    const fit = (ix * iy) / (area + b[2] * b[3] - ix * iy);
    if (fit > bestFit) { bestFit = fit; best = b; }
  }
  return best ? [...best] : null;
}

export function toScreen(map, x, y) {
  return [Math.round(map.origin[0] + x * map.sx), Math.round(map.origin[1] + y * map.sy)];
}

export function parseSipsSize(out) {
  const w = +/pixelWidth:\s*(\d+)/.exec(out)?.[1], h = +/pixelHeight:\s*(\d+)/.exec(out)?.[1];
  return w > 0 && h > 0 ? [w, h] : null;
}

export const sameBounds = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 1);

const same = (a, b) => a.role === b.role && (a.label ?? '').trim() === (b.label ?? '').trim();

// How much two boxes cover each other: 1 the same, 0 apart.
function overlap(a, b) {
  if (!a || !b) return 0;
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? (w * h) / (a[2] * a[3] + b[2] * b[3] - w * h) : 0;
}
// A box without a name (an email's body in Outlook) is known by its kind and its place, since its number is another
// box's once one appears before it. Its number only counts when that box has its size too (it scrolled, or the window
// moved). The helper does the same between the steps of a plan (whichControl, modes.swift).
function rematchByPlace(expected, fresh, now) {
  const [best] = fresh.filter((c) => same(expected, c)).map((c) => ({ c, on: overlap(expected.bounds, c.bounds) })).sort((a, b) => b.on - a.on);
  if (best?.on >= 0.3) return best.c;
  const size = (c) => (c.bounds ?? []).slice(2).join('x');
  return now && same(expected, now) && size(now) === size(expected) ? now : null;
}

// read_window ids are list positions, so after the page changes the same id can be another control.
// expected: what read_window listed at that id; fresh: the window's controls now. Returns the live control or null.
export function rematch(expected, fresh, id) {
  if (!expected) return null;
  const now = fresh[id - 1];
  if (!(expected.label ?? '').trim()) return rematchByPlace(expected, fresh, now);
  if (now && same(expected, now)) return now;
  const [ex, ey] = expected.bounds ?? [0, 0];
  const hits = fresh.filter((c) => same(expected, c));
  hits.sort((a, b) => Math.hypot(a.bounds[0] - ex, a.bounds[1] - ey) - Math.hypot(b.bounds[0] - ex, b.bounds[1] - ey));
  return hits[0] ?? null;
}

const OLD_LOOK = "That's from before the user's latest message, and the screen may have changed since (another page, tab or app). Look again first.";

/** Why a screenshot can't be used to point any more, or null if it still can. */
export function shotProblem(shot, turn) {
  if (!shot) return 'Take a screenshot first, then give x, y in its pixels.';
  if (shot.unmapped) return "That screenshot doesn't line up with the window on screen, so its pixels can't be used to point or click. Point with the thing's visible words (text) instead.";
  if (shot.turn !== turn) return `The screenshot: ${OLD_LOOK}`;
  if (shot.used) return 'Something was clicked or opened since that screenshot, so it may be out of date. Take a new screenshot.';
  return null;
}

/** Why a read_window list can't be used for this window any more, or null if it still can. */
export function readProblem(read, windowId, turn) {
  if (!read || read.win !== windowId) return 'Call read_window on this window first, then use its ids.';
  if (read.turn !== turn) return `The read_window list: ${OLD_LOOK}`;
  return null;
}
