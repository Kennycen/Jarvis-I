// The Mac's screen in the phone's hand: how far it is zoomed in, and which spot of it a finger is on. z is { s, x, y }:
// s times as big as "all of it fits", moved by x and y from the middle. No drawing here, so agent/tests/phone can run it.
(() => {
  const J = (globalThis.Jarvis ??= {});
  const MAX = 5;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // The picture's size when all of it fits in the box.
  const whole = (box, pic) => { const k = Math.min(box.w / pic.w, box.h / pic.h); return { w: pic.w * k, h: pic.h * k }; };
  // An edge of the picture never comes further in than the edge of the box; a side that fits stays in the middle.
  function hold(z, box, pic) {
    const p = whole(box, pic), mx = Math.max(0, (p.w * z.s - box.w) / 2), my = Math.max(0, (p.h * z.s - box.h) / 2);
    return { s: z.s, x: clamp(z.x, -mx, mx) || 0, y: clamp(z.y, -my, my) || 0 };
  }
  J.zoom = {
    fit: () => ({ s: 1, x: 0, y: 0 }),
    /** by times bigger, with what is under `at` staying there. */
    pinch(z, at, by, box, pic) {
      const s = clamp(z.s * by, 1, MAX), k = s / z.s, px = at.x - box.w / 2, py = at.y - box.h / 2;
      return hold({ s, x: px - (px - z.x) * k, y: py - (py - z.y) * k }, box, pic);
    },
    pan: (z, dx, dy, box, pic) => hold({ s: z.s, x: z.x + dx, y: z.y + dy }, box, pic),
    /** The spot on the Mac's screen as 0 to 1 across and down, or null beside the picture. */
    at(z, p, box, pic) {
      const f = whole(box, pic), x = (p.x - box.w / 2 - z.x) / (f.w * z.s) + 0.5, y = (p.y - box.h / 2 - z.y) / (f.h * z.s) + 0.5;
      return x < 0 || x > 1 || y < 0 || y > 1 ? null : { x, y };
    },
    /** How far a finger went, as parts of the Mac's screen. */
    part(z, dx, dy, box, pic) { const f = whole(box, pic); return { dx: dx / (f.w * z.s), dy: dy / (f.h * z.s) }; },
  };
})();
