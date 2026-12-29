// What fingers on the Mac's screen mean: a tap, two taps, holding, one finger moving (pan), two moving together (scroll)
// or apart (pinch). A single tap waits a moment, as it may become a double. No drawing here, so agent/tests/phone can run it.
(() => {
  const J = (globalThis.Jarvis ??= {});
  const SLOP = 10, NEAR = 32, DOUBLE_MS = 260, HOLD_MS = 500;
  /** on(kind, data): tap, double, hold { x, y }; pan { dx, dy }; scroll { x, y, dx, dy }; pinch { x, y, by }. */
  J.gestures = ({ on, now = () => performance.now(), setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t) }) => {
    const fingers = new Map(); // id → { x, y }
    let start = null, kind = '', holding = null, single = null, pair = null;
    const stopHold = () => { if (holding !== null) clearTimer(holding); holding = null; };
    const two = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };
    return {
      down(id, x, y) {
        fingers.set(id, { x, y });
        if (fingers.size === 1) {
          start = { x, y }; kind = '';
          holding = setTimer(() => { holding = null; if (!kind) { kind = 'hold'; on('hold', { ...start }); } }, HOLD_MS);
        } else { stopHold(); if (kind !== 'hold') kind = 'two'; pair = fingers.size === 2 ? { from: two(), last: two(), as: '' } : null; }
      },
      move(id, x, y) {
        const f = fingers.get(id);
        if (!f) return;
        const dx = x - f.x, dy = y - f.y, was = kind;
        if (fingers.size === 1 && !kind) {
          if (Math.hypot(x - start.x, y - start.y) <= SLOP) return;
          stopHold(); kind = 'pan';
        }
        f.x = x; f.y = y;
        if (kind === 'pan') return on('pan', was === 'pan' ? { dx, dy } : { dx: x - start.x, dy: y - start.y });
        if (kind !== 'two' || !pair) return;
        const t = two(), apart = Math.abs(t.d - pair.from.d), along = Math.hypot(t.x - pair.from.x, t.y - pair.from.y);
        if (!pair.as && Math.max(apart, along) > SLOP) pair.as = apart > along ? 'pinch' : 'scroll';
        if (!pair.as) return;
        if (pair.as === 'pinch') on('pinch', { x: t.x, y: t.y, by: t.d / pair.last.d });
        else on('scroll', { x: t.x, y: t.y, dx: t.x - pair.last.x, dy: t.y - pair.last.y });
        pair.last = t;
      },
      up(id, x, y) {
        if (!fingers.delete(id)) return;
        stopHold();
        if (fingers.size) { pair = null; return; } // the last finger of two does nothing more
        if (kind) return;
        kind = 'tap';
        if (single && now() - single.t < DOUBLE_MS && Math.hypot(x - single.x, y - single.y) < NEAR) {
          clearTimer(single.timer); single = null;
          return on('double', { x: start.x, y: start.y });
        }
        const s = { x: start.x, y: start.y, t: now(), timer: 0 };
        s.timer = setTimer(() => { if (single === s) single = null; on('tap', { x: s.x, y: s.y }); }, DOUBLE_MS);
        single = s;
      },
      cancel() { fingers.clear(); stopHold(); if (single) { clearTimer(single.timer); single = null; } kind = 'gone'; pair = null; },
    };
  };
})();
